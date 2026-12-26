"""Module 2 (Mode A) API routes: Smart Resume Builder, HTML preview, and PDF export."""

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.guardrails import validate_bullet_rewrite
from app.ai.llm_client import BaseLLMProvider, get_llm_provider
from app.ai.prompts.resume_customize_v1 import (
    CUSTOMIZE_SYSTEM_PROMPT,
    ResumeCustomizationLLM,
    build_customize_user_prompt,
)
from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.resume import Resume, ResumeVersion
from app.models.user import User
from app.schemas.resume import (
    ResumeCreateRequest,
    ResumeDetailResponse,
    ResumeSummaryResponse,
    ResumeVersionResponse,
    ResumeVersionUpdateRequest,
)
from app.services.pdf_generator import render_resume_html, render_resume_pdf
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/resumes", tags=["Resume Builder"])


def _build_content_from_profile(user: User, profile: Any) -> dict[str, Any]:
    """Snapshot real candidate profile facts into a resume content_json (zero fabrication)."""
    return {
        "full_name": user.full_name,
        "email": user.email,
        "phone": profile.phone or "",
        "location": profile.location or "",
        "headline": profile.headline or "",
        "summary": profile.summary or "",
        "linkedin_url": profile.linkedin_url or "",
        "github_url": profile.github_url or "",
        "portfolio_url": profile.portfolio_url or "",
        "skills": [s.name for s in profile.skills],
        "educations": [
            {
                "institution": e.institution,
                "degree": e.degree,
                "field_of_study": e.field_of_study or "",
                "start_date": str(e.start_date) if e.start_date else "",
                "end_date": str(e.end_date) if e.end_date else "",
                "grade_text": e.grade_text or "",
            }
            for e in profile.educations
        ],
        "experiences": [
            {
                "experience_type": exp.experience_type,
                "company": exp.company,
                "role_title": exp.role_title,
                "location": exp.location or "",
                "start_date": str(exp.start_date) if exp.start_date else "",
                "end_date": str(exp.end_date) if exp.end_date else "",
                "bullets": exp.bullets or [],
                "technologies": exp.technologies or [],
            }
            for exp in profile.experiences
        ],
        "projects": [
            {
                "title": p.title,
                "role": p.role or "",
                "description": p.description or "",
                "bullets": p.bullets or [],
                "tech_stack": p.tech_stack or [],
                "repo_url": p.repo_url or "",
            }
            for p in profile.projects
        ],
        "certifications": [
            {
                "name": c.name,
                "issuer": c.issuer or "",
                "issued_date": str(c.issued_date) if c.issued_date else "",
            }
            for c in profile.certifications
        ],
        "achievements": [],
    }


async def _load_user_resume(db: AsyncSession, *, resume_id: UUID, user_id: UUID) -> Resume:
    stmt = (
        select(Resume)
        .where(Resume.id == resume_id, Resume.user_id == user_id)
        .execution_options(populate_existing=True)
        .options(selectinload(Resume.versions))
    )
    result = await db.execute(stmt)
    resume = result.scalar_one_or_none()
    if resume is None:
        raise AppError(
            "Resume not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            code="resume_not_found",
        )
    return resume


@router.post(
    "",
    response_model=ResumeDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new resume from candidate profile or custom draft",
)
async def create_resume(
    payload: ResumeCreateRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ResumeDetailResponse:
    if payload.content_json is not None:
        content = payload.content_json
    elif payload.populate_from_profile:
        profile = await get_or_create_profile(db, current_user.id)
        content = _build_content_from_profile(current_user, profile)
    else:
        content = {"full_name": current_user.full_name, "email": current_user.email}

    resume = Resume(
        user_id=current_user.id,
        title=payload.title.strip(),
        target_role=payload.target_role.strip() if payload.target_role else None,
        template_key=payload.template_key,
        creation_mode=payload.creation_mode,
    )
    db.add(resume)
    await db.flush()

    db.add(
        ResumeVersion(
            resume_id=resume.id,
            version_number=1,
            label="v1 — Initial Draft",
            content_json=content,
        )
    )
    await db.commit()

    loaded = await _load_user_resume(db, resume_id=resume.id, user_id=current_user.id)
    return ResumeDetailResponse.model_validate(loaded)


@router.get("", response_model=list[ResumeSummaryResponse], summary="List user resumes")
async def list_resumes(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[ResumeSummaryResponse]:
    result = await db.execute(
        select(Resume).where(Resume.user_id == current_user.id).order_by(Resume.updated_at.desc())
    )
    return [ResumeSummaryResponse.model_validate(r) for r in result.scalars().all()]


@router.get("/{resume_id}", response_model=ResumeDetailResponse, summary="Get resume & versions")
async def get_resume(
    resume_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ResumeDetailResponse:
    loaded = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    return ResumeDetailResponse.model_validate(loaded)


@router.put(
    "/{resume_id}/versions/{version_id}",
    response_model=ResumeVersionResponse,
    summary="Update a resume version's structured content",
)
async def update_resume_version(
    resume_id: UUID,
    version_id: UUID,
    payload: ResumeVersionUpdateRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ResumeVersionResponse:
    resume = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    version = next((v for v in resume.versions if v.id == version_id), None)
    if version is None:
        raise AppError("Resume version not found.", status_code=status.HTTP_404_NOT_FOUND)
    version.content_json = payload.content_json
    if payload.label:
        version.label = payload.label.strip()
    await db.commit()
    await db.refresh(version)
    return ResumeVersionResponse.model_validate(version)


@router.get(
    "/{resume_id}/versions/{version_id}/html",
    response_class=HTMLResponse,
    summary="Preview rendered ATS-friendly HTML for a resume version",
)
async def preview_resume_html(
    resume_id: UUID,
    version_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> HTMLResponse:
    resume = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    version = next((v for v in resume.versions if v.id == version_id), None)
    if version is None:
        raise AppError("Resume version not found.", status_code=status.HTTP_404_NOT_FOUND)
    html = render_resume_html(template_key=resume.template_key, content=version.content_json)
    return HTMLResponse(content=html)


@router.get(
    "/{resume_id}/versions/{version_id}/pdf",
    summary="Export ATS-friendly text-selectable PDF for a resume version",
)
async def download_resume_pdf(
    resume_id: UUID,
    version_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    resume = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    version = next((v for v in resume.versions if v.id == version_id), None)
    if version is None:
        raise AppError("Resume version not found.", status_code=status.HTTP_404_NOT_FOUND)

    pdf_bytes, engine_used = await render_resume_pdf(
        template_key=resume.template_key,
        content=version.content_json,
    )
    safe_filename = f"{resume.title.replace(' ', '_')}_v{version.version_number}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}"',
            "X-Content-Type-Options": "nosniff",
            "X-HireProof-PDF-Engine": engine_used,
        },
    )


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete resume")
async def delete_resume(
    resume_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    resume = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    await db.delete(resume)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _get_customize_provider() -> BaseLLMProvider:
    return get_llm_provider()


@router.post(
    "/{resume_id}/customize",
    response_model=ResumeVersionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Mode B: Tailor existing resume bullets to a target JD without fabricating facts",
)
async def customize_resume(
    resume_id: UUID,
    payload: dict[str, str],
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
    llm_provider: BaseLLMProvider = Depends(_get_customize_provider),
) -> ResumeVersionResponse:
    target_role = (payload.get("target_role") or "").strip()
    job_description = (payload.get("job_description") or "").strip()
    if len(target_role) < 2 or len(job_description) < 20:
        raise AppError(
            "Provide target_role and job_description (at least 20 characters).",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    resume = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    base_version = resume.versions[0]
    content = dict(base_version.content_json)

    # Collect existing source-traceable bullets only.
    source_bullets: dict[str, str] = {}
    for section_key in ("experiences", "projects"):
        for idx, item in enumerate(content.get(section_key) or []):
            for b_idx, bullet in enumerate(item.get("bullets") or []):
                b_id = (
                    str(bullet.get("id"))
                    if isinstance(bullet, dict) and bullet.get("id")
                    else f"{section_key}_{idx}_b{b_idx}"
                )
                b_text = str(bullet.get("text")) if isinstance(bullet, dict) else str(bullet)
                if b_text.strip():
                    source_bullets[b_id] = b_text.strip()

    ai_out = await llm_provider.generate_structured(
        system_prompt=CUSTOMIZE_SYSTEM_PROMPT,
        user_prompt=build_customize_user_prompt(
            target_role=target_role,
            job_description=job_description,
            bullets=[{"id": k, "text": v} for k, v in source_bullets.items()],
        ),
        response_schema=ResumeCustomizationLLM,
        temperature=0.2,
    )

    diffs = []
    for rw in ai_out.rewrites:
        # Strict guardrail: discard any rewrite referencing a non-existent source_bullet_id.
        if rw.source_bullet_id not in source_bullets:
            continue
        diffs.append(
            validate_bullet_rewrite(
                source_bullet_id=rw.source_bullet_id,
                original_text=source_bullets[rw.source_bullet_id],
                suggested_text=rw.suggested_text,
                reason=rw.reason,
            )
        )

    next_num = max(v.version_number for v in resume.versions) + 1
    new_version = ResumeVersion(
        resume_id=resume.id,
        version_number=next_num,
        label=f"v{next_num} — Tailored for {target_role[:80]}",
        content_json=content,
        customization_diff=diffs,
    )
    db.add(new_version)
    await db.commit()
    await db.refresh(new_version)
    return ResumeVersionResponse.model_validate(new_version)


@router.post(
    "/{resume_id}/versions/{version_id}/apply-diff",
    response_model=ResumeVersionResponse,
    summary="Accept or reject individual Mode B bullet rewrite suggestions",
)
async def apply_customization_diff(
    resume_id: UUID,
    version_id: UUID,
    payload: dict[str, dict[str, str]],
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ResumeVersionResponse:
    decisions = payload.get("decisions") or {}
    resume = await _load_user_resume(db, resume_id=resume_id, user_id=current_user.id)
    version = next((v for v in resume.versions if v.id == version_id), None)
    if version is None:
        raise AppError("Resume version not found.", status_code=status.HTTP_404_NOT_FOUND)

    content = dict(version.content_json)
    diffs = [dict(d) for d in (version.customization_diff or [])]
    accepted_map: dict[str, str] = {}

    for diff in diffs:
        bid = str(diff.get("source_bullet_id", ""))
        decision = decisions.get(bid)
        if decision == "accept":
            diff["status"] = "accepted"
            accepted_map[bid] = str(diff["suggested_text"])
        elif decision == "reject":
            diff["status"] = "rejected"

    if accepted_map:
        for section_key in ("experiences", "projects"):
            items = list(content.get(section_key) or [])
            for idx, item in enumerate(items):
                updated_bullets = []
                for b_idx, bullet in enumerate(item.get("bullets") or []):
                    b_id = (
                        str(bullet.get("id"))
                        if isinstance(bullet, dict) and bullet.get("id")
                        else f"{section_key}_{idx}_b{b_idx}"
                    )
                    if b_id in accepted_map:
                        if isinstance(bullet, dict):
                            updated_bullets.append({**bullet, "text": accepted_map[b_id]})
                        else:
                            updated_bullets.append({"id": b_id, "text": accepted_map[b_id]})
                    else:
                        updated_bullets.append(bullet)
                item = {**item, "bullets": updated_bullets}
                items[idx] = item
            content[section_key] = items

    version.content_json = content
    version.customization_diff = diffs
    await db.commit()
    await db.refresh(version)
    return ResumeVersionResponse.model_validate(version)
