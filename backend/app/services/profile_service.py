"""Candidate profile business logic and transparent completion scoring."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import CandidateProfile


def normalize_skill_name(name: str) -> str:
    """Normalize skill names for deduplication and matching."""
    return " ".join(name.strip().lower().split())


def compute_completion_score(profile: CandidateProfile) -> int:
    """Transparent weighted completion score (0–100) for a candidate profile."""
    score = 0
    if profile.headline and profile.headline.strip():
        score += 10
    if profile.summary and profile.summary.strip():
        score += 10
    if profile.experience_level:
        score += 5
    if profile.target_roles:
        score += 10
    if any([profile.linkedin_url, profile.github_url, profile.portfolio_url]):
        score += 5
    if profile.skills:
        score += 15
    if profile.educations:
        score += 15
    if profile.experiences:
        score += 15
    if profile.projects:
        score += 10
    if profile.certifications:
        score += 5
    return min(score, 100)


async def get_or_create_profile(db: AsyncSession, user_id: UUID) -> CandidateProfile:
    """Load the user's full CandidateProfile with child collections, creating it if missing."""
    stmt = (
        select(CandidateProfile)
        .where(CandidateProfile.user_id == user_id)
        .execution_options(populate_existing=True)
        .options(
            selectinload(CandidateProfile.skills),
            selectinload(CandidateProfile.educations),
            selectinload(CandidateProfile.experiences),
            selectinload(CandidateProfile.projects),
            selectinload(CandidateProfile.certifications),
        )
    )
    result = await db.execute(stmt)
    profile = result.scalar_one_or_none()
    if profile is None:
        profile = CandidateProfile(user_id=user_id, completion_score=0, target_roles=[])
        db.add(profile)
        await db.commit()
        result = await db.execute(stmt)
        profile = result.scalar_one()
    return profile


async def recalculate_and_save_completion(
    db: AsyncSession,
    user_id: UUID,
) -> CandidateProfile:
    """Reload profile relations, recompute completion_score, and persist."""
    profile = await get_or_create_profile(db, user_id)
    new_score = compute_completion_score(profile)
    if profile.completion_score != new_score:
        profile.completion_score = new_score
        await db.commit()
        await db.refresh(profile)
        profile = await get_or_create_profile(db, user_id)
    return profile
