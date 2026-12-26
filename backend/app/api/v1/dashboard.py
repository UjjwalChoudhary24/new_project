"""Real database-backed Candidate Dashboard summary endpoint (zero hardcoded mock stats)."""

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_candidate
from app.core.database import get_db
from app.models.document import UploadedDocument
from app.models.job import JobGuidanceReport, TargetJob
from app.models.phase2 import JobListing
from app.models.phase3 import (
    CandidateIntelligenceReport,
    CareerRoadmap,
    ConnectedAccount,
    JobApplication,
)
from app.models.resume import Resume, ResumeAnalysis
from app.models.user import User
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


class DashboardSummaryResponse(BaseModel):
    profile_completion: int
    skills_count: int
    projects_count: int
    documents_count: int
    target_jobs_count: int
    guidance_reports_count: int
    resumes_count: int
    analyses_count: int
    latest_compatibility_estimate: int | None
    target_roles: list[str]
    # Rich career-focused additions (all real DB records)
    applications_count: int = 0
    application_status_counts: dict[str, int] = {}
    existing_skills: list[dict[str, str]] = []
    missing_skills: list[str] = []
    profile_suggestions: list[str] = []
    recent_jobs: list[dict[str, Any]] = []
    roadmaps_count: int = 0
    active_roadmap_progress: int | None = None
    skill_proof_accounts_count: int = 0
    intelligence_reports_count: int = 0
    recent_activity: list[dict[str, str]] = []


@router.get("/summary", response_model=DashboardSummaryResponse)
async def get_dashboard_summary(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> DashboardSummaryResponse:
    profile = await get_or_create_profile(db, current_user.id)

    async def _count(model: type) -> int:
        res = await db.execute(
            select(func.count()).select_from(model).where(model.user_id == current_user.id)
        )
        return int(res.scalar_one() or 0)

    latest_analysis = (
        await db.execute(
            select(ResumeAnalysis)
            .where(ResumeAnalysis.user_id == current_user.id)
            .order_by(ResumeAnalysis.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    latest_score = latest_analysis.compatibility_score if latest_analysis else None

    latest_guidance = (
        await db.execute(
            select(JobGuidanceReport)
            .where(JobGuidanceReport.user_id == current_user.id)
            .order_by(JobGuidanceReport.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    # Applications breakdown by status
    app_rows = (
        await db.execute(
            select(JobApplication.status, func.count())
            .where(JobApplication.user_id == current_user.id)
            .group_by(JobApplication.status)
        )
    ).all()
    status_counts = {str(status_key): int(cnt) for status_key, cnt in app_rows}
    applications_count = sum(status_counts.values())

    # Deduplicated missing skills from latest real reports
    missing_seen: set[str] = set()
    missing_skills: list[str] = []
    for raw_list in (
        list(latest_guidance.missing_mandatory_skills or []) if latest_guidance else [],
        list(latest_analysis.missing_mandatory_skills or []) if latest_analysis else [],
    ):
        for s in raw_list:
            cleaned = str(s).strip()
            key = cleaned.lower()
            if cleaned and key not in missing_seen:
                missing_seen.add(key)
                missing_skills.append(cleaned)

    # Actionable profile suggestions derived strictly from real missing fields
    suggestions: list[str] = []
    if not profile.headline:
        suggestions.append("Add a clear headline stating your target role and focus.")
    if not profile.summary:
        suggestions.append("Write a concise factual summary highlighting your strengths.")
    if len(profile.skills) == 0:
        suggestions.append("Add your core technical skills so job gap matching can run.")
    if len(profile.educations) == 0:
        suggestions.append("Add your education details for ATS-ready resumes.")
    if len(profile.projects) == 0:
        suggestions.append("Add at least one project with real technologies used.")
    if len(profile.experiences) == 0:
        suggestions.append("Include any internship, freelance, or work experience.")
    if len(profile.certifications) == 0:
        suggestions.append("Add relevant certifications if you hold any.")

    # Recent jobs (public discovered or submitted listings)
    job_rows = (
        await db.execute(
            select(JobListing).order_by(JobListing.created_at.desc()).limit(5)
        )
    ).scalars().all()
    recent_jobs = [
        {
            "id": str(j.id),
            "title": j.title,
            "company_name": j.company_name,
            "location": j.location,
            "work_mode": j.work_mode,
            "apply_url": j.apply_url,
        }
        for j in job_rows
    ]

    # Roadmap progress
    latest_roadmap = (
        await db.execute(
            select(CareerRoadmap)
            .where(CareerRoadmap.user_id == current_user.id)
            .order_by(CareerRoadmap.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    roadmaps_count = await _count(CareerRoadmap)

    # Recent real candidate activity timeline (sorted newest first)
    events: list[tuple[datetime, dict[str, str]]] = []
    for r in (
        await db.execute(
            select(Resume)
            .where(Resume.user_id == current_user.id)
            .order_by(Resume.updated_at.desc())
            .limit(3)
        )
    ).scalars():
        events.append(
            (
                r.updated_at,
                {
                    "type": "resume",
                    "title": f"Updated resume: {r.title}",
                    "timestamp": r.updated_at.isoformat(),
                    "href": "/candidate/resumes",
                },
            )
        )
    for j in (
        await db.execute(
            select(TargetJob)
            .where(TargetJob.user_id == current_user.id)
            .order_by(TargetJob.created_at.desc())
            .limit(3)
        )
    ).scalars():
        events.append(
            (
                j.created_at,
                {
                    "type": "job_analysis",
                    "title": f"Analyzed role: {j.title}",
                    "timestamp": j.created_at.isoformat(),
                    "href": "/candidate/job-guidance",
                },
            )
        )
    for a in (
        await db.execute(
            select(JobApplication)
            .where(JobApplication.user_id == current_user.id)
            .order_by(JobApplication.updated_at.desc())
            .limit(3)
        )
    ).scalars():
        events.append(
            (
                a.updated_at,
                {
                    "type": "application",
                    "title": f"Application ({a.status}): {a.job_role} at {a.company_name}",
                    "timestamp": a.updated_at.isoformat(),
                    "href": "/candidate/applications",
                },
            )
        )
    for rep in (
        await db.execute(
            select(CandidateIntelligenceReport)
            .where(CandidateIntelligenceReport.user_id == current_user.id)
            .order_by(CandidateIntelligenceReport.created_at.desc())
            .limit(2)
        )
    ).scalars():
        events.append(
            (
                rep.created_at,
                {
                    "type": "skill_proof",
                    "title": f"Generated Skill Proof report: {rep.target_role or 'General'}",
                    "timestamp": rep.created_at.isoformat(),
                    "href": "/candidate/skill-proof",
                },
            )
        )

    events.sort(key=lambda pair: pair[0], reverse=True)
    recent_activity = [payload for _, payload in events[:8]]

    accounts_count_res = await db.execute(
        select(func.count())
        .select_from(ConnectedAccount)
        .where(ConnectedAccount.profile_id == profile.id)
    )
    skill_proof_accounts_count = int(accounts_count_res.scalar_one() or 0)

    return DashboardSummaryResponse(
        profile_completion=profile.completion_score,
        skills_count=len(profile.skills),
        projects_count=len(profile.projects),
        documents_count=await _count(UploadedDocument),
        target_jobs_count=await _count(TargetJob),
        guidance_reports_count=await _count(JobGuidanceReport),
        resumes_count=await _count(Resume),
        analyses_count=await _count(ResumeAnalysis),
        latest_compatibility_estimate=latest_score,
        target_roles=list(profile.target_roles or []),
        applications_count=applications_count,
        application_status_counts=status_counts,
        existing_skills=[
            {"name": s.name, "proof_status": s.proof_status}
            for s in profile.skills[:16]
        ],
        missing_skills=missing_skills[:12],
        profile_suggestions=suggestions[:5],
        recent_jobs=recent_jobs,
        roadmaps_count=roadmaps_count,
        active_roadmap_progress=latest_roadmap.progress_percent if latest_roadmap else None,
        skill_proof_accounts_count=skill_proof_accounts_count,
        intelligence_reports_count=await _count(CandidateIntelligenceReport),
        recent_activity=recent_activity,
    )
