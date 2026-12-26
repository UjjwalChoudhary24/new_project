"""Business logic for Module 1: AI Job Requirement Guidance."""

import json
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.llm_client import BaseLLMProvider
from app.ai.nlp_utils import compute_profile_snapshot_hash, match_skills_against_profile
from app.ai.output_schemas import JobGapAnalysisLLM, ParsedJobRequirements
from app.ai.prompts.job_analysis_v1 import (
    GAP_GUIDANCE_SYSTEM_PROMPT,
    JOB_EXTRACTION_SYSTEM_PROMPT,
    PROMPT_VERSION,
    build_gap_guidance_user_prompt,
    build_job_extraction_user_prompt,
)
from app.models.job import JobGuidanceReport, TargetJob
from app.models.user import CandidateProfile
from app.services.profile_service import get_or_create_profile


def _serialize_profile_facts(profile: CandidateProfile) -> dict[str, Any]:
    return {
        "headline": profile.headline,
        "summary": profile.summary,
        "experience_level": profile.experience_level,
        "target_roles": profile.target_roles,
        "skills": [
            {
                "name": s.name,
                "category": s.category,
                "proficiency": s.proficiency,
                "proof_status": s.proof_status,
            }
            for s in profile.skills
        ],
        "educations": [
            {
                "degree": e.degree,
                "field_of_study": e.field_of_study,
                "institution": e.institution,
            }
            for e in profile.educations
        ],
        "experiences": [
            {
                "type": exp.experience_type,
                "role_title": exp.role_title,
                "company": exp.company,
                "technologies": exp.technologies,
            }
            for exp in profile.experiences
        ],
        "projects": [
            {
                "title": p.title,
                "tech_stack": p.tech_stack,
                "description": p.description,
            }
            for p in profile.projects
        ],
        "certifications": [
            {
                "name": c.name,
                "issuer": c.issuer,
                "verification_status": c.verification_status,
            }
            for c in profile.certifications
        ],
    }


async def generate_guidance_for_job(
    *,
    db: AsyncSession,
    llm_provider: BaseLLMProvider,
    user_id: UUID,
    target_job: TargetJob,
) -> JobGuidanceReport:
    """Compare a parsed TargetJob against the user's actual profile & persist report."""
    profile = await get_or_create_profile(db, user_id)
    profile_facts = _serialize_profile_facts(profile)
    snapshot_hash = compute_profile_snapshot_hash(profile_facts)

    parsed = ParsedJobRequirements.model_validate(target_job.parsed_requirements)
    mandatory_names = [item.name for item in parsed.mandatory_skills]
    preferred_names = [item.name for item in parsed.preferred_skills]
    profile_skill_names = [s.name for s in profile.skills]

    deterministic_match = match_skills_against_profile(
        profile_skill_names=profile_skill_names,
        mandatory_required=mandatory_names,
        preferred_required=preferred_names,
    )

    gap_llm = await llm_provider.generate_structured(
        system_prompt=GAP_GUIDANCE_SYSTEM_PROMPT,
        user_prompt=build_gap_guidance_user_prompt(
            parsed_requirements_json=json.dumps(parsed.model_dump(), indent=2),
            matched_summary_json=json.dumps(deterministic_match, indent=2),
            candidate_profile_json=json.dumps(profile_facts, indent=2),
        ),
        response_schema=JobGapAnalysisLLM,
        temperature=0.1,
    )

    report = JobGuidanceReport(
        user_id=user_id,
        target_job_id=target_job.id,
        profile_snapshot_hash=snapshot_hash,
        readiness_summary=gap_llm.readiness_summary,
        possessed_skills=deterministic_match["possessed_skills"],
        missing_mandatory_skills=deterministic_match["missing_mandatory_skills"],
        missing_preferred_skills=deterministic_match["missing_preferred_skills"],
        skills_to_improve=gap_llm.skills_to_improve,
        recommended_projects=[p.model_dump() for p in gap_llm.recommended_projects],
        recommended_certifications=[c.model_dump() for c in gap_llm.recommended_certifications],
        experience_gaps=gap_llm.experience_gaps,
        action_items=[a.model_dump() for a in gap_llm.action_items],
        model_version=f"{llm_provider.provider_name}:{llm_provider.model}:{PROMPT_VERSION}",
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return report


async def analyze_and_save_target_job(
    *,
    db: AsyncSession,
    llm_provider: BaseLLMProvider,
    user_id: UUID,
    title: str,
    company_name: str | None,
    industry: str | None,
    experience_level: str | None,
    raw_description: str | None,
) -> TargetJob:
    """Parse a job role/JD via the configured LLM, save it, and create initial gap report."""
    # Ensure AI provider is configured before inserting partial database rows.
    parsed = await llm_provider.generate_structured(
        system_prompt=JOB_EXTRACTION_SYSTEM_PROMPT,
        user_prompt=build_job_extraction_user_prompt(
            title=title.strip(),
            company_name=company_name.strip() if company_name else None,
            industry=industry.strip() if industry else None,
            experience_level=experience_level.strip() if experience_level else None,
            raw_description=raw_description,
        ),
        response_schema=ParsedJobRequirements,
        temperature=0.1,
    )

    source_type = "pasted_jd" if raw_description and raw_description.strip() else "role_only"
    target_job = TargetJob(
        user_id=user_id,
        title=title.strip(),
        company_name=company_name.strip() if company_name else None,
        industry=industry.strip() if industry else None,
        experience_level=experience_level.strip() if experience_level else None,
        source_type=source_type,
        raw_description=raw_description.strip() if raw_description else None,
        parsed_requirements=parsed.model_dump(),
        is_saved=True,
    )
    db.add(target_job)
    await db.commit()
    await db.refresh(target_job)

    await generate_guidance_for_job(
        db=db,
        llm_provider=llm_provider,
        user_id=user_id,
        target_job=target_job,
    )
    return target_job
