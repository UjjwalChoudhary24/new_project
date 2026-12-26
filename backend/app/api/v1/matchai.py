"""HireProof MatchAI REST APIs: Two-Sided Talent Matching & Two-Way Skill Gap Feedback."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.nlp_utils import canonicalize_skill
from app.api.deps import require_admin, require_candidate, require_recruiter
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.admin import AdminAuditLog
from app.models.matchai import (
    FeedbackEvidenceSubmission,
    FeedbackSkillGap,
    JobRequirement,
    MatchResult,
    RecommendationFeedback,
    RecruiterCandidateFeedback,
)
from app.models.phase2 import JobListing
from app.models.phase3 import CareerRoadmap, ProfileEvidence, RoadmapItem
from app.models.phase4 import CompanyProfile, RecruiterAccessGrant, RecruiterJobPosting
from app.models.user import User
from app.services.matchai_service import (
    DIMENSION_WEIGHTS,
    FORMULA_VERSION,
    MATCH_DISCLAIMER,
    add_skill_gap_to_roadmap,
    build_default_skill_actions,
    compute_deterministic_match,
    ensure_job_requirement,
    job_listing_to_requirements,
    validate_factual_feedback,
)
from app.services.notify_dispatcher import (
    enqueue_interview_invitation,
    enqueue_recruiter_feedback_shared,
)
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/matchai", tags=["HireProof MatchAI"])


# --- Schemas ---
class JobRequirementUpdateRequest(BaseModel):
    mandatory_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    experience_requirements: list[str] = Field(default_factory=list)
    min_years_experience: int | None = Field(default=None, ge=0, le=30)
    education_requirements: list[str] = Field(default_factory=list)
    required_projects: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    location: str | None = None
    work_mode: str | None = None
    salary_range: str | None = None
    employment_type: str | None = None
    responsibilities: list[str] = Field(default_factory=list)
    communication_requirements: list[str] = Field(default_factory=list)


class RecruiterMatchActionRequest(BaseModel):
    is_shortlisted: bool | None = None
    invitation_status: Literal["none", "invited_to_apply", "invited_to_interview"] | None = None


class SubmitFeedbackRequest(BaseModel):
    recruiter_job_id: UUID
    candidate_user_id: UUID
    target_requirement: str = Field(min_length=2, max_length=200)
    category: Literal[
        "missing_mandatory_skill",
        "missing_preferred_skill",
        "insufficient_project_evidence",
        "experience_gap",
        "missing_certification",
        "technical_knowledge_gap",
        "other_job_requirement",
    ]
    explanation: str = Field(min_length=10, max_length=1500)
    suggested_improvement: str | None = Field(default=None, max_length=1000)
    confidential_internal_note: str | None = Field(default=None, max_length=1000)
    shared_with_candidate: bool = True
    skill_name: str | None = Field(default=None, max_length=120)


class CandidateFeedbackStatusRequest(BaseModel):
    candidate_status: Literal[
        "not_started", "understood", "in_progress", "completed", "dismissed"
    ]


class ReportFeedbackRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=255)


class SkillGapDecisionRequest(BaseModel):
    decision: Literal["accepted", "edited", "dismissed"]
    custom_title: str | None = Field(default=None, max_length=200)
    custom_description: str | None = Field(default=None, max_length=1000)
    priority: Literal["high", "medium", "low"] = "high"


class SubmitEvidenceRequest(BaseModel):
    skill_gap_id: UUID | None = None
    evidence_title: str = Field(min_length=3, max_length=200)
    evidence_url: str | None = Field(default=None, max_length=500)
    description: str = Field(min_length=5, max_length=1500)


class RecommendationFeedbackRequest(BaseModel):
    helpful: bool
    reason: str | None = Field(default=None, max_length=255)


def _serialize_req(req: JobRequirement) -> dict[str, Any]:
    return {
        "id": str(req.id),
        "recruiter_job_id": str(req.recruiter_job_id),
        "mandatory_skills": req.mandatory_skills,
        "preferred_skills": req.preferred_skills,
        "experience_requirements": req.experience_requirements,
        "min_years_experience": req.min_years_experience,
        "education_requirements": req.education_requirements,
        "required_projects": req.required_projects,
        "certifications": req.certifications,
        "location": req.location,
        "work_mode": req.work_mode,
        "salary_range": req.salary_range,
        "employment_type": req.employment_type,
        "responsibilities": req.responsibilities,
        "communication_requirements": req.communication_requirements,
        "extraction_source": req.extraction_source,
        "reviewed_by_recruiter": req.reviewed_by_recruiter,
        "updated_at": req.updated_at.isoformat(),
    }


async def _get_active_grant(
    db: AsyncSession, *, recruiter_user_id: UUID, candidate_user_id: UUID
) -> RecruiterAccessGrant | None:
    now = datetime.now(UTC)
    grants = (
        await db.execute(
            select(RecruiterAccessGrant).where(
                RecruiterAccessGrant.recruiter_user_id == recruiter_user_id,
                RecruiterAccessGrant.candidate_user_id == candidate_user_id,
                RecruiterAccessGrant.revoked_at.is_(None),
            )
        )
    ).scalars().all()
    for g in grants:
        exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=UTC)
        if exp > now:
            return g
    return None


@router.get("/formula", summary="Transparent deterministic MatchAI scoring formula & weights")
async def get_scoring_formula() -> dict[str, Any]:
    return {
        "formula_version": FORMULA_VERSION,
        "weights_percent": DIMENSION_WEIGHTS,
        "disclaimer": MATCH_DISCLAIMER,
        "notes": (
            "Weights are redistributed proportionally across dimensions that have job data "
            "specified. Missing fields are listed explicitly in `missing_data_notes`."
        ),
    }


# --- Recruiter: Requirement Intelligence & Candidate Matching ---
@router.get("/recruiter/jobs/{job_id}/requirements")
async def get_recruiter_job_requirements(
    job_id: UUID,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    posting = (
        await db.execute(
            select(RecruiterJobPosting).where(
                RecruiterJobPosting.id == job_id,
                RecruiterJobPosting.recruiter_user_id == recruiter_user.id,
            )
        )
    ).scalar_one_or_none()
    if posting is None:
        raise AppError("Job posting not found.", status_code=status.HTTP_404_NOT_FOUND)
    req = await ensure_job_requirement(db, posting)
    await db.commit()
    await db.refresh(req)
    return _serialize_req(req)


@router.put("/recruiter/jobs/{job_id}/requirements")
async def update_recruiter_job_requirements(
    job_id: UUID,
    payload: JobRequirementUpdateRequest,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    posting = (
        await db.execute(
            select(RecruiterJobPosting).where(
                RecruiterJobPosting.id == job_id,
                RecruiterJobPosting.recruiter_user_id == recruiter_user.id,
            )
        )
    ).scalar_one_or_none()
    if posting is None:
        raise AppError("Job posting not found.", status_code=status.HTTP_404_NOT_FOUND)

    req = await ensure_job_requirement(db, posting)
    for field_name, val in payload.model_dump().items():
        setattr(req, field_name, val)
    req.extraction_source = "recruiter_edited"
    req.reviewed_by_recruiter = True
    # Keep summary columns on posting synced with edited skills.
    posting.mandatory_skills = payload.mandatory_skills
    posting.preferred_skills = payload.preferred_skills
    await db.commit()
    await db.refresh(req)
    return _serialize_req(req)


@router.get("/recruiter/jobs/{job_id}/candidates")
async def get_recruiter_candidate_matches(
    job_id: UUID,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    posting = (
        await db.execute(
            select(RecruiterJobPosting).where(
                RecruiterJobPosting.id == job_id,
                RecruiterJobPosting.recruiter_user_id == recruiter_user.id,
            )
        )
    ).scalar_one_or_none()
    if posting is None:
        raise AppError("Job posting not found.", status_code=status.HTTP_404_NOT_FOUND)

    req = await ensure_job_requirement(db, posting)
    now = datetime.now(UTC)
    grants = (
        await db.execute(
            select(RecruiterAccessGrant).where(
                RecruiterAccessGrant.recruiter_user_id == recruiter_user.id,
                RecruiterAccessGrant.revoked_at.is_(None),
            )
        )
    ).scalars().all()

    seen_candidates: set[UUID] = set()
    results: list[dict[str, Any]] = []
    for grant in grants:
        exp = grant.expires_at if grant.expires_at.tzinfo else grant.expires_at.replace(tzinfo=UTC)
        if exp <= now or grant.candidate_user_id in seen_candidates:
            continue
        seen_candidates.add(grant.candidate_user_id)

        candidate = await db.get(User, grant.candidate_user_id)
        if candidate is None:
            continue
        profile = await get_or_create_profile(db, candidate.id)
        evidence_rows = (
            await db.execute(
                select(ProfileEvidence).where(ProfileEvidence.profile_id == profile.id)
            )
        ).scalars().all()

        computed = compute_deterministic_match(
            profile=profile,
            evidence_rows=list(evidence_rows),
            mandatory_skills=list(req.mandatory_skills or []),
            preferred_skills=list(req.preferred_skills or []),
            min_years_experience=req.min_years_experience,
            education_requirements=list(req.education_requirements or []),
            certifications_required=list(req.certifications or []),
            job_location=req.location,
            job_work_mode=req.work_mode,
        )

        # Upsert match snapshot for shortlist/invitation continuity.
        existing_match = (
            await db.execute(
                select(MatchResult).where(
                    MatchResult.candidate_user_id == candidate.id,
                    MatchResult.recruiter_job_id == posting.id,
                    MatchResult.match_direction == "job_to_candidate",
                )
            )
        ).scalar_one_or_none()
        if existing_match is None:
            existing_match = MatchResult(
                candidate_user_id=candidate.id,
                recruiter_job_id=posting.id,
                consent_grant_id=grant.id,
                match_direction="job_to_candidate",
                overall_score=computed["overall_score"],
                dimension_scores=computed["dimension_scores"],
                matching_mandatory=computed["matching_mandatory"],
                matching_preferred=computed["matching_preferred"],
                missing_mandatory=computed["missing_mandatory"],
                missing_preferred=computed["missing_preferred"],
                evidence_summary=computed["evidence_summary"],
                missing_data_notes=computed["missing_data_notes"],
                explanation_text=computed["explanation_text"],
                score_formula_version=FORMULA_VERSION,
            )
            db.add(existing_match)
        else:
            existing_match.consent_grant_id = grant.id
            existing_match.overall_score = computed["overall_score"]
            existing_match.dimension_scores = computed["dimension_scores"]
            existing_match.matching_mandatory = computed["matching_mandatory"]
            existing_match.matching_preferred = computed["matching_preferred"]
            existing_match.missing_mandatory = computed["missing_mandatory"]
            existing_match.missing_preferred = computed["missing_preferred"]
            existing_match.evidence_summary = computed["evidence_summary"]
            existing_match.missing_data_notes = computed["missing_data_notes"]
            existing_match.explanation_text = computed["explanation_text"]
        await db.flush()

        results.append(
            {
                "match_id": str(existing_match.id),
                "candidate_user_id": str(candidate.id),
                "candidate_name": candidate.full_name,
                "headline": profile.headline,
                "consent_status": "active_grant",
                "consent_expires_at": exp.isoformat(),
                "is_shortlisted": existing_match.is_shortlisted,
                "invitation_status": existing_match.invitation_status,
                **computed,
            }
        )

    await db.commit()
    results.sort(key=lambda r: r["overall_score"], reverse=True)
    return results


@router.post("/recruiter/matches/{match_id}/action")
async def recruiter_match_action(
    match_id: UUID,
    payload: RecruiterMatchActionRequest,
    background_tasks: BackgroundTasks,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    match = await db.get(MatchResult, match_id)
    if match is None or match.recruiter_job_id is None:
        raise AppError("Match record not found.", status_code=status.HTTP_404_NOT_FOUND)
    posting = await db.get(RecruiterJobPosting, match.recruiter_job_id)
    if posting is None or posting.recruiter_user_id != recruiter_user.id:
        raise AppError("Not authorized for this match.", status_code=status.HTTP_403_FORBIDDEN)
    if await _get_active_grant(
        db, recruiter_user_id=recruiter_user.id, candidate_user_id=match.candidate_user_id
    ) is None:
        raise AppError(
            "Candidate consent grant is no longer active.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    prev_invite = match.invitation_status
    if payload.is_shortlisted is not None:
        match.is_shortlisted = payload.is_shortlisted
    if payload.invitation_status is not None:
        match.invitation_status = payload.invitation_status
    await db.commit()
    if (
        payload.invitation_status == "invited_to_interview"
        and prev_invite != "invited_to_interview"
    ):
        enqueue_interview_invitation(
            background_tasks,
            candidate_user_id=match.candidate_user_id,
            reference_id=f"matchai:{match.id}",
            sender_name=recruiter_user.full_name,
            job_title=posting.title,
            action_path="/candidate/matchai",
        )
    return {
        "match_id": str(match.id),
        "is_shortlisted": match.is_shortlisted,
        "invitation_status": match.invitation_status,
    }


# --- Two-Way Feedback Loop (Recruiter Submit) ---
@router.post("/recruiter/feedback", status_code=status.HTTP_201_CREATED)
async def submit_recruiter_feedback(
    payload: SubmitFeedbackRequest,
    background_tasks: BackgroundTasks,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    posting = (
        await db.execute(
            select(RecruiterJobPosting).where(
                RecruiterJobPosting.id == payload.recruiter_job_id,
                RecruiterJobPosting.recruiter_user_id == recruiter_user.id,
            )
        )
    ).scalar_one_or_none()
    if posting is None:
        raise AppError("Job posting not found.", status_code=status.HTTP_404_NOT_FOUND)

    # Strictly enforce active candidate consent grant before accepting feedback.
    if await _get_active_grant(
        db,
        recruiter_user_id=recruiter_user.id,
        candidate_user_id=payload.candidate_user_id,
    ) is None:
        raise AppError(
            "You are not authorized to submit feedback for this candidate without active consent.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="consent_required",
        )

    # Anti-discrimination & job-relevance guardrail.
    guard_err = validate_factual_feedback(
        f"{payload.explanation} {payload.suggested_improvement or ''} {payload.target_requirement}"
    )
    if guard_err:
        raise AppError(
            guard_err,
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            code="non_factual_feedback",
        )

    fb = RecruiterCandidateFeedback(
        recruiter_job_id=posting.id,
        recruiter_user_id=recruiter_user.id,
        candidate_user_id=payload.candidate_user_id,
        target_requirement=payload.target_requirement.strip(),
        category=payload.category,
        explanation=payload.explanation.strip(),
        suggested_improvement=(
            payload.suggested_improvement.strip() if payload.suggested_improvement else None
        ),
        confidential_internal_note=(
            payload.confidential_internal_note.strip()
            if payload.confidential_internal_note
            else None
        ),
        shared_with_candidate=payload.shared_with_candidate,
        candidate_status="not_started",
    )
    db.add(fb)
    await db.flush()

    skill_name = (payload.skill_name or payload.target_requirement).strip()
    norm_skill = canonicalize_skill(skill_name)
    cand_profile = await get_or_create_profile(db, payload.candidate_user_id)
    in_profile = any(canonicalize_skill(s.name) == norm_skill for s in cand_profile.skills)

    # Check if already present in candidate's CareerRoadmap
    cand_roadmap_items = (
        await db.execute(
            select(RoadmapItem.title)
            .join(CareerRoadmap, RoadmapItem.roadmap_id == CareerRoadmap.id)
            .where(CareerRoadmap.user_id == payload.candidate_user_id)
        )
    ).scalars().all()
    in_roadmap = any(norm_skill in t.lower() for t in cand_roadmap_items)

    gap = FeedbackSkillGap(
        feedback_id=fb.id,
        candidate_user_id=payload.candidate_user_id,
        skill_name=skill_name[:120],
        normalized_skill=norm_skill[:120],
        already_in_profile=in_profile,
        already_in_roadmap=in_roadmap,
        suggested_priority=(
            "high"
            if payload.category in {"missing_mandatory_skill", "insufficient_project_evidence"}
            else "medium"
        ),
        suggested_actions=build_default_skill_actions(skill_name),
        candidate_decision="pending",
    )
    db.add(gap)
    db.add(
        AdminAuditLog(
            actor_user_id=recruiter_user.id,
            action="matchai_feedback_created",
            target_type="recruiter_candidate_feedback",
            target_id=str(fb.id),
            summary=(
                f"Feedback submitted for job '{posting.title}' "
                f"(category={fb.category}, shared={fb.shared_with_candidate})"
            ),
        )
    )
    await db.commit()
    await db.refresh(fb)
    if fb.shared_with_candidate:
        enqueue_recruiter_feedback_shared(
            background_tasks,
            candidate_user_id=fb.candidate_user_id,
            feedback_id=fb.id,
            job_title=posting.title,
            target_requirement=fb.target_requirement,
        )
    return {
        "id": str(fb.id),
        "recruiter_job_id": str(fb.recruiter_job_id),
        "candidate_user_id": str(fb.candidate_user_id),
        "target_requirement": fb.target_requirement,
        "category": fb.category,
        "shared_with_candidate": fb.shared_with_candidate,
        "skill_gap_id": str(gap.id),
        "created_at": fb.created_at.isoformat(),
    }


@router.get("/recruiter/feedback")
async def list_recruiter_feedback(
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(RecruiterCandidateFeedback)
            .where(RecruiterCandidateFeedback.recruiter_user_id == recruiter_user.id)
            .order_by(RecruiterCandidateFeedback.created_at.desc())
            .limit(100)
        )
    ).scalars().all()
    out: list[dict[str, Any]] = []
    for fb in rows:
        cand = await db.get(User, fb.candidate_user_id)
        job = await db.get(RecruiterJobPosting, fb.recruiter_job_id)
        out.append(
            {
                "id": str(fb.id),
                "job_title": job.title if job else "Job",
                "candidate_name": cand.full_name if cand else "Candidate",
                "target_requirement": fb.target_requirement,
                "category": fb.category,
                "explanation": fb.explanation,
                "suggested_improvement": fb.suggested_improvement,
                "confidential_internal_note": fb.confidential_internal_note,
                "shared_with_candidate": fb.shared_with_candidate,
                "candidate_status": fb.candidate_status,
                "created_at": fb.created_at.isoformat(),
            }
        )
    return out


# --- Candidate: Recommended Jobs & Skill Gap Feedback ---
@router.get("/candidate/recommendations")
async def get_candidate_job_recommendations(
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, candidate_user.id)
    evidence_rows = (
        await db.execute(
            select(ProfileEvidence).where(ProfileEvidence.profile_id == profile.id)
        )
    ).scalars().all()

    items: list[dict[str, Any]] = []

    # Match against published recruiter job postings
    rec_jobs = (
        await db.execute(
            select(RecruiterJobPosting)
            .order_by(RecruiterJobPosting.created_at.desc())
            .limit(limit + offset)
        )
    ).scalars().all()
    for posting in rec_jobs:
        req = await ensure_job_requirement(db, posting)
        company = await db.get(CompanyProfile, posting.company_id) if posting.company_id else None
        computed = compute_deterministic_match(
            profile=profile,
            evidence_rows=list(evidence_rows),
            mandatory_skills=list(req.mandatory_skills or []),
            preferred_skills=list(req.preferred_skills or []),
            min_years_experience=req.min_years_experience,
            education_requirements=list(req.education_requirements or []),
            certifications_required=list(req.certifications or []),
            job_location=req.location,
            job_work_mode=req.work_mode,
        )
        m = (
            await db.execute(
                select(MatchResult).where(
                    MatchResult.candidate_user_id == candidate_user.id,
                    MatchResult.recruiter_job_id == posting.id,
                    MatchResult.match_direction == "candidate_to_job",
                )
            )
        ).scalar_one_or_none()
        if m is None:
            m = MatchResult(
                candidate_user_id=candidate_user.id,
                recruiter_job_id=posting.id,
                match_direction="candidate_to_job",
                overall_score=computed["overall_score"],
                dimension_scores=computed["dimension_scores"],
                matching_mandatory=computed["matching_mandatory"],
                matching_preferred=computed["matching_preferred"],
                missing_mandatory=computed["missing_mandatory"],
                missing_preferred=computed["missing_preferred"],
                evidence_summary=computed["evidence_summary"],
                missing_data_notes=computed["missing_data_notes"],
                explanation_text=computed["explanation_text"],
                score_formula_version=FORMULA_VERSION,
            )
            db.add(m)
        else:
            m.overall_score = computed["overall_score"]
            m.dimension_scores = computed["dimension_scores"]
            m.matching_mandatory = computed["matching_mandatory"]
            m.matching_preferred = computed["matching_preferred"]
            m.missing_mandatory = computed["missing_mandatory"]
            m.missing_preferred = computed["missing_preferred"]
            m.evidence_summary = computed["evidence_summary"]
            m.missing_data_notes = computed["missing_data_notes"]
            m.explanation_text = computed["explanation_text"]
        await db.flush()
        items.append(
            {
                "match_id": str(m.id),
                "source_type": "recruiter_posting",
                "job_title": posting.title,
                "company_name": company.name if company else "Partner Employer",
                "location": req.location,
                "work_mode": req.work_mode,
                "salary_range": req.salary_range,
                "apply_url": None,
                **computed,
            }
        )

    # Also match against discovered public JobListings
    listings = (
        await db.execute(
            select(JobListing)
            .order_by(JobListing.created_at.desc())
            .limit(limit + offset)
        )
    ).scalars().all()
    for listing in listings:
        parsed = job_listing_to_requirements(listing)
        computed = compute_deterministic_match(
            profile=profile,
            evidence_rows=list(evidence_rows),
            mandatory_skills=parsed["mandatory_skills"],
            preferred_skills=parsed["preferred_skills"],
            min_years_experience=parsed["min_years_experience"],
            education_requirements=parsed["education_requirements"],
            certifications_required=parsed["certifications"],
            job_location=parsed["location"],
            job_work_mode=parsed["work_mode"],
        )
        m = (
            await db.execute(
                select(MatchResult).where(
                    MatchResult.candidate_user_id == candidate_user.id,
                    MatchResult.job_listing_id == listing.id,
                    MatchResult.match_direction == "candidate_to_job",
                )
            )
        ).scalar_one_or_none()
        if m is None:
            m = MatchResult(
                candidate_user_id=candidate_user.id,
                job_listing_id=listing.id,
                match_direction="candidate_to_job",
                overall_score=computed["overall_score"],
                dimension_scores=computed["dimension_scores"],
                matching_mandatory=computed["matching_mandatory"],
                matching_preferred=computed["matching_preferred"],
                missing_mandatory=computed["missing_mandatory"],
                missing_preferred=computed["missing_preferred"],
                evidence_summary=computed["evidence_summary"],
                missing_data_notes=computed["missing_data_notes"],
                explanation_text=computed["explanation_text"],
                score_formula_version=FORMULA_VERSION,
            )
            db.add(m)
        else:
            m.overall_score = computed["overall_score"]
            m.dimension_scores = computed["dimension_scores"]
            m.matching_mandatory = computed["matching_mandatory"]
            m.matching_preferred = computed["matching_preferred"]
            m.missing_mandatory = computed["missing_mandatory"]
            m.missing_preferred = computed["missing_preferred"]
            m.evidence_summary = computed["evidence_summary"]
            m.missing_data_notes = computed["missing_data_notes"]
            m.explanation_text = computed["explanation_text"]
        await db.flush()
        items.append(
            {
                "match_id": str(m.id),
                "source_type": "public_listing",
                "job_title": listing.title,
                "company_name": listing.company_name,
                "location": listing.location,
                "work_mode": listing.work_mode,
                "salary_range": listing.salary_text,
                "apply_url": listing.apply_url,
                **computed,
            }
        )

    await db.commit()
    items.sort(key=lambda r: r["overall_score"], reverse=True)
    return {
        "formula_version": FORMULA_VERSION,
        "disclaimer": MATCH_DISCLAIMER,
        "total": len(items),
        "items": items[offset : offset + limit],
    }


@router.post("/candidate/recommendations/{match_id}/feedback", status_code=status.HTTP_201_CREATED)
async def submit_recommendation_feedback(
    match_id: UUID,
    payload: RecommendationFeedbackRequest,
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    match = await db.get(MatchResult, match_id)
    if match is None or match.candidate_user_id != candidate_user.id:
        raise AppError("Match record not found.", status_code=status.HTTP_404_NOT_FOUND)
    db.add(
        RecommendationFeedback(
            user_id=candidate_user.id,
            match_result_id=match.id,
            helpful=payload.helpful,
            reason=payload.reason.strip() if payload.reason else None,
        )
    )
    await db.commit()
    return {"status": "recorded"}


@router.get("/candidate/feedback", summary="Candidate Skill Gap Feedback (shared only)")
async def list_candidate_feedback(
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(RecruiterCandidateFeedback)
            .where(
                RecruiterCandidateFeedback.candidate_user_id == candidate_user.id,
                RecruiterCandidateFeedback.shared_with_candidate.is_(True),
            )
            .order_by(RecruiterCandidateFeedback.created_at.desc())
        )
    ).scalars().all()

    out: list[dict[str, Any]] = []
    for fb in rows:
        job = await db.get(RecruiterJobPosting, fb.recruiter_job_id)
        company = (
            await db.get(CompanyProfile, job.company_id)
            if (job and job.company_id)
            else None
        )
        gaps = (
            await db.execute(
                select(FeedbackSkillGap).where(FeedbackSkillGap.feedback_id == fb.id)
            )
        ).scalars().all()
        ev_subs = (
            await db.execute(
                select(FeedbackEvidenceSubmission).where(
                    FeedbackEvidenceSubmission.feedback_id == fb.id
                )
            )
        ).scalars().all()

        # CONFIDENTIAL recruiter notes are intentionally EXCLUDED here.
        out.append(
            {
                "id": str(fb.id),
                "job_title": job.title if job else "Target Role",
                "company_name": company.name if company else "Partner Employer",
                "target_requirement": fb.target_requirement,
                "category": fb.category,
                "explanation": fb.explanation,
                "suggested_improvement": fb.suggested_improvement,
                "candidate_status": fb.candidate_status,
                "is_reported": fb.is_reported,
                "created_at": fb.created_at.isoformat(),
                "skill_gaps": [
                    {
                        "id": str(g.id),
                        "skill_name": g.skill_name,
                        "already_in_profile": g.already_in_profile,
                        "already_in_roadmap": g.already_in_roadmap,
                        "suggested_priority": g.suggested_priority,
                        "suggested_actions": g.suggested_actions,
                        "candidate_decision": g.candidate_decision,
                        "roadmap_item_id": str(g.roadmap_item_id) if g.roadmap_item_id else None,
                    }
                    for g in gaps
                ],
                "evidence_submissions": [
                    {
                        "id": str(e.id),
                        "evidence_title": e.evidence_title,
                        "evidence_url": e.evidence_url,
                        "description": e.description,
                        "verification_status": e.verification_status,
                        "created_at": e.created_at.isoformat(),
                    }
                    for e in ev_subs
                ],
            }
        )
    return out


@router.patch("/candidate/feedback/{feedback_id}/status")
async def update_candidate_feedback_status(
    feedback_id: UUID,
    payload: CandidateFeedbackStatusRequest,
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    fb = await db.get(RecruiterCandidateFeedback, feedback_id)
    if (
        fb is None
        or fb.candidate_user_id != candidate_user.id
        or not fb.shared_with_candidate
    ):
        raise AppError("Feedback item not found.", status_code=status.HTTP_404_NOT_FOUND)
    fb.candidate_status = payload.candidate_status
    await db.commit()
    return {"id": str(fb.id), "candidate_status": fb.candidate_status}


@router.post("/candidate/feedback/{feedback_id}/report")
async def report_candidate_feedback(
    feedback_id: UUID,
    payload: ReportFeedbackRequest,
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    fb = await db.get(RecruiterCandidateFeedback, feedback_id)
    if (
        fb is None
        or fb.candidate_user_id != candidate_user.id
        or not fb.shared_with_candidate
    ):
        raise AppError("Feedback item not found.", status_code=status.HTTP_404_NOT_FOUND)
    fb.is_reported = True
    fb.report_reason = payload.reason.strip()
    fb.reported_at = datetime.now(UTC)
    db.add(
        AdminAuditLog(
            actor_user_id=candidate_user.id,
            action="matchai_feedback_reported",
            target_type="recruiter_candidate_feedback",
            target_id=str(fb.id),
            summary=f"Candidate reported feedback item ({fb.category}): {fb.report_reason}",
        )
    )
    await db.commit()
    return {"status": "reported"}


@router.post("/candidate/skill-gaps/{gap_id}/decide")
async def decide_skill_gap_recommendation(
    gap_id: UUID,
    payload: SkillGapDecisionRequest,
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    gap = await db.get(FeedbackSkillGap, gap_id)
    if gap is None or gap.candidate_user_id != candidate_user.id:
        raise AppError("Skill gap recommendation not found.", status_code=status.HTTP_404_NOT_FOUND)

    fb = await db.get(RecruiterCandidateFeedback, gap.feedback_id)
    if fb is None or not fb.shared_with_candidate:
        raise AppError("Feedback item is not available.", status_code=status.HTTP_404_NOT_FOUND)

    gap.candidate_decision = payload.decision
    roadmap_item_id: str | None = str(gap.roadmap_item_id) if gap.roadmap_item_id else None

    if payload.decision in {"accepted", "edited"} and gap.roadmap_item_id is None:
        title = (
            payload.custom_title.strip()
            if payload.custom_title
            else f"Build {gap.skill_name} evidence project"
        )
        desc = (
            payload.custom_description.strip()
            if payload.custom_description
            else " • ".join(gap.suggested_actions or build_default_skill_actions(gap.skill_name))
        )
        item = await add_skill_gap_to_roadmap(
            db,
            candidate_user_id=candidate_user.id,
            skill_name=gap.skill_name,
            title=title,
            description=desc,
            priority=payload.priority,
        )
        gap.roadmap_item_id = item.id
        gap.already_in_roadmap = True
        roadmap_item_id = str(item.id)
        fb.candidate_status = "in_progress"
    elif payload.decision == "dismissed":
        fb.candidate_status = "dismissed"

    await db.commit()
    return {
        "skill_gap_id": str(gap.id),
        "candidate_decision": gap.candidate_decision,
        "roadmap_item_id": roadmap_item_id,
    }


@router.post("/candidate/feedback/{feedback_id}/evidence", status_code=status.HTTP_201_CREATED)
async def submit_feedback_evidence(
    feedback_id: UUID,
    payload: SubmitEvidenceRequest,
    candidate_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    fb = await db.get(RecruiterCandidateFeedback, feedback_id)
    if (
        fb is None
        or fb.candidate_user_id != candidate_user.id
        or not fb.shared_with_candidate
    ):
        raise AppError("Feedback item not found.", status_code=status.HTTP_404_NOT_FOUND)

    # IMPORTANT: Never auto-verify ProfileSkill.proof_status upon evidence submission.
    sub = FeedbackEvidenceSubmission(
        feedback_id=fb.id,
        skill_gap_id=payload.skill_gap_id,
        candidate_user_id=candidate_user.id,
        evidence_title=payload.evidence_title.strip(),
        evidence_url=payload.evidence_url.strip() if payload.evidence_url else None,
        description=payload.description.strip(),
        verification_status="pending_review",
    )
    db.add(sub)
    fb.candidate_status = "evidence_submitted"
    await db.commit()
    await db.refresh(sub)
    return {
        "id": str(sub.id),
        "evidence_title": sub.evidence_title,
        "verification_status": sub.verification_status,
        "note": (
            "Evidence submitted for review. Completing a task or attaching a URL does NOT "
            "automatically mark a skill as verified."
        ),
    }


# --- Admin Aggregate Monitoring (NO private docs or confidential recruiter notes) ---
@router.get("/admin/metrics")
async def get_matchai_admin_metrics(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    async def _count(model: type, *filters: Any) -> int:
        stmt = select(func.count()).select_from(model)
        if filters:
            stmt = stmt.where(*filters)
        res = await db.execute(stmt)
        return int(res.scalar_one() or 0)

    return {
        "engine_status": "ok",
        "formula_version": FORMULA_VERSION,
        "matches_generated": await _count(MatchResult),
        "candidate_to_job_matches": await _count(
            MatchResult, MatchResult.match_direction == "candidate_to_job"
        ),
        "job_to_candidate_matches": await _count(
            MatchResult, MatchResult.match_direction == "job_to_candidate"
        ),
        "shortlisted_count": await _count(MatchResult, MatchResult.is_shortlisted.is_(True)),
        "recommendation_feedback_total": await _count(RecommendationFeedback),
        "recommendation_feedback_helpful": await _count(
            RecommendationFeedback, RecommendationFeedback.helpful.is_(True)
        ),
        "recruiter_feedback_total": await _count(RecruiterCandidateFeedback),
        "recruiter_feedback_shared": await _count(
            RecruiterCandidateFeedback, RecruiterCandidateFeedback.shared_with_candidate.is_(True)
        ),
        "reported_feedback_count": await _count(
            RecruiterCandidateFeedback, RecruiterCandidateFeedback.is_reported.is_(True)
        ),
        "evidence_submissions_pending": await _count(
            FeedbackEvidenceSubmission,
            FeedbackEvidenceSubmission.verification_status == "pending_review",
        ),
        "skill_gaps_accepted_to_roadmap": await _count(
            FeedbackSkillGap, FeedbackSkillGap.roadmap_item_id.is_not(None)
        ),
    }
