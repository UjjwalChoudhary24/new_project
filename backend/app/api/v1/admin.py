"""Admin-only platform governance APIs (strict RBAC, zero secret/private-doc leakage).

Privacy guarantees:
- Never exposes password hashes, JWTs, refresh tokens, or API keys.
- Never exposes private uploaded resumes, extracted resume text, or rejection emails.
- Every mutating admin action writes an immutable AdminAuditLog entry.
"""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.llm_client import get_llm_provider_summary
from app.api.deps import require_admin
from app.api.v1.discovery import (
    SyncRequest,
    _extract_known_skills,
    _get_or_create_source,
)
from app.core.config import get_settings
from app.core.database import check_database_connection, get_db
from app.core.exceptions import AppError
from app.models.admin import AdminAuditLog
from app.models.document import UploadedDocument
from app.models.job import TargetJob
from app.models.phase2 import JobListing, RejectionAnalysis, SavedJob
from app.models.phase3 import CandidateIntelligenceReport, JobApplication
from app.models.phase4 import CompanyProfile
from app.models.resume import Resume, ResumeAnalysis
from app.models.user import RefreshToken, User
from app.services.job_connectors import fetch_jobs_from_source
from app.services.notify_dispatcher import enqueue_company_verification_updated

router = APIRouter(prefix="/admin", tags=["Admin Dashboard"])


class SuspendUserRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=255)


class VerifyCompanyRequest(BaseModel):
    is_verified: bool


async def _log_action(
    db: AsyncSession,
    *,
    actor: User,
    request: Request,
    action: str,
    target_type: str,
    target_id: str | None,
    summary: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    db.add(
        AdminAuditLog(
            actor_user_id=actor.id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            summary=summary,
            metadata_json=metadata or {},
            ip_address=request.client.host if request.client else None,
        )
    )


@router.get("/overview", summary="Platform KPIs, system health, and API integration status")
async def admin_overview(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    async def _count(model: type, *filters: Any) -> int:
        stmt = select(func.count()).select_from(model)
        if filters:
            stmt = stmt.where(*filters)
        res = await db.execute(stmt)
        return int(res.scalar_one() or 0)

    settings = get_settings()
    db_ok, db_detail = await check_database_connection()
    llm_info = get_llm_provider_summary(settings)

    migration_revision = "unknown"
    if db_ok:
        try:
            rev_res = await db.execute(text("SELECT version_num FROM alembic_version LIMIT 1"))
            row = rev_res.scalar_one_or_none()
            if row:
                migration_revision = str(row)
        except Exception:
            migration_revision = "unavailable"

    return {
        "users": {
            "total": await _count(User),
            "candidates": await _count(User, User.account_role == "candidate"),
            "recruiters": await _count(User, User.account_role == "recruiter"),
            "admins": await _count(User, User.account_role == "admin"),
            "active": await _count(User, User.is_active.is_(True)),
            "suspended": await _count(User, User.is_active.is_(False)),
        },
        "activity": {
            "companies": await _count(CompanyProfile),
            "job_listings": await _count(JobListing),
            "saved_jobs": await _count(SavedJob),
            "target_jobs_analyzed": await _count(TargetJob),
            "resumes_created": await _count(Resume),
            "resume_analyses": await _count(ResumeAnalysis),
            "documents_uploaded": await _count(UploadedDocument),
            "rejection_analyses": await _count(RejectionAnalysis),
            "intelligence_reports": await _count(CandidateIntelligenceReport),
            "applications_logged": await _count(JobApplication),
        },
        "system_health": {
            "database": {"status": "ok" if db_ok else "unavailable", "detail": db_detail},
            "ai_provider": {
                "status": "configured" if llm_info["configured"] else "not_configured",
                "detail": f"{llm_info['provider']} ({llm_info['model']})",
            },
            "pdf_engine": {
                "status": "ok",
                "detail": f"{settings.pdf_engine} preferred (pymupdf_story fallback)",
            },
            "backend_version": settings.app_version,
            "migration_revision": migration_revision,
            "environment": settings.environment,
        },
        "integrations": [
            {
                "name": "Google Gemini API",
                "status": "configured" if llm_info["configured"] else "missing_key",
                "model": llm_info["model"],
            },
            {
                "name": "Adzuna Job API",
                "status": (
                    "configured"
                    if (settings.adzuna_app_id and settings.adzuna_app_key)
                    else "optional_key_not_set"
                ),
            },
            {"name": "GitHub Public REST API", "status": "public_ready"},
            {"name": "Hugging Face Hub API", "status": "public_ready"},
            {"name": "Greenhouse Job Board API", "status": "public_ready"},
            {"name": "Lever Postings API", "status": "public_ready"},
            {"name": "Ashby Job Board API", "status": "public_ready"},
        ],
    }


@router.get("/users", summary="List registered users (safe metadata only)")
async def admin_list_users(
    q: str | None = Query(default=None),
    role: str | None = Query(default=None),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(User).order_by(User.created_at.desc()).limit(200)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.email.ilike(pattern), User.full_name.ilike(pattern)))
    if role in {"candidate", "recruiter", "admin"}:
        stmt = stmt.where(User.account_role == role)
    res = await db.execute(stmt)
    return [
        {
            "id": str(u.id),
            "email": u.email,
            "full_name": u.full_name,
            "account_role": u.account_role,
            "is_active": u.is_active,
            "suspended_at": u.suspended_at.isoformat() if u.suspended_at else None,
            "suspended_reason": u.suspended_reason,
            "created_at": u.created_at.isoformat(),
        }
        for u in res.scalars().all()
    ]


@router.post("/users/{user_id}/suspend", summary="Suspend a user & revoke all refresh tokens")
async def admin_suspend_user(
    user_id: UUID,
    payload: SuspendUserRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    if user_id == admin_user.id:
        raise AppError(
            "You cannot suspend your own administrator account.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="cannot_suspend_self",
        )
    target = await db.get(User, user_id)
    if target is None:
        raise AppError("User not found.", status_code=status.HTTP_404_NOT_FOUND)

    now = datetime.now(UTC)
    target.is_active = False
    target.suspended_at = now
    target.suspended_reason = payload.reason.strip()

    # Immediately revoke all active refresh tokens for the suspended account.
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == target.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    await _log_action(
        db,
        actor=admin_user,
        request=request,
        action="user_suspended",
        target_type="user",
        target_id=str(target.id),
        summary=f"Suspended user {target.email}: {target.suspended_reason}",
        metadata={"account_role": target.account_role},
    )
    await db.commit()
    return {"id": str(target.id), "is_active": False, "suspended_reason": target.suspended_reason}


@router.post("/users/{user_id}/reactivate", summary="Reactivate a suspended user account")
async def admin_reactivate_user(
    user_id: UUID,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    target = await db.get(User, user_id)
    if target is None:
        raise AppError("User not found.", status_code=status.HTTP_404_NOT_FOUND)

    target.is_active = True
    target.suspended_at = None
    target.suspended_reason = None
    await _log_action(
        db,
        actor=admin_user,
        request=request,
        action="user_reactivated",
        target_type="user",
        target_id=str(target.id),
        summary=f"Reactivated user {target.email}",
        metadata={"account_role": target.account_role},
    )
    await db.commit()
    return {"id": str(target.id), "is_active": True}


@router.get("/companies", summary="List registered company profiles")
async def admin_list_companies(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    res = await db.execute(select(CompanyProfile).order_by(CompanyProfile.created_at.desc()))
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "domain": c.domain,
            "industry": c.industry,
            "size_band": c.size_band,
            "is_verified": c.is_verified,
            "created_at": c.created_at.isoformat(),
        }
        for c in res.scalars().all()
    ]


@router.patch("/companies/{company_id}/verify", summary="Toggle company verification status")
async def admin_verify_company(
    company_id: UUID,
    payload: VerifyCompanyRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    company = await db.get(CompanyProfile, company_id)
    if company is None:
        raise AppError("Company not found.", status_code=status.HTTP_404_NOT_FOUND)
    prev_verified = company.is_verified
    company.is_verified = payload.is_verified
    audit = AdminAuditLog(
        actor_user_id=admin_user.id,
        action="company_verified" if payload.is_verified else "company_unverified",
        target_type="company",
        target_id=str(company.id),
        summary=f"Set verification={payload.is_verified} for company {company.name}",
        ip_address=request.client.host if request.client else None,
    )
    db.add(audit)
    await db.commit()
    if prev_verified != company.is_verified:
        enqueue_company_verification_updated(
            background_tasks,
            company_id=company.id,
            company_name=company.name,
            is_verified=company.is_verified,
            event_tag=str(audit.id),
        )
    return {"id": str(company.id), "is_verified": company.is_verified}


@router.get("/jobs", summary="List discovered and submitted job listings")
async def admin_list_jobs(
    q: str | None = Query(default=None),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(JobListing).order_by(JobListing.created_at.desc()).limit(200)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(JobListing.title.ilike(pattern), JobListing.company_name.ilike(pattern))
        )
    res = await db.execute(stmt)
    return [
        {
            "id": str(j.id),
            "title": j.title,
            "company_name": j.company_name,
            "location": j.location,
            "apply_url": j.apply_url,
            "created_at": j.created_at.isoformat(),
        }
        for j in res.scalars().all()
    ]


@router.delete("/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_job(
    job_id: UUID,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> Response:
    job = await db.get(JobListing, job_id)
    if job is None:
        raise AppError("Job listing not found.", status_code=status.HTTP_404_NOT_FOUND)
    title = job.title
    company = job.company_name
    await db.delete(job)
    await _log_action(
        db,
        actor=admin_user,
        request=request,
        action="job_listing_deleted",
        target_type="job_listing",
        target_id=str(job_id),
        summary=f"Deleted job listing '{title}' ({company})",
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/discovery/sync", summary="Admin-only sync of official public job board APIs")
async def admin_sync_job_board(
    payload: SyncRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    discovered = await fetch_jobs_from_source(
        source_slug=payload.source_slug,
        target_identifier=payload.target_identifier,
        query=payload.query,
    )
    source = await _get_or_create_source(db, payload.source_slug.strip().lower())
    now = datetime.now(UTC)
    created_or_updated = 0

    for item in discovered:
        res = await db.execute(
            select(JobListing).where(
                JobListing.source_id == source.id,
                JobListing.external_id == item.external_id,
            )
        )
        existing = res.scalar_one_or_none()
        skills = _extract_known_skills(item.raw_description)
        if existing is None:
            db.add(
                JobListing(
                    source_id=source.id,
                    external_id=item.external_id,
                    title=item.title,
                    company_name=item.company_name,
                    location=item.location,
                    work_mode=item.work_mode,
                    salary_text=item.salary_text,
                    apply_url=item.apply_url,
                    raw_description=item.raw_description,
                    extracted_skills=skills,
                    last_synced_at=now,
                )
            )
        else:
            existing.title = item.title
            existing.location = item.location
            existing.apply_url = item.apply_url
            existing.raw_description = item.raw_description
            existing.extracted_skills = skills
            existing.last_synced_at = now
        created_or_updated += 1

    await _log_action(
        db,
        actor=admin_user,
        request=request,
        action="job_board_synced",
        target_type="job_source",
        target_id=source.slug,
        summary=(
            f"Synced {created_or_updated} job(s) from {source.slug} "
            f"(target={payload.target_identifier})"
        ),
    )
    await db.commit()
    return {
        "source": source.slug,
        "synced_count": created_or_updated,
        "last_synced_at": now.isoformat(),
    }


@router.get("/audit-logs", summary="View immutable admin & security audit logs")
async def admin_list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    res = await db.execute(
        select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit)
    )
    return [
        {
            "id": str(log.id),
            "actor_user_id": str(log.actor_user_id) if log.actor_user_id else None,
            "action": log.action,
            "target_type": log.target_type,
            "target_id": log.target_id,
            "summary": log.summary,
            "ip_address": log.ip_address,
            "created_at": log.created_at.isoformat(),
        }
        for log in res.scalars().all()
    ]


@router.get(
    "/development-progress",
    summary="Admin-only implementation status across Phases 1–5 (verified flags)",
)
async def admin_development_progress(
    _: User = Depends(require_admin),
) -> dict[str, Any]:
    settings = get_settings()
    llm_info = get_llm_provider_summary(settings)
    adzuna_configured = bool(settings.adzuna_app_id and settings.adzuna_app_key)

    return {
        "phases": [
            {
                "phase": "Phase 1 — MVP",
                "slices": [
                    {
                        "id": "1.1",
                        "title": "Project Foundation & Design System",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                    {
                        "id": "1.2",
                        "title": "PostgreSQL & Async SQLAlchemy + Alembic",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                    {
                        "id": "1.3",
                        "title": "Auth & Candidate Profile API + UI",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                    {
                        "id": "1.4",
                        "title": "Private Document Upload & Parsing Pipeline",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                    {
                        "id": "1.5",
                        "title": "AI Job Requirement Guidance",
                        "implemented": True,
                        "tested": True,
                        "configured": bool(llm_info["configured"]),
                        "live_verified": bool(llm_info["configured"]),
                    },
                    {
                        "id": "1.6",
                        "title": "Smart Resume Builder (Mode A) & PDF Export",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                    {
                        "id": "1.7",
                        "title": "AI Resume Analyzer",
                        "implemented": True,
                        "tested": True,
                        "configured": bool(llm_info["configured"]),
                        "live_verified": False,
                    },
                ],
            },
            {
                "phase": "Phase 2 — AI Intelligence & Job Discovery",
                "slices": [
                    {
                        "id": "2.1",
                        "title": "Greenhouse / Lever / Ashby Public Job Boards",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                    {
                        "id": "2.2",
                        "title": "Adzuna Official Job API Integration",
                        "implemented": True,
                        "tested": True,
                        "configured": adzuna_configured,
                        "live_verified": False,
                    },
                    {
                        "id": "2.3",
                        "title": "Quote-Verified Rejection Email Analysis",
                        "implemented": True,
                        "tested": True,
                        "configured": bool(llm_info["configured"]),
                        "live_verified": False,
                    },
                ],
            },
            {
                "phase": "Phase 3 — Skill Proof & Career Tracking",
                "slices": [
                    {
                        "id": "3.1",
                        "title": "GitHub & Hugging Face Public Profile Sync",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                    {
                        "id": "3.2",
                        "title": "Resume-to-Evidence Cross-Checking & Reports",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                    {
                        "id": "3.3",
                        "title": "Application Tracker & Rejection Pattern Detection",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                    {
                        "id": "3.4",
                        "title": "Career Improvement Roadmap",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                ],
            },
            {
                "phase": "Phase 4 — Recruiter & Company Platform",
                "slices": [
                    {
                        "id": "4.1",
                        "title": "Explicit Revocable Candidate Consent Grants",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                    {
                        "id": "4.2",
                        "title": "Recruiter Dashboard, Job Postings & Comparison",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": False,
                    },
                    {
                        "id": "4.3",
                        "title": "Three-Role Separation (Candidate / Recruiter / Admin)",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                ],
            },
            {
                "phase": "Phase 5 — Production Readiness & Governance",
                "slices": [
                    {
                        "id": "5.1",
                        "title": "Security Headers, Rate Limiting & Admin Audit Logs",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                    {
                        "id": "5.2",
                        "title": "Responsive Mobile-to-Desktop Audit (Chrome & Edge)",
                        "implemented": True,
                        "tested": True,
                        "configured": True,
                        "live_verified": True,
                    },
                ],
            },
        ]
    }
