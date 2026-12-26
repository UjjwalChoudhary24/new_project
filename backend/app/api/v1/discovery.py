"""Phase 2 API routes: AI Job Discovery Engine (official APIs + manual URL submissions)."""

import hashlib
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.nlp_utils import canonicalize_skill, compute_profile_snapshot_hash
from app.api.deps import require_candidate
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.phase2 import JobListing, JobMatch, JobSource, SavedJob
from app.models.user import User
from app.services.job_connectors import fetch_jobs_from_source
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/discovery", tags=["Job Discovery"])

SUPPORTED_SOURCES: list[dict[str, Any]] = [
    {
        "slug": "greenhouse",
        "name": "Greenhouse Job Boards",
        "source_type": "public_board_api",
        "base_url": "https://boards-api.greenhouse.io",
        "notes": "Official public read-only JSON API for company career boards.",
    },
    {
        "slug": "lever",
        "name": "Lever Postings",
        "source_type": "public_board_api",
        "base_url": "https://api.lever.co",
        "notes": "Official public read-only JSON API for active postings.",
    },
    {
        "slug": "ashby",
        "name": "Ashby Job Boards",
        "source_type": "public_board_api",
        "base_url": "https://api.ashbyhq.com",
        "notes": "Official public read-only job board API.",
    },
    {
        "slug": "adzuna",
        "name": "Adzuna Aggregator",
        "source_type": "official_api",
        "base_url": "https://api.adzuna.com",
        "notes": (
            "Official developer API (requires ADZUNA_APP_ID & ADZUNA_APP_KEY in backend/.env)."
        ),
    },
    {
        "slug": "manual",
        "name": "Candidate-Submitted URL / JD",
        "source_type": "manual_submission",
        "base_url": None,
        "notes": (
            "Permitted fallback for LinkedIn Jobs, Indeed, Naukri.com, Wellfound, and Internshala "
            "(no scraping circumvention)."
        ),
    },
]

COMMON_TECH_SKILLS = [
    "python",
    "java",
    "javascript",
    "typescript",
    "react",
    "next.js",
    "node.js",
    "fastapi",
    "django",
    "flask",
    "postgresql",
    "mysql",
    "mongodb",
    "redis",
    "docker",
    "kubernetes",
    "aws",
    "azure",
    "gcp",
    "git",
    "sql",
    "rest apis",
    "machine learning",
    "pytorch",
    "tensorflow",
    "pandas",
    "numpy",
    "scikit-learn",
    "tailwind",
    "ci/cd",
]


def _extract_known_skills(text: str | None) -> list[str]:
    if not text:
        return []
    lowered = text.lower()
    found = [s for s in COMMON_TECH_SKILLS if s in lowered]
    return found


async def _get_or_create_source(db: AsyncSession, slug: str) -> JobSource:
    res = await db.execute(select(JobSource).where(JobSource.slug == slug))
    src = res.scalar_one_or_none()
    if src is not None:
        return src
    meta = next((s for s in SUPPORTED_SOURCES if s["slug"] == slug), None)
    if meta is None:
        raise AppError(f"Unknown source: {slug}", status_code=status.HTTP_400_BAD_REQUEST)
    src = JobSource(**meta, is_active=True)
    db.add(src)
    await db.commit()
    await db.refresh(src)
    return src


class SyncRequest(BaseModel):
    source_slug: str = Field(min_length=2, max_length=64)
    target_identifier: str = Field(min_length=1, max_length=200)
    query: str | None = Field(default=None, max_length=200)


class ManualJobRequest(BaseModel):
    platform_label: str = Field(default="manual", max_length=80)
    title: str = Field(min_length=2, max_length=250)
    company_name: str = Field(min_length=1, max_length=200)
    location: str | None = Field(default=None, max_length=200)
    work_mode: str | None = Field(default=None, max_length=60)
    salary_text: str | None = Field(default=None, max_length=150)
    apply_url: str = Field(min_length=8, max_length=1000)
    raw_description: str = Field(min_length=10, max_length=25000)


class JobListingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source_name: str
    source_slug: str
    title: str
    company_name: str
    location: str | None
    work_mode: str | None
    salary_text: str | None
    apply_url: str
    extracted_skills: list[str]
    is_saved: bool = False
    last_synced_at: datetime | None


class JobMatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_listing_id: UUID
    matching_skills: list[str]
    missing_mandatory_skills: list[str]
    missing_preferred_skills: list[str]
    suitability_summary: str
    created_at: datetime


@router.get("/sources", summary="List supported official & permitted job sources")
async def list_sources() -> list[dict[str, Any]]:
    settings = get_settings()
    adzuna_ready = bool(settings.adzuna_app_id and settings.adzuna_app_key)
    out = []
    for src in SUPPORTED_SOURCES:
        out.append(
            {
                **src,
                "configured": adzuna_ready if src["slug"] == "adzuna" else True,
            }
        )
    return out


@router.post("/sync", summary="Sync jobs from an official public board API or Adzuna")
async def sync_jobs(
    payload: SyncRequest,
    _current_user: User = Depends(require_candidate),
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

    await db.commit()
    return {
        "source": source.slug,
        "synced_count": created_or_updated,
        "last_synced_at": now.isoformat(),
    }


@router.post(
    "/manual",
    response_model=JobListingResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a job URL & JD from LinkedIn/Indeed/Naukri/Wellfound/Internshala",
)
async def submit_manual_job(
    payload: ManualJobRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> JobListingResponse:
    if not payload.apply_url.lower().startswith(("https://", "http://")):
        raise AppError(
            "Job URL must start with http:// or https://.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    source = await _get_or_create_source(db, "manual")
    ext_id = hashlib.sha256(
        f"{current_user.id}:{payload.apply_url.strip()}".encode()
    ).hexdigest()[:40]

    res = await db.execute(
        select(JobListing).where(
            JobListing.source_id == source.id,
            JobListing.external_id == ext_id,
        )
    )
    listing = res.scalar_one_or_none()
    now = datetime.now(UTC)
    skills = _extract_known_skills(payload.raw_description)

    if listing is None:
        listing = JobListing(
            source_id=source.id,
            external_id=ext_id,
            title=payload.title.strip(),
            company_name=payload.company_name.strip(),
            location=payload.location,
            work_mode=payload.work_mode,
            salary_text=payload.salary_text,
            apply_url=payload.apply_url.strip(),
            raw_description=payload.raw_description.strip(),
            extracted_skills=skills,
            last_synced_at=now,
            submitted_by_user_id=current_user.id,
        )
        db.add(listing)
        await db.commit()
        await db.refresh(listing)

    return JobListingResponse(
        id=listing.id,
        source_name=f"Manual ({payload.platform_label})",
        source_slug=source.slug,
        title=listing.title,
        company_name=listing.company_name,
        location=listing.location,
        work_mode=listing.work_mode,
        salary_text=listing.salary_text,
        apply_url=listing.apply_url,
        extracted_skills=listing.extracted_skills,
        is_saved=False,
        last_synced_at=listing.last_synced_at,
    )


@router.get("/jobs", response_model=list[JobListingResponse], summary="Search discovered jobs")
async def list_discovered_jobs(
    q: str | None = Query(default=None),
    source: str | None = Query(default=None),
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[JobListingResponse]:
    stmt = (
        select(JobListing)
        .options(selectinload(JobListing.source))
        .order_by(JobListing.created_at.desc())
        .limit(100)
    )
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                JobListing.title.ilike(pattern),
                JobListing.company_name.ilike(pattern),
                JobListing.location.ilike(pattern),
            )
        )
    if source:
        stmt = stmt.join(JobSource, JobSource.id == JobListing.source_id).where(
            JobSource.slug == source.strip().lower()
        )
    res = await db.execute(stmt)
    listings = res.scalars().all()

    saved_res = await db.execute(
        select(SavedJob.job_listing_id).where(SavedJob.user_id == current_user.id)
    )
    saved_ids = set(saved_res.scalars().all())

    return [
        JobListingResponse(
            id=j.id,
            source_name=j.source.name,
            source_slug=j.source.slug,
            title=j.title,
            company_name=j.company_name,
            location=j.location,
            work_mode=j.work_mode,
            salary_text=j.salary_text,
            apply_url=j.apply_url,
            extracted_skills=j.extracted_skills,
            is_saved=j.id in saved_ids,
            last_synced_at=j.last_synced_at,
        )
        for j in listings
    ]


@router.post("/jobs/{job_id}/save", status_code=status.HTTP_201_CREATED)
async def save_job(
    job_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    exists = await db.execute(select(JobListing.id).where(JobListing.id == job_id))
    if exists.scalar_one_or_none() is None:
        raise AppError("Job listing not found.", status_code=status.HTTP_404_NOT_FOUND)
    already = await db.execute(
        select(SavedJob).where(
            SavedJob.user_id == current_user.id,
            SavedJob.job_listing_id == job_id,
        )
    )
    if already.scalar_one_or_none() is None:
        db.add(SavedJob(user_id=current_user.id, job_listing_id=job_id))
        await db.commit()
    return {"status": "saved"}


@router.delete("/jobs/{job_id}/save", status_code=status.HTTP_204_NO_CONTENT)
async def unsave_job(
    job_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    res = await db.execute(
        select(SavedJob).where(
            SavedJob.user_id == current_user.id,
            SavedJob.job_listing_id == job_id,
        )
    )
    row = res.scalar_one_or_none()
    if row is not None:
        await db.delete(row)
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/jobs/{job_id}/match", response_model=JobMatchResponse)
async def match_job_to_profile(
    job_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> JobMatchResponse:
    job_res = await db.execute(select(JobListing).where(JobListing.id == job_id))
    job = job_res.scalar_one_or_none()
    if job is None:
        raise AppError("Job listing not found.", status_code=status.HTTP_404_NOT_FOUND)

    profile = await get_or_create_profile(db, current_user.id)
    profile_keys = {canonicalize_skill(s.name) for s in profile.skills}
    job_skills = job.extracted_skills or []

    matched = [s for s in job_skills if canonicalize_skill(s) in profile_keys]
    missing = [s for s in job_skills if canonicalize_skill(s) not in profile_keys]

    if not job_skills:
        summary = "No specific technical keywords were detected in this posting."
    else:
        summary = (
            f"Matched {len(matched)} of {len(job_skills)} detected skills from the posting "
            f"against your current Candidate Profile."
        )

    match = JobMatch(
        user_id=current_user.id,
        job_listing_id=job.id,
        matching_skills=matched,
        missing_mandatory_skills=missing,
        missing_preferred_skills=[],
        suitability_summary=summary,
        profile_snapshot_hash=compute_profile_snapshot_hash({"skills": sorted(profile_keys)}),
    )
    db.add(match)
    await db.commit()
    await db.refresh(match)
    return JobMatchResponse.model_validate(match)
