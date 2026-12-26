"""Phase 4 API routes: Candidate Consent Grants & Recruiter Two-Sided Platform.

Core invariants:
- Strict RBAC: recruiter endpoints require `account_role == 'recruiter'`.
- Explicit consent: recruiters only see reports with an active, non-revoked, non-expired grant.
- Human-in-the-loop: comparisons show factual skill evidence & interview prompts —
  never an automated accept/reject verdict.
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.nlp_utils import canonicalize_skill
from app.api.deps import require_candidate, require_recruiter
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.phase3 import CandidateIntelligenceReport
from app.models.phase4 import (
    CandidateConsentRecord,
    CompanyProfile,
    RecruiterAccessGrant,
    RecruiterJobPosting,
    RecruiterProfile,
)
from app.models.user import User

router = APIRouter(prefix="/recruiter", tags=["Two-Sided Platform & Consent"])


class GrantAccessRequest(BaseModel):
    recruiter_email: EmailStr
    report_id: UUID
    allowed_sections: list[str] = Field(
        default_factory=lambda: [
            "summary",
            "strengths",
            "consistency_matrix",
            "clarification_areas",
            "suggested_interview_questions",
        ]
    )
    expires_in_days: int = Field(default=30, ge=1, le=180)


class RecruiterProfileUpsertRequest(BaseModel):
    company_name: str = Field(min_length=2, max_length=200)
    company_domain: str | None = None
    industry: str | None = None
    size_band: str | None = None
    job_title: str | None = None


class RecruiterJobCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = ""
    mandatory_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)


class CompareCandidatesRequest(BaseModel):
    job_posting_id: UUID


# --- Candidate Consent & Sharing ---
@router.post("/grants", status_code=status.HTTP_201_CREATED)
async def create_access_grant(
    payload: GrantAccessRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rep_res = await db.execute(
        select(CandidateIntelligenceReport).where(
            CandidateIntelligenceReport.id == payload.report_id,
            CandidateIntelligenceReport.user_id == current_user.id,
        )
    )
    report = rep_res.scalar_one_or_none()
    if report is None:
        raise AppError("Candidate report not found.", status_code=status.HTTP_404_NOT_FOUND)

    rec_res = await db.execute(
        select(User).where(
            User.email == str(payload.recruiter_email).strip().lower(),
            User.account_role == "recruiter",
        )
    )
    recruiter = rec_res.scalar_one_or_none()
    if recruiter is None:
        raise AppError(
            "No active recruiter account found with that email.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    now = datetime.now(UTC)
    grant = RecruiterAccessGrant(
        candidate_user_id=current_user.id,
        recruiter_user_id=recruiter.id,
        report_id=report.id,
        allowed_sections=payload.allowed_sections,
        expires_at=now + timedelta(days=payload.expires_in_days),
    )
    db.add(grant)
    db.add(
        CandidateConsentRecord(
            candidate_user_id=current_user.id,
            action="grant_created",
            scope_json={
                "recruiter_email": recruiter.email,
                "report_id": str(report.id),
                "allowed_sections": payload.allowed_sections,
            },
            granted_at=now,
        )
    )
    await db.commit()
    await db.refresh(grant)
    return {
        "id": str(grant.id),
        "recruiter_email": recruiter.email,
        "report_id": str(report.id),
        "allowed_sections": grant.allowed_sections,
        "expires_at": grant.expires_at.isoformat(),
        "status": "active",
    }


@router.get("/my-grants")
async def list_my_grants(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    res = await db.execute(
        select(RecruiterAccessGrant)
        .where(RecruiterAccessGrant.candidate_user_id == current_user.id)
        .order_by(RecruiterAccessGrant.created_at.desc())
    )
    grants = res.scalars().all()
    out = []
    for g in grants:
        rec = await db.get(User, g.recruiter_user_id)
        out.append(
            {
                "id": str(g.id),
                "recruiter_email": rec.email if rec else "unknown",
                "report_id": str(g.report_id),
                "allowed_sections": g.allowed_sections,
                "expires_at": g.expires_at.isoformat(),
                "revoked_at": g.revoked_at.isoformat() if g.revoked_at else None,
            }
        )
    return out


@router.post("/grants/{grant_id}/revoke")
async def revoke_access_grant(
    grant_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    res = await db.execute(
        select(RecruiterAccessGrant).where(
            RecruiterAccessGrant.id == grant_id,
            RecruiterAccessGrant.candidate_user_id == current_user.id,
        )
    )
    grant = res.scalar_one_or_none()
    if grant is None:
        raise AppError("Access grant not found.", status_code=status.HTTP_404_NOT_FOUND)
    now = datetime.now(UTC)
    grant.revoked_at = now
    db.add(
        CandidateConsentRecord(
            candidate_user_id=current_user.id,
            action="grant_revoked",
            scope_json={"grant_id": str(grant.id), "report_id": str(grant.report_id)},
            granted_at=now,
            revoked_at=now,
        )
    )
    await db.commit()
    return {"status": "revoked"}


# --- Recruiter RBAC Endpoints ---
@router.get("/profile", summary="Get the authenticated recruiter's company profile")
async def get_recruiter_profile(
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any] | None:
    rp_res = await db.execute(
        select(RecruiterProfile).where(RecruiterProfile.user_id == recruiter_user.id)
    )
    rp = rp_res.scalar_one_or_none()
    if rp is None:
        return None
    company = await db.get(CompanyProfile, rp.company_id) if rp.company_id else None
    return {
        "recruiter_user_id": str(recruiter_user.id),
        "company_id": str(company.id) if company else None,
        "company_name": company.name if company else None,
        "company_domain": company.domain if company else None,
        "industry": company.industry if company else None,
        "size_band": company.size_band if company else None,
        "is_verified": company.is_verified if company else False,
        "job_title": rp.job_title,
    }


@router.post("/profile", status_code=status.HTTP_201_CREATED)
async def upsert_recruiter_profile(
    payload: RecruiterProfileUpsertRequest,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rp_res = await db.execute(
        select(RecruiterProfile).where(RecruiterProfile.user_id == recruiter_user.id)
    )
    rp = rp_res.scalar_one_or_none()
    if rp is None:
        company = CompanyProfile(
            name=payload.company_name.strip(),
            domain=payload.company_domain,
            industry=payload.industry,
            size_band=payload.size_band,
        )
        db.add(company)
        await db.flush()
        rp = RecruiterProfile(
            user_id=recruiter_user.id,
            company_id=company.id,
            job_title=payload.job_title,
        )
        db.add(rp)
    else:
        company = await db.get(CompanyProfile, rp.company_id)
        if company:
            company.name = payload.company_name.strip()
            company.domain = payload.company_domain
            company.industry = payload.industry
            company.size_band = payload.size_band
        rp.job_title = payload.job_title
    await db.commit()
    return {
        "recruiter_user_id": str(recruiter_user.id),
        "company_name": payload.company_name.strip(),
        "job_title": payload.job_title,
    }


@router.post("/jobs", status_code=status.HTTP_201_CREATED)
async def create_recruiter_job(
    payload: RecruiterJobCreateRequest,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rp_res = await db.execute(
        select(RecruiterProfile).where(RecruiterProfile.user_id == recruiter_user.id)
    )
    rp = rp_res.scalar_one_or_none()
    job = RecruiterJobPosting(
        recruiter_user_id=recruiter_user.id,
        company_id=rp.company_id if rp else None,
        title=payload.title.strip(),
        description=payload.description.strip(),
        mandatory_skills=payload.mandatory_skills,
        preferred_skills=payload.preferred_skills,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return {
        "id": str(job.id),
        "title": job.title,
        "mandatory_skills": job.mandatory_skills,
        "preferred_skills": job.preferred_skills,
    }


@router.get("/jobs")
async def list_recruiter_jobs(
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    res = await db.execute(
        select(RecruiterJobPosting)
        .where(RecruiterJobPosting.recruiter_user_id == recruiter_user.id)
        .order_by(RecruiterJobPosting.created_at.desc())
    )
    return [
        {
            "id": str(j.id),
            "title": j.title,
            "mandatory_skills": j.mandatory_skills,
            "preferred_skills": j.preferred_skills,
        }
        for j in res.scalars().all()
    ]


@router.get("/candidates", summary="View candidate reports with active explicit consent only")
async def list_consented_candidates(
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    now = datetime.now(UTC)
    res = await db.execute(
        select(RecruiterAccessGrant).where(
            RecruiterAccessGrant.recruiter_user_id == recruiter_user.id,
            RecruiterAccessGrant.revoked_at.is_(None),
        )
    )
    grants = res.scalars().all()
    out: list[dict[str, Any]] = []

    for g in grants:
        exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=UTC)
        if exp <= now:
            continue
        candidate = await db.get(User, g.candidate_user_id)
        report = await db.get(CandidateIntelligenceReport, g.report_id)
        if not candidate or not report:
            continue
        allowed = set(g.allowed_sections or [])
        item: dict[str, Any] = {
            "grant_id": str(g.id),
            "candidate_name": candidate.full_name,
            "target_role": report.target_role,
            "expires_at": exp.isoformat(),
            "provenance_note": report.provenance_note,
        }
        if "summary" in allowed:
            item["summary"] = report.summary
        if "strengths" in allowed:
            item["strengths"] = report.strengths
        if "consistency_matrix" in allowed:
            item["consistency_matrix"] = report.consistency_matrix
        if "clarification_areas" in allowed:
            item["clarification_areas"] = report.clarification_areas
        if "suggested_interview_questions" in allowed:
            item["suggested_interview_questions"] = report.suggested_interview_questions
        out.append(item)

    return out


@router.post(
    "/compare",
    summary="Evidence-based side-by-side comparison (no automated accept/reject verdict)",
)
async def compare_consented_candidates(
    payload: CompareCandidatesRequest,
    recruiter_user: User = Depends(require_recruiter),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    job_res = await db.execute(
        select(RecruiterJobPosting).where(
            RecruiterJobPosting.id == payload.job_posting_id,
            RecruiterJobPosting.recruiter_user_id == recruiter_user.id,
        )
    )
    job = job_res.scalar_one_or_none()
    if job is None:
        raise AppError("Job posting not found.", status_code=status.HTTP_404_NOT_FOUND)

    candidates = await list_consented_candidates(recruiter_user=recruiter_user, db=db)
    mand_keys = {canonicalize_skill(s): s for s in job.mandatory_skills}
    pref_keys = {canonicalize_skill(s): s for s in job.preferred_skills}

    comparisons = []
    for c in candidates:
        supported_keys = {canonicalize_skill(s) for s in (c.get("strengths") or [])}
        comparisons.append(
            {
                "candidate_name": c["candidate_name"],
                "supported_mandatory": [v for k, v in mand_keys.items() if k in supported_keys],
                "unverified_or_missing_mandatory": [
                    v for k, v in mand_keys.items() if k not in supported_keys
                ],
                "supported_preferred": [v for k, v in pref_keys.items() if k in supported_keys],
                "clarification_areas": c.get("clarification_areas") or [],
                "suggested_interview_questions": c.get("suggested_interview_questions") or [],
            }
        )

    return {
        "job_title": job.title,
        "decision_notice": (
            "Transparent evidence comparison only. HireProof AI never automatically selects or "
            "rejects candidates — human evaluation is mandatory."
        ),
        "comparisons": comparisons,
    }
