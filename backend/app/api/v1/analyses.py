"""Module 3 API routes: AI Resume Analyzer (HireProof Compatibility Estimate)."""

import json
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.llm_client import BaseLLMProvider, get_llm_provider
from app.ai.prompts.resume_analysis_v1 import (
    HONEST_SCORE_DISCLAIMER,
    PROMPT_VERSION,
    RESUME_ANALYSIS_SYSTEM_PROMPT,
    ResumeAnalysisLLM,
    build_resume_analysis_user_prompt,
)
from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.document import UploadedDocument
from app.models.resume import Resume, ResumeAnalysis, ResumeVersion
from app.models.user import User
from app.schemas.resume import ResumeAnalysisResponse, ResumeAnalyzeRequest

router = APIRouter(prefix="/analyses", tags=["Resume Analyzer"])


def _get_provider() -> BaseLLMProvider:
    return get_llm_provider()


def _flatten_resume_content(content: dict) -> str:
    return json.dumps(content, indent=2, default=str)


@router.post(
    "/resume",
    response_model=ResumeAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Analyze an uploaded resume or built resume version against a target job description",
)
async def analyze_resume(
    payload: ResumeAnalyzeRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
    llm_provider: BaseLLMProvider = Depends(_get_provider),
) -> ResumeAnalysisResponse:
    if bool(payload.document_id) == bool(payload.resume_version_id):
        raise AppError(
            "Provide exactly one of document_id or resume_version_id.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="invalid_analysis_source",
        )

    resume_text = ""
    readability_warnings: list[str] = []

    if payload.document_id is not None:
        doc_res = await db.execute(
            select(UploadedDocument).where(
                UploadedDocument.id == payload.document_id,
                UploadedDocument.user_id == current_user.id,
            )
        )
        doc = doc_res.scalar_one_or_none()
        if doc is None:
            raise AppError("Document not found.", status_code=status.HTTP_404_NOT_FOUND)
        if not doc.extracted_text or not doc.extracted_text.strip():
            raise AppError(
                "This document has no readable text to analyze (it may be scanned or empty).",
                status_code=status.HTTP_400_BAD_REQUEST,
                code="unreadable_document",
            )
        resume_text = doc.extracted_text
        readability_warnings = list((doc.extraction_metadata or {}).get("warnings") or [])
    else:
        ver_res = await db.execute(
            select(ResumeVersion)
            .join(Resume, Resume.id == ResumeVersion.resume_id)
            .where(
                ResumeVersion.id == payload.resume_version_id,
                Resume.user_id == current_user.id,
            )
            .options(selectinload(ResumeVersion.resume))
        )
        version = ver_res.scalar_one_or_none()
        if version is None:
            raise AppError("Resume version not found.", status_code=status.HTTP_404_NOT_FOUND)
        resume_text = _flatten_resume_content(version.content_json)

    ai_result = await llm_provider.generate_structured(
        system_prompt=RESUME_ANALYSIS_SYSTEM_PROMPT,
        user_prompt=build_resume_analysis_user_prompt(
            job_title=payload.job_title.strip(),
            job_description=payload.job_description,
            resume_text=resume_text,
            readability_warnings=readability_warnings,
        ),
        response_schema=ResumeAnalysisLLM,
        temperature=0.1,
    )

    analysis = ResumeAnalysis(
        user_id=current_user.id,
        document_id=payload.document_id,
        resume_version_id=payload.resume_version_id,
        job_title=payload.job_title.strip(),
        compatibility_score=ai_result.compatibility_score,
        score_disclaimer=HONEST_SCORE_DISCLAIMER,
        sub_scores=ai_result.sub_scores.model_dump(),
        matching_skills=ai_result.matching_skills,
        missing_mandatory_skills=ai_result.missing_mandatory_skills,
        missing_preferred_skills=ai_result.missing_preferred_skills,
        weak_sections=ai_result.weak_sections,
        missing_information=ai_result.missing_information,
        recommendations=[r.model_dump() for r in ai_result.recommendations],
        readability_warnings=readability_warnings,
        model_version=f"{llm_provider.provider_name}:{llm_provider.model}:{PROMPT_VERSION}",
    )
    db.add(analysis)
    await db.commit()
    await db.refresh(analysis)
    return ResumeAnalysisResponse.model_validate(analysis)


@router.get("", response_model=list[ResumeAnalysisResponse], summary="List resume analyses")
async def list_analyses(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[ResumeAnalysisResponse]:
    result = await db.execute(
        select(ResumeAnalysis)
        .where(ResumeAnalysis.user_id == current_user.id)
        .order_by(ResumeAnalysis.created_at.desc())
    )
    return [ResumeAnalysisResponse.model_validate(a) for a in result.scalars().all()]


@router.delete("/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_analysis(
    analysis_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    result = await db.execute(
        select(ResumeAnalysis).where(
            ResumeAnalysis.id == analysis_id,
            ResumeAnalysis.user_id == current_user.id,
        )
    )
    analysis = result.scalar_one_or_none()
    if analysis is None:
        raise AppError("Analysis report not found.", status_code=status.HTTP_404_NOT_FOUND)
    await db.delete(analysis)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
