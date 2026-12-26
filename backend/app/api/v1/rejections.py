"""Phase 2 API routes: Quote-verified Rejection Email Analysis."""

from datetime import datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.guardrails import verify_rejection_quotes
from app.ai.llm_client import BaseLLMProvider, get_llm_provider
from app.ai.prompts.rejection_email_v1 import (
    PROMPT_VERSION,
    REJECTION_SYSTEM_PROMPT,
    RejectionEmailLLM,
    build_rejection_user_prompt,
)
from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.phase2 import RejectionAnalysis
from app.models.user import User

router = APIRouter(prefix="/rejections", tags=["Rejection Intelligence"])


def _get_provider() -> BaseLLMProvider:
    return get_llm_provider()


class RejectionAnalyzeRequest(BaseModel):
    company_name: str | None = Field(default=None, max_length=200)
    job_role: str | None = Field(default=None, max_length=200)
    raw_email_text: str = Field(min_length=15, max_length=20000)
    resume_context: str | None = Field(default=None, max_length=10000)


class RejectionAnalysisResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    company_name: str | None
    job_role: str | None
    determination_status: str
    confirmed_reasons: list[dict[str, Any]]
    possible_reasons: list[dict[str, Any]]
    recommendations: list[str]
    confidence_note: str
    model_version: str
    created_at: datetime


@router.post(
    "/analyze-email",
    response_model=RejectionAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Analyze a rejection email with verbatim quote verification",
)
async def analyze_rejection_email(
    payload: RejectionAnalyzeRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
    llm_provider: BaseLLMProvider = Depends(_get_provider),
) -> RejectionAnalysisResponse:
    ai_out = await llm_provider.generate_structured(
        system_prompt=REJECTION_SYSTEM_PROMPT,
        user_prompt=build_rejection_user_prompt(
            company_name=payload.company_name,
            job_role=payload.job_role,
            raw_email_text=payload.raw_email_text,
            resume_context=payload.resume_context,
        ),
        response_schema=RejectionEmailLLM,
        temperature=0.0,
    )

    det_status, confirmed, possible, note = verify_rejection_quotes(
        raw_email_text=payload.raw_email_text,
        candidate_confirmed=[c.model_dump() for c in ai_out.confirmed_reasons],
        existing_possible=[p.model_dump() for p in ai_out.possible_reasons],
    )

    record = RejectionAnalysis(
        user_id=current_user.id,
        company_name=payload.company_name.strip() if payload.company_name else None,
        job_role=payload.job_role.strip() if payload.job_role else None,
        raw_email_text=payload.raw_email_text.strip(),
        determination_status=det_status,
        confirmed_reasons=confirmed,
        possible_reasons=possible,
        recommendations=ai_out.recommendations,
        confidence_note=note,
        model_version=f"{llm_provider.provider_name}:{llm_provider.model}:{PROMPT_VERSION}",
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)
    return RejectionAnalysisResponse.model_validate(record)


@router.get("", response_model=list[RejectionAnalysisResponse])
async def list_rejection_analyses(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[RejectionAnalysisResponse]:
    result = await db.execute(
        select(RejectionAnalysis)
        .where(RejectionAnalysis.user_id == current_user.id)
        .order_by(RejectionAnalysis.created_at.desc())
    )
    return [RejectionAnalysisResponse.model_validate(r) for r in result.scalars().all()]


@router.delete("/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rejection_analysis(
    analysis_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    result = await db.execute(
        select(RejectionAnalysis).where(
            RejectionAnalysis.id == analysis_id,
            RejectionAnalysis.user_id == current_user.id,
        )
    )
    row = result.scalar_one_or_none()
    if row is None:
        raise AppError("Rejection analysis not found.", status_code=status.HTTP_404_NOT_FOUND)
    await db.delete(row)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
