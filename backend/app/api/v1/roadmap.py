"""Phase 3 API routes: Personalized AI Career Improvement Roadmap."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.llm_client import BaseLLMProvider, get_llm_provider
from app.ai.prompts.roadmap_v1 import (
    PROMPT_VERSION,
    ROADMAP_SYSTEM_PROMPT,
    CareerRoadmapLLM,
    build_roadmap_user_prompt,
)
from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.phase3 import CareerRoadmap, RoadmapItem
from app.models.user import User
from app.services.notify_dispatcher import enqueue_roadmap_updated
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/roadmaps", tags=["Career Roadmap"])

VALID_CATEGORIES = {"skill", "project", "certification", "interview_prep", "resume_task"}
VALID_PRIORITIES = {"high", "medium", "low"}


def _get_provider() -> BaseLLMProvider:
    return get_llm_provider()


class GenerateRoadmapRequest(BaseModel):
    target_role: str = Field(min_length=2, max_length=200)
    missing_skills: list[str] = Field(default_factory=list)
    duration_weeks: int = Field(default=4, ge=1, le=12)


class ToggleItemRequest(BaseModel):
    is_completed: bool


def _serialize_roadmap(rm: CareerRoadmap) -> dict[str, Any]:
    return {
        "id": str(rm.id),
        "title": rm.title,
        "target_role": rm.target_role,
        "duration_weeks": rm.duration_weeks,
        "progress_percent": rm.progress_percent,
        "model_version": rm.model_version,
        "items": [
            {
                "id": str(i.id),
                "week_number": i.week_number,
                "category": i.category,
                "priority": i.priority,
                "title": i.title,
                "description": i.description,
                "is_completed": i.is_completed,
            }
            for i in rm.items
        ],
    }


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_roadmap(
    payload: GenerateRoadmapRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
    llm_provider: BaseLLMProvider = Depends(_get_provider),
) -> dict[str, Any]:
    profile = await get_or_create_profile(db, current_user.id)
    current_skills = [s.name for s in profile.skills]

    ai_out = await llm_provider.generate_structured(
        system_prompt=ROADMAP_SYSTEM_PROMPT,
        user_prompt=build_roadmap_user_prompt(
            target_role=payload.target_role.strip(),
            current_skills=current_skills,
            missing_skills=payload.missing_skills,
            duration_weeks=payload.duration_weeks,
        ),
        response_schema=CareerRoadmapLLM,
        temperature=0.2,
    )

    roadmap = CareerRoadmap(
        user_id=current_user.id,
        title=ai_out.title[:200],
        target_role=payload.target_role.strip(),
        duration_weeks=payload.duration_weeks,
        progress_percent=0,
        model_version=f"{llm_provider.provider_name}:{llm_provider.model}:{PROMPT_VERSION}",
    )
    db.add(roadmap)
    await db.flush()

    for idx, item in enumerate(ai_out.items):
        cat = item.category if item.category in VALID_CATEGORIES else "skill"
        prio = item.priority if item.priority in VALID_PRIORITIES else "medium"
        db.add(
            RoadmapItem(
                roadmap_id=roadmap.id,
                week_number=min(max(item.week_number, 1), payload.duration_weeks),
                category=cat,
                priority=prio,
                title=item.title[:200],
                description=item.description,
                is_completed=False,
                sort_order=idx,
            )
        )
    await db.commit()
    enqueue_roadmap_updated(
        background_tasks,
        user_id=current_user.id,
        roadmap_id=roadmap.id,
        update_tag="created",
        target_role=roadmap.target_role,
        summary=(
            f"Your {roadmap.duration_weeks}-week Career Roadmap '{roadmap.title}' "
            f"for {roadmap.target_role} is ready."
        ),
    )

    res = await db.execute(
        select(CareerRoadmap)
        .where(CareerRoadmap.id == roadmap.id)
        .options(selectinload(CareerRoadmap.items))
    )
    return _serialize_roadmap(res.scalar_one())


@router.get("")
async def list_roadmaps(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    res = await db.execute(
        select(CareerRoadmap)
        .where(CareerRoadmap.user_id == current_user.id)
        .options(selectinload(CareerRoadmap.items))
        .order_by(CareerRoadmap.created_at.desc())
    )
    return [_serialize_roadmap(rm) for rm in res.scalars().all()]


@router.patch("/{roadmap_id}/items/{item_id}")
async def toggle_roadmap_item(
    roadmap_id: UUID,
    item_id: UUID,
    payload: ToggleItemRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    res = await db.execute(
        select(CareerRoadmap)
        .where(CareerRoadmap.id == roadmap_id, CareerRoadmap.user_id == current_user.id)
        .options(selectinload(CareerRoadmap.items))
    )
    rm = res.scalar_one_or_none()
    if rm is None:
        raise AppError("Roadmap not found.", status_code=status.HTTP_404_NOT_FOUND)
    target = next((i for i in rm.items if i.id == item_id), None)
    if target is None:
        raise AppError("Roadmap item not found.", status_code=status.HTTP_404_NOT_FOUND)

    target.is_completed = payload.is_completed
    target.completed_at = datetime.now(UTC) if payload.is_completed else None
    total = len(rm.items)
    done = sum(1 for i in rm.items if i.is_completed)
    prev_pct = rm.progress_percent
    rm.progress_percent = round((done / total) * 100) if total else 0
    await db.commit()
    # Notify only on significant milestone jumps (50% / 100%) to avoid noisy spam.
    if (prev_pct < 50 <= rm.progress_percent) or (prev_pct < 100 == rm.progress_percent):
        milestone = "100%" if rm.progress_percent == 100 else "50%"
        enqueue_roadmap_updated(
            background_tasks,
            user_id=current_user.id,
            roadmap_id=rm.id,
            update_tag=f"milestone_{milestone}",
            target_role=rm.target_role,
            summary=(
                f"Great progress! You reached {milestone} completion on your "
                f"'{rm.title}' roadmap for {rm.target_role}."
            ),
        )
    return _serialize_roadmap(rm)


@router.delete("/{roadmap_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_roadmap(
    roadmap_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    res = await db.execute(
        select(CareerRoadmap).where(
            CareerRoadmap.id == roadmap_id,
            CareerRoadmap.user_id == current_user.id,
        )
    )
    rm = res.scalar_one_or_none()
    if rm is None:
        raise AppError("Roadmap not found.", status_code=status.HTTP_404_NOT_FOUND)
    await db.delete(rm)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
