"""Phase 3 API routes: Application Tracking System & Cross-Application Rejection Patterns."""

from collections import Counter
from datetime import UTC, date, datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_candidate
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.phase2 import RejectionAnalysis
from app.models.phase3 import ApplicationEvent, JobApplication
from app.models.user import User
from app.services.notify_dispatcher import (
    enqueue_application_status_changed,
    enqueue_application_submitted,
)

router = APIRouter(prefix="/applications", tags=["Application Tracker"])

AppStatus = Literal[
    "saved",
    "applied",
    "screening",
    "interview",
    "offer",
    "rejected",
    "withdrawn",
    "ghosted",
]


class ApplicationCreateRequest(BaseModel):
    company_name: str = Field(min_length=1, max_length=200)
    job_role: str = Field(min_length=1, max_length=200)
    applied_date: date
    status: AppStatus = "applied"
    job_url: str | None = None
    salary_range: str | None = None
    outcome_notes: str | None = None
    resume_version_id: UUID | None = None


class ApplicationUpdateRequest(BaseModel):
    status: AppStatus | None = None
    outcome_notes: str | None = None
    salary_range: str | None = None


class ApplicationEventRequest(BaseModel):
    event_type: str = Field(min_length=2, max_length=40)
    title: str = Field(min_length=2, max_length=200)
    notes: str | None = None
    event_date: datetime | None = None


def _serialize_app(app: JobApplication) -> dict[str, Any]:
    return {
        "id": str(app.id),
        "company_name": app.company_name,
        "job_role": app.job_role,
        "applied_date": str(app.applied_date),
        "status": app.status,
        "job_url": app.job_url,
        "salary_range": app.salary_range,
        "outcome_notes": app.outcome_notes,
        "resume_version_id": str(app.resume_version_id) if app.resume_version_id else None,
        "events": [
            {
                "id": str(e.id),
                "event_type": e.event_type,
                "title": e.title,
                "notes": e.notes,
                "event_date": e.event_date.isoformat(),
            }
            for e in app.events
        ],
    }


@router.get("", summary="List job applications")
async def list_applications(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    res = await db.execute(
        select(JobApplication)
        .where(JobApplication.user_id == current_user.id)
        .options(selectinload(JobApplication.events))
        .order_by(JobApplication.applied_date.desc())
    )
    return [_serialize_app(a) for a in res.scalars().all()]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_application(
    payload: ApplicationCreateRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    app_row = JobApplication(user_id=current_user.id, **payload.model_dump())
    db.add(app_row)
    await db.flush()
    db.add(
        ApplicationEvent(
            application_id=app_row.id,
            event_type="applied",
            event_date=datetime.now(UTC),
            title=f"Application logged ({payload.status})",
        )
    )
    await db.commit()
    enqueue_application_submitted(
        background_tasks,
        user_id=current_user.id,
        application_id=app_row.id,
        company_name=app_row.company_name,
        job_role=app_row.job_role,
    )
    res = await db.execute(
        select(JobApplication)
        .where(JobApplication.id == app_row.id)
        .options(selectinload(JobApplication.events))
    )
    return _serialize_app(res.scalar_one())


@router.patch("/{app_id}")
async def update_application(
    app_id: UUID,
    payload: ApplicationUpdateRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    res = await db.execute(
        select(JobApplication)
        .where(JobApplication.id == app_id, JobApplication.user_id == current_user.id)
        .options(selectinload(JobApplication.events))
    )
    app_row = res.scalar_one_or_none()
    if app_row is None:
        raise AppError("Application not found.", status_code=status.HTTP_404_NOT_FOUND)
    updates = payload.model_dump(exclude_unset=True)
    old_status = app_row.status
    status_ev: ApplicationEvent | None = None
    if "status" in updates and updates["status"] and updates["status"] != app_row.status:
        status_ev = ApplicationEvent(
            application_id=app_row.id,
            event_type="status_change",
            event_date=datetime.now(UTC),
            title=f"Status updated: {app_row.status} -> {updates['status']}",
        )
        db.add(status_ev)
    for k, v in updates.items():
        setattr(app_row, k, v)
    await db.commit()
    if status_ev is not None:
        enqueue_application_status_changed(
            background_tasks,
            user_id=current_user.id,
            application_id=app_row.id,
            event_tag=str(status_ev.id),
            company_name=app_row.company_name,
            job_role=app_row.job_role,
            old_status=old_status,
            new_status=app_row.status,
        )
    res2 = await db.execute(
        select(JobApplication)
        .where(JobApplication.id == app_id)
        .execution_options(populate_existing=True)
        .options(selectinload(JobApplication.events))
    )
    return _serialize_app(res2.scalar_one())


@router.post("/{app_id}/events", status_code=status.HTTP_201_CREATED)
async def add_application_event(
    app_id: UUID,
    payload: ApplicationEventRequest,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    res = await db.execute(
        select(JobApplication).where(
            JobApplication.id == app_id,
            JobApplication.user_id == current_user.id,
        )
    )
    if res.scalar_one_or_none() is None:
        raise AppError("Application not found.", status_code=status.HTTP_404_NOT_FOUND)
    ev = ApplicationEvent(
        application_id=app_id,
        event_type=payload.event_type,
        event_date=payload.event_date or datetime.now(UTC),
        title=payload.title,
        notes=payload.notes,
    )
    db.add(ev)
    await db.commit()
    await db.refresh(ev)
    return {"id": str(ev.id), "title": ev.title, "event_type": ev.event_type}


@router.delete("/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_application(
    app_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    res = await db.execute(
        select(JobApplication).where(
            JobApplication.id == app_id,
            JobApplication.user_id == current_user.id,
        )
    )
    app_row = res.scalar_one_or_none()
    if app_row is None:
        raise AppError("Application not found.", status_code=status.HTTP_404_NOT_FOUND)
    await db.delete(app_row)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/analytics", summary="Application funnel and outcome analytics")
async def get_application_analytics(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    res = await db.execute(
        select(JobApplication).where(JobApplication.user_id == current_user.id)
    )
    apps = res.scalars().all()
    counts = Counter(a.status for a in apps)
    total = len(apps)
    interviews_plus = counts["interview"] + counts["offer"]
    responses = total - counts["saved"] - counts["applied"] - counts["ghosted"]
    return {
        "total_applications": total,
        "by_status": dict(counts),
        "response_rate_percent": round((responses / total) * 100, 1) if total else 0.0,
        "interview_rate_percent": round((interviews_plus / total) * 100, 1) if total else 0.0,
    }


@router.get("/rejection-patterns", summary="Recurring themes across rejection email analyses")
async def get_rejection_patterns(
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    res = await db.execute(
        select(RejectionAnalysis).where(RejectionAnalysis.user_id == current_user.id)
    )
    records = res.scalars().all()
    confirmed_counter: Counter[str] = Counter()
    possible_counter: Counter[str] = Counter()
    for r in records:
        for item in r.confirmed_reasons or []:
            confirmed_counter[str(item.get("reason", "")).strip()] += 1
        for item in r.possible_reasons or []:
            possible_counter[str(item.get("reason", "")).strip()] += 1

    return {
        "analyses_count": len(records),
        "recurring_confirmed_reasons": [
            {"reason": k, "count": v}
            for k, v in confirmed_counter.most_common(10)
            if k
        ],
        "recurring_possible_reasons": [
            {"reason": k, "count": v}
            for k, v in possible_counter.most_common(10)
            if k
        ],
        "note": (
            "Confirmed patterns come strictly from verified email quotes; possible patterns are "
            "AI-generated hypotheses and should not be treated as certain causes."
        ),
    }
