"""Phase 3 API routes: Skill Proof Engine, Evidence Cross-Checker & Intelligence Reports."""

import secrets
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.nlp_utils import canonicalize_skill
from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.phase3 import (
    CandidateIntelligenceReport,
    ConnectedAccount,
    ProfileEvidence,
    RepositoryAnalysis,
)
from app.models.user import User
from app.services.evidence_connectors import (
    fetch_github_public_repos,
    fetch_huggingface_public_models,
    validate_safe_external_url,
)
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/skill-proof", tags=["Skill Proof & Candidate Intelligence"])

ProviderKey = Literal["github", "huggingface", "kaggle", "portfolio", "blog"]


class ConnectAccountRequest(BaseModel):
    provider: ProviderKey
    external_handle: str = Field(min_length=1, max_length=255)
    profile_url: str = Field(min_length=8, max_length=1000)


class GenerateReportRequest(BaseModel):
    target_role: str | None = Field(default=None, max_length=200)
    is_shared: bool = False


@router.get("/overview", summary="Get connected accounts, repo analyses, evidence & reports")
async def get_skill_proof_overview(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, current_user.id)

    acc_res = await db.execute(
        select(ConnectedAccount)
        .where(ConnectedAccount.profile_id == profile.id)
        .options(selectinload(ConnectedAccount.repository_analyses))
    )
    accounts = acc_res.scalars().all()

    ev_res = await db.execute(
        select(ProfileEvidence)
        .where(ProfileEvidence.profile_id == profile.id)
        .order_by(ProfileEvidence.created_at.desc())
    )
    evidence = ev_res.scalars().all()

    rep_res = await db.execute(
        select(CandidateIntelligenceReport)
        .where(CandidateIntelligenceReport.user_id == current_user.id)
        .order_by(CandidateIntelligenceReport.created_at.desc())
    )
    reports = rep_res.scalars().all()

    return {
        "accounts": [
            {
                "id": str(a.id),
                "provider": a.provider,
                "external_handle": a.external_handle,
                "profile_url": a.profile_url,
                "status": a.status,
                "last_synced_at": a.last_synced_at.isoformat() if a.last_synced_at else None,
                "repositories": [
                    {
                        "id": str(r.id),
                        "repo_full_name": r.repo_full_name,
                        "repo_url": r.repo_url,
                        "primary_language": r.primary_language,
                        "has_readme": r.has_readme,
                        "has_tests": r.has_tests,
                        "dependency_files": r.dependency_files,
                        "technical_summary": r.technical_summary,
                    }
                    for r in a.repository_analyses
                ],
            }
            for a in accounts
        ],
        "evidence": [
            {
                "id": str(e.id),
                "skill_name": e.skill_name,
                "claim_alignment": e.claim_alignment,
                "fact_type": e.fact_type,
                "source_type": e.source_type,
                "source_url": e.source_url,
                "evidence_excerpt": e.evidence_excerpt,
                "last_checked_at": e.last_checked_at.isoformat() if e.last_checked_at else None,
            }
            for e in evidence
        ],
        "reports": [
            {
                "id": str(rep.id),
                "target_role": rep.target_role,
                "share_slug": rep.share_slug,
                "is_shared": rep.is_shared,
                "summary": rep.summary,
                "strengths": rep.strengths,
                "missing_evidence": rep.missing_evidence,
                "consistency_matrix": rep.consistency_matrix,
                "clarification_areas": rep.clarification_areas,
                "suggested_interview_questions": rep.suggested_interview_questions,
                "provenance_note": rep.provenance_note,
                "created_at": rep.created_at.isoformat(),
            }
            for rep in reports
        ],
    }


@router.post("/connect", status_code=status.HTTP_201_CREATED)
async def connect_account(
    payload: ConnectAccountRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    safe_url = validate_safe_external_url(payload.profile_url)
    profile = await get_or_create_profile(db, current_user.id)

    res = await db.execute(
        select(ConnectedAccount).where(
            ConnectedAccount.profile_id == profile.id,
            ConnectedAccount.provider == payload.provider,
        )
    )
    account = res.scalar_one_or_none()
    if account is None:
        account = ConnectedAccount(
            profile_id=profile.id,
            provider=payload.provider,
            external_handle=payload.external_handle.strip(),
            profile_url=safe_url,
            status="linked",
        )
        db.add(account)
    else:
        account.external_handle = payload.external_handle.strip()
        account.profile_url = safe_url
    await db.commit()
    await db.refresh(account)
    return {
        "id": str(account.id),
        "provider": account.provider,
        "external_handle": account.external_handle,
        "status": account.status,
    }


async def _upsert_repos(
    db: AsyncSession,
    *,
    account: ConnectedAccount,
    repos: list[dict[str, Any]],
) -> int:
    now = datetime.now(UTC)
    for item in repos:
        res = await db.execute(
            select(RepositoryAnalysis).where(
                RepositoryAnalysis.connected_account_id == account.id,
                RepositoryAnalysis.repo_full_name == item["repo_full_name"],
            )
        )
        existing = res.scalar_one_or_none()
        if existing is None:
            db.add(
                RepositoryAnalysis(
                    connected_account_id=account.id,
                    last_checked_at=now,
                    **item,
                )
            )
        else:
            for k, v in item.items():
                setattr(existing, k, v)
            existing.last_checked_at = now
    account.status = "synced"
    account.last_synced_at = now
    await db.commit()
    return len(repos)


@router.post("/sync/github")
async def sync_github(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, current_user.id)
    res = await db.execute(
        select(ConnectedAccount).where(
            ConnectedAccount.profile_id == profile.id,
            ConnectedAccount.provider == "github",
        )
    )
    account = res.scalar_one_or_none()
    if account is None:
        raise AppError(
            "Connect your GitHub account first.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    repos = await fetch_github_public_repos(account.external_handle)
    count = await _upsert_repos(db, account=account, repos=repos)
    return {
        "provider": "github",
        "synced_repos": count,
        "note": "Public repositories indexed. Skills are NOT auto-marked verified.",
    }


@router.post("/sync/huggingface")
async def sync_huggingface(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, current_user.id)
    res = await db.execute(
        select(ConnectedAccount).where(
            ConnectedAccount.profile_id == profile.id,
            ConnectedAccount.provider == "huggingface",
        )
    )
    account = res.scalar_one_or_none()
    if account is None:
        raise AppError(
            "Connect your Hugging Face account first.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    models = await fetch_huggingface_public_models(account.external_handle)
    count = await _upsert_repos(db, account=account, repos=models)
    return {"provider": "huggingface", "synced_models": count}


@router.post("/cross-check", summary="Cross-check claimed profile skills against linked evidence")
async def cross_check_evidence(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, current_user.id)
    now = datetime.now(UTC)

    acc_res = await db.execute(
        select(ConnectedAccount)
        .where(ConnectedAccount.profile_id == profile.id)
        .options(selectinload(ConnectedAccount.repository_analyses))
    )
    accounts = acc_res.scalars().all()
    all_repos = [r for a in accounts for r in a.repository_analyses]

    # Replace previous computed evidence snapshots cleanly for this profile.
    await db.execute(delete(ProfileEvidence).where(ProfileEvidence.profile_id == profile.id))

    findings: list[ProfileEvidence] = []
    for skill in profile.skills:
        s_key = canonicalize_skill(skill.name)
        matching_repos = [
            r
            for r in all_repos
            if s_key in " ".join([
                r.primary_language or "",
                " ".join(r.languages or []),
                " ".join(r.topics or []),
                r.description or "",
                r.repo_full_name,
            ]).lower()
        ]
        matching_projects = [
            p
            for p in profile.projects
            if s_key
            in " ".join([p.title, p.description or "", " ".join(p.tech_stack or [])]).lower()
        ]

        if matching_repos:
            top = matching_repos[0]
            alignment = "supported" if (top.has_readme and top.has_tests) else "partially_supported"
            excerpt = (
                f"Public repository '{top.repo_full_name}' references {skill.name}. "
                f"README: {'yes' if top.has_readme else 'no'}, "
                f"Tests: {'yes' if top.has_tests else 'no'}."
            )
            ev = ProfileEvidence(
                profile_id=profile.id,
                skill_name=skill.name,
                claim_alignment=alignment,
                fact_type="verified_fact",
                source_type="public_repository",
                source_url=top.repo_url,
                evidence_excerpt=excerpt,
                last_checked_at=now,
            )
        elif matching_projects:
            top_p = matching_projects[0]
            ev = ProfileEvidence(
                profile_id=profile.id,
                skill_name=skill.name,
                claim_alignment="partially_supported",
                fact_type="candidate_provided",
                source_type="profile_project",
                source_url=top_p.repo_url or top_p.live_url,
                evidence_excerpt=(
                    f"Candidate-provided project '{top_p.title}' lists {skill.name} "
                    "(not yet corroborated by an analyzed public repository)."
                ),
                last_checked_at=now,
            )
        else:
            # Never accuse a candidate of dishonesty — private/academic work is common.
            ev = ProfileEvidence(
                profile_id=profile.id,
                skill_name=skill.name,
                claim_alignment="insufficient_evidence",
                fact_type="ai_assessment",
                source_type="none",
                source_url=None,
                evidence_excerpt=(
                    "No public repository or linked project currently demonstrates this skill. "
                    "Add a public sample or discuss private/coursework experience in interviews."
                ),
                last_checked_at=now,
            )
        db.add(ev)
        findings.append(ev)

    await db.commit()
    return {
        "evaluated_skills": len(findings),
        "supported": sum(1 for f in findings if f.claim_alignment == "supported"),
        "partially_supported": sum(
            1 for f in findings if f.claim_alignment == "partially_supported"
        ),
        "insufficient_evidence": sum(
            1 for f in findings if f.claim_alignment == "insufficient_evidence"
        ),
    }


@router.post(
    "/reports/generate",
    status_code=status.HTTP_201_CREATED,
    summary="Generate a structured, evidence-backed Candidate Intelligence Report",
)
async def generate_intelligence_report(
    payload: GenerateReportRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, current_user.id)
    ev_res = await db.execute(
        select(ProfileEvidence).where(ProfileEvidence.profile_id == profile.id)
    )
    evidence = ev_res.scalars().all()
    if not evidence:
        await cross_check_evidence(current_user=current_user, db=db)
        ev_res = await db.execute(
            select(ProfileEvidence).where(ProfileEvidence.profile_id == profile.id)
        )
        evidence = ev_res.scalars().all()

    strengths = [e.skill_name for e in evidence if e.claim_alignment == "supported"]
    partial = [e.skill_name for e in evidence if e.claim_alignment == "partially_supported"]
    missing = [e.skill_name for e in evidence if e.claim_alignment == "insufficient_evidence"]

    consistency_matrix = [
        {
            "skill": e.skill_name,
            "alignment": e.claim_alignment,
            "fact_type": e.fact_type,
            "source_url": e.source_url,
            "excerpt": e.evidence_excerpt,
        }
        for e in evidence
    ]
    clarifications = [
        f"Discuss practical experience with {skill} (no public artifact linked)."
        for skill in missing[:5]
    ]
    questions = [
        f"Walk through an architecture or debugging decision you made using {skill}."
        for skill in (strengths + partial + missing)[:5]
    ]

    share_slug = secrets.token_urlsafe(12) if payload.is_shared else None
    report = CandidateIntelligenceReport(
        user_id=current_user.id,
        profile_id=profile.id,
        target_role=payload.target_role,
        share_slug=share_slug,
        is_shared=payload.is_shared,
        summary=(
            f"{len(strengths)} skill(s) supported by tested/documented public evidence, "
            f"{len(partial)} partially supported, and {len(missing)} with insufficient "
            "public evidence (requires clarification — not an indicator of dishonesty)."
        ),
        strengths=strengths,
        missing_evidence=missing,
        consistency_matrix=consistency_matrix,
        clarification_areas=clarifications,
        suggested_interview_questions=questions,
        provenance_note=(
            "Clearly separates public repository facts, candidate-provided entries, and "
            "automated alignment checks. Human review is required for all hiring decisions."
        ),
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return {
        "id": str(report.id),
        "target_role": report.target_role,
        "share_slug": report.share_slug,
        "is_shared": report.is_shared,
        "summary": report.summary,
        "strengths": report.strengths,
        "missing_evidence": report.missing_evidence,
        "consistency_matrix": report.consistency_matrix,
        "clarification_areas": report.clarification_areas,
        "suggested_interview_questions": report.suggested_interview_questions,
        "provenance_note": report.provenance_note,
    }


@router.delete("/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_report(
    report_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    res = await db.execute(
        select(CandidateIntelligenceReport).where(
            CandidateIntelligenceReport.id == report_id,
            CandidateIntelligenceReport.user_id == current_user.id,
        )
    )
    rep = res.scalar_one_or_none()
    if rep is None:
        raise AppError("Report not found.", status_code=status.HTTP_404_NOT_FOUND)
    await db.delete(rep)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
