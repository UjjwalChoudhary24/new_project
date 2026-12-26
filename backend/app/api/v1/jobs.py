"""Module 1 API routes: AI Job Requirement Guidance & saved target jobs."""

from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.llm_client import BaseLLMProvider, get_llm_provider
from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.job import TargetJob
from app.models.user import User
from app.schemas.job import (
    JobAnalyzeRequest,
    JobGuidanceReportResponse,
    TargetJobDetailResponse,
    TargetJobSummaryResponse,
)
from app.services.job_guidance_service import (
    analyze_and_save_target_job,
    generate_guidance_for_job,
)

router = APIRouter(prefix="/jobs", tags=["Job Requirement Guidance"])


def _get_provider() -> BaseLLMProvider:
    return get_llm_provider()


async def _load_user_job(db: AsyncSession, *, job_id: UUID, user_id: UUID) -> TargetJob:
    stmt = (
        select(TargetJob)
        .where(TargetJob.id == job_id, TargetJob.user_id == user_id)
        .execution_options(populate_existing=True)
        .options(selectinload(TargetJob.guidance_reports))
    )
    result = await db.execute(stmt)
    job = result.scalar_one_or_none()
    if job is None:
        raise AppError(
            "Target job not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            code="target_job_not_found",
        )
    return job


@router.post(
    "/analyze",
    response_model=TargetJobDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Analyze target job requirements and generate a personalized skill-gap report",
)
async def analyze_job(
    payload: JobAnalyzeRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
    llm_provider: BaseLLMProvider = Depends(_get_provider),
) -> TargetJobDetailResponse:
    job = await analyze_and_save_target_job(
        db=db,
        llm_provider=llm_provider,
        user_id=current_user.id,
        title=payload.title,
        company_name=payload.company_name,
        industry=payload.industry,
        experience_level=payload.experience_level,
        raw_description=payload.raw_description,
    )
    loaded = await _load_user_job(db, job_id=job.id, user_id=current_user.id)
    return TargetJobDetailResponse.model_validate(loaded)


@router.get(
    "",
    response_model=list[TargetJobSummaryResponse],
    summary="List saved target jobs",
)
async def list_jobs(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[TargetJobSummaryResponse]:
    result = await db.execute(
        select(TargetJob)
        .where(TargetJob.user_id == current_user.id)
        .order_by(TargetJob.created_at.desc())
    )
    return [TargetJobSummaryResponse.model_validate(j) for j in result.scalars().all()]


@router.get(
    "/{job_id}",
    response_model=TargetJobDetailResponse,
    summary="Get saved target job requirements and skill-gap reports",
)
async def get_job(
    job_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> TargetJobDetailResponse:
    loaded = await _load_user_job(db, job_id=job_id, user_id=current_user.id)
    return TargetJobDetailResponse.model_validate(loaded)


@router.post(
    "/{job_id}/guidance",
    response_model=JobGuidanceReportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Re-run skill-gap guidance against the candidate's latest profile",
)
async def rerun_guidance(
    job_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
    llm_provider: BaseLLMProvider = Depends(_get_provider),
) -> JobGuidanceReportResponse:
    job = await _load_user_job(db, job_id=job_id, user_id=current_user.id)
    report = await generate_guidance_for_job(
        db=db,
        llm_provider=llm_provider,
        user_id=current_user.id,
        target_job=job,
    )
    return JobGuidanceReportResponse.model_validate(report)


@router.delete(
    "/{job_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a saved target job and its guidance reports",
)
async def delete_job(
    job_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    job = await _load_user_job(db, job_id=job_id, user_id=current_user.id)
    await db.delete(job)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
