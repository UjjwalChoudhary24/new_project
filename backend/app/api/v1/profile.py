"""Candidate profile CRUD endpoints with strict per-user ownership isolation."""

from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.profile_items import (
    ProfileCertification,
    ProfileEducation,
    ProfileExperience,
    ProfileProject,
    ProfileSkill,
)
from app.models.user import User
from app.schemas.profile import (
    CertificationCreate,
    CertificationResponse,
    CertificationUpdate,
    EducationCreate,
    EducationResponse,
    EducationUpdate,
    ExperienceCreate,
    ExperienceResponse,
    ExperienceUpdate,
    ProfileResponse,
    ProfileUpdate,
    ProjectCreate,
    ProjectResponse,
    ProjectUpdate,
    SkillCreate,
    SkillResponse,
    SkillUpdate,
)
from app.services.profile_service import (
    get_or_create_profile,
    normalize_skill_name,
    recalculate_and_save_completion,
)

router = APIRouter(prefix="/profile", tags=["Candidate Profile"])


def _not_found(entity_name: str) -> AppError:
    return AppError(
        f"{entity_name} not found.",
        status_code=status.HTTP_404_NOT_FOUND,
        code="not_found",
    )


@router.get("", response_model=ProfileResponse, summary="Get authenticated candidate profile")
async def read_profile(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ProfileResponse:
    profile = await get_or_create_profile(db, current_user.id)
    return ProfileResponse.model_validate(profile)


@router.patch("", response_model=ProfileResponse, summary="Update candidate profile summary")
async def update_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ProfileResponse:
    profile = await get_or_create_profile(db, current_user.id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(profile, field, value)
    await db.commit()

    refreshed = await recalculate_and_save_completion(db, current_user.id)
    return ProfileResponse.model_validate(refreshed)


# --- Skills ---
@router.post(
    "/skills",
    response_model=SkillResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a skill to candidate profile",
)
async def add_skill(
    payload: SkillCreate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> SkillResponse:
    profile = await get_or_create_profile(db, current_user.id)
    norm_name = normalize_skill_name(payload.name)

    dup = await db.execute(
        select(ProfileSkill).where(
            ProfileSkill.profile_id == profile.id,
            ProfileSkill.normalized_name == norm_name,
        )
    )
    if dup.scalar_one_or_none() is not None:
        raise AppError(
            "This skill is already in your profile.",
            status_code=status.HTTP_409_CONFLICT,
            code="duplicate_skill",
        )

    skill = ProfileSkill(
        profile_id=profile.id,
        name=payload.name.strip(),
        normalized_name=norm_name,
        category=payload.category,
        proficiency=payload.proficiency,
        years_experience=payload.years_experience,
        proof_status="claimed",
    )
    db.add(skill)
    await db.commit()
    await db.refresh(skill)
    await recalculate_and_save_completion(db, current_user.id)
    return SkillResponse.model_validate(skill)


@router.patch("/skills/{skill_id}", response_model=SkillResponse)
async def update_skill(
    skill_id: UUID,
    payload: SkillUpdate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> SkillResponse:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileSkill).where(
            ProfileSkill.id == skill_id,
            ProfileSkill.profile_id == profile.id,
        )
    )
    skill = result.scalar_one_or_none()
    if skill is None:
        raise _not_found("Skill")

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"] is not None:
        skill.name = updates["name"].strip()
        skill.normalized_name = normalize_skill_name(skill.name)
        del updates["name"]
    for field, value in updates.items():
        setattr(skill, field, value)

    await db.commit()
    await db.refresh(skill)
    return SkillResponse.model_validate(skill)


@router.delete("/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_skill(
    skill_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileSkill).where(
            ProfileSkill.id == skill_id,
            ProfileSkill.profile_id == profile.id,
        )
    )
    skill = result.scalar_one_or_none()
    if skill is None:
        raise _not_found("Skill")

    await db.delete(skill)
    await db.commit()
    await recalculate_and_save_completion(db, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Education ---
@router.post(
    "/educations",
    response_model=EducationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_education(
    payload: EducationCreate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> EducationResponse:
    profile = await get_or_create_profile(db, current_user.id)
    item = ProfileEducation(profile_id=profile.id, **payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await recalculate_and_save_completion(db, current_user.id)
    return EducationResponse.model_validate(item)


@router.patch("/educations/{edu_id}", response_model=EducationResponse)
async def update_education(
    edu_id: UUID,
    payload: EducationUpdate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> EducationResponse:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileEducation).where(
            ProfileEducation.id == edu_id,
            ProfileEducation.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Education")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    await db.commit()
    await db.refresh(item)
    return EducationResponse.model_validate(item)


@router.delete("/educations/{edu_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_education(
    edu_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileEducation).where(
            ProfileEducation.id == edu_id,
            ProfileEducation.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Education")
    await db.delete(item)
    await db.commit()
    await recalculate_and_save_completion(db, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Experience ---
@router.post(
    "/experiences",
    response_model=ExperienceResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_experience(
    payload: ExperienceCreate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ExperienceResponse:
    profile = await get_or_create_profile(db, current_user.id)
    item = ProfileExperience(profile_id=profile.id, **payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await recalculate_and_save_completion(db, current_user.id)
    return ExperienceResponse.model_validate(item)


@router.patch("/experiences/{exp_id}", response_model=ExperienceResponse)
async def update_experience(
    exp_id: UUID,
    payload: ExperienceUpdate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ExperienceResponse:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileExperience).where(
            ProfileExperience.id == exp_id,
            ProfileExperience.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Experience")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    await db.commit()
    await db.refresh(item)
    return ExperienceResponse.model_validate(item)


@router.delete("/experiences/{exp_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_experience(
    exp_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileExperience).where(
            ProfileExperience.id == exp_id,
            ProfileExperience.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Experience")
    await db.delete(item)
    await db.commit()
    await recalculate_and_save_completion(db, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Projects ---
@router.post(
    "/projects",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_project(
    payload: ProjectCreate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    profile = await get_or_create_profile(db, current_user.id)
    item = ProfileProject(profile_id=profile.id, **payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await recalculate_and_save_completion(db, current_user.id)
    return ProjectResponse.model_validate(item)


@router.patch("/projects/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: UUID,
    payload: ProjectUpdate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileProject).where(
            ProfileProject.id == project_id,
            ProfileProject.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Project")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    await db.commit()
    await db.refresh(item)
    return ProjectResponse.model_validate(item)


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileProject).where(
            ProfileProject.id == project_id,
            ProfileProject.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Project")
    await db.delete(item)
    await db.commit()
    await recalculate_and_save_completion(db, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Certifications ---
@router.post(
    "/certifications",
    response_model=CertificationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_certification(
    payload: CertificationCreate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> CertificationResponse:
    profile = await get_or_create_profile(db, current_user.id)
    status_val = "url_provided" if payload.credential_url else "self_reported"
    item = ProfileCertification(
        profile_id=profile.id,
        verification_status=status_val,
        **payload.model_dump(),
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await recalculate_and_save_completion(db, current_user.id)
    return CertificationResponse.model_validate(item)


@router.patch("/certifications/{cert_id}", response_model=CertificationResponse)
async def update_certification(
    cert_id: UUID,
    payload: CertificationUpdate,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> CertificationResponse:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileCertification).where(
            ProfileCertification.id == cert_id,
            ProfileCertification.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Certification")
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(item, field, value)
    if "credential_url" in updates and item.verification_status != "verified":
        item.verification_status = "url_provided" if item.credential_url else "self_reported"
    await db.commit()
    await db.refresh(item)
    return CertificationResponse.model_validate(item)


@router.delete("/certifications/{cert_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_certification(
    cert_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    profile = await get_or_create_profile(db, current_user.id)
    result = await db.execute(
        select(ProfileCertification).where(
            ProfileCertification.id == cert_id,
            ProfileCertification.profile_id == profile.id,
        )
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise _not_found("Certification")
    await db.delete(item)
    await db.commit()
    await recalculate_and_save_completion(db, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
