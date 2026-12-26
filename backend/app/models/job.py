"""TargetJob and JobGuidanceReport ORM models for Module 1 (AI Job Requirement Guidance)."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin


class TargetJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Saved target job role or pasted job description analyzed for a candidate."""

    __tablename__ = "target_jobs"
    __table_args__ = (
        CheckConstraint(
            "source_type IN ('pasted_jd', 'role_only')",
            name="ck_target_jobs_source_type",
        ),
        Index("ix_target_jobs_user_created", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    company_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    industry: Mapped[str | None] = mapped_column(String(150), nullable=True)
    experience_level: Mapped[str | None] = mapped_column(String(50), nullable=True)
    source_type: Mapped[str] = mapped_column(String(24), default="role_only", nullable=False)
    raw_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    parsed_requirements: Mapped[dict[str, Any]] = mapped_column(
        JSONBType,
        default=dict,
        nullable=False,
    )
    is_saved: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    guidance_reports: Mapped[list[JobGuidanceReport]] = relationship(
        back_populates="target_job",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="desc(JobGuidanceReport.created_at)",
    )


class JobGuidanceReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Skill-gap and readiness guidance comparing a TargetJob to a candidate's profile."""

    __tablename__ = "job_guidance_reports"
    __table_args__ = (
        Index("ix_job_guidance_reports_job_created", "target_job_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_job_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("target_jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_snapshot_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    readiness_summary: Mapped[str] = mapped_column(Text, nullable=False)
    possessed_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    missing_mandatory_skills: Mapped[list[str]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    missing_preferred_skills: Mapped[list[str]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    skills_to_improve: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    recommended_projects: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    recommended_certifications: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    experience_gaps: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    action_items: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    model_version: Mapped[str] = mapped_column(String(120), nullable=False)

    target_job: Mapped[TargetJob] = relationship(back_populates="guidance_reports")
