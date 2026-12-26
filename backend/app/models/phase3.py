"""Phase 3 ORM models: Skill Proof, Candidate Intelligence Reports, ATS Tracker & Roadmap."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin


class ConnectedAccount(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Authorized professional platform link (GitHub, Hugging Face, Kaggle, Portfolio, Blog)."""

    __tablename__ = "connected_accounts"
    __table_args__ = (
        UniqueConstraint("profile_id", "provider", name="uq_connected_accounts_profile_provider"),
        CheckConstraint(
            "provider IN ('github', 'huggingface', 'kaggle', 'portfolio', 'blog')",
            name="ck_connected_accounts_provider",
        ),
        CheckConstraint(
            "status IN ('linked', 'synced', 'error')",
            name="ck_connected_accounts_status",
        ),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    external_handle: Mapped[str] = mapped_column(String(255), nullable=False)
    profile_url: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="linked", nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    repository_analyses: Mapped[list[RepositoryAnalysis]] = relationship(
        back_populates="connected_account",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class RepositoryAnalysis(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Factual repository analysis — never judges coding ability solely by stars or commits."""

    __tablename__ = "repository_analyses"
    __table_args__ = (
        UniqueConstraint(
            "connected_account_id",
            "repo_full_name",
            name="uq_repo_analyses_account_repo",
        ),
    )

    connected_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("connected_accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    repo_full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    repo_url: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    primary_language: Mapped[str | None] = mapped_column(String(80), nullable=True)
    languages: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    topics: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    has_readme: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    has_tests: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    dependency_files: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    technical_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    connected_account: Mapped[ConnectedAccount] = relationship(back_populates="repository_analyses")


class ProfileEvidence(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Atomic evidence record cross-checking a claimed skill against real accessible proof."""

    __tablename__ = "profile_evidence"
    __table_args__ = (
        CheckConstraint(
            "claim_alignment IN ('supported', 'partially_supported', "
            "'insufficient_evidence', 'needs_clarification')",
            name="ck_profile_evidence_alignment",
        ),
        CheckConstraint(
            "fact_type IN ('verified_fact', 'candidate_provided', 'ai_assessment')",
            name="ck_profile_evidence_fact_type",
        ),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    skill_name: Mapped[str] = mapped_column(String(100), nullable=False)
    claim_alignment: Mapped[str] = mapped_column(String(32), nullable=False)
    fact_type: Mapped[str] = mapped_column(String(32), nullable=False)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_excerpt: Mapped[str] = mapped_column(Text, nullable=False)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CandidateIntelligenceReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Shareable structured report combining resume, profile evidence, and interview prompts."""

    __tablename__ = "candidate_intelligence_reports"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_role: Mapped[str | None] = mapped_column(String(200), nullable=True)
    share_slug: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    strengths: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    missing_evidence: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    consistency_matrix: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    clarification_areas: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    suggested_interview_questions: Mapped[list[str]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    provenance_note: Mapped[str] = mapped_column(Text, nullable=False)


class JobApplication(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Candidate job application tracker entry."""

    __tablename__ = "job_applications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('saved', 'applied', 'screening', 'interview', "
            "'offer', 'rejected', 'withdrawn', 'ghosted')",
            name="ck_job_applications_status",
        ),
        Index("ix_job_applications_user_status", "user_id", "status"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    resume_version_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("resume_versions.id", ondelete="SET NULL"),
        nullable=True,
    )
    company_name: Mapped[str] = mapped_column(String(200), nullable=False)
    job_role: Mapped[str] = mapped_column(String(200), nullable=False)
    applied_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="applied", nullable=False)
    job_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    salary_range: Mapped[str | None] = mapped_column(String(120), nullable=True)
    outcome_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    events: Mapped[list[ApplicationEvent]] = relationship(
        back_populates="application",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="desc(ApplicationEvent.event_date)",
    )


class ApplicationEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Timeline event attached to a JobApplication."""

    __tablename__ = "application_events"

    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("job_applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    event_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    application: Mapped[JobApplication] = relationship(back_populates="events")


class CareerRoadmap(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Personalized weekly career improvement roadmap."""

    __tablename__ = "career_roadmaps"
    __table_args__ = (
        CheckConstraint(
            "progress_percent >= 0 AND progress_percent <= 100",
            name="ck_career_roadmaps_progress_range",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    target_role: Mapped[str] = mapped_column(String(200), nullable=False)
    duration_weeks: Mapped[int] = mapped_column(SmallInteger, default=4, nullable=False)
    progress_percent: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    model_version: Mapped[str] = mapped_column(String(120), nullable=False)

    items: Mapped[list[RoadmapItem]] = relationship(
        back_populates="roadmap",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="RoadmapItem.week_number, RoadmapItem.sort_order",
    )


class RoadmapItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Actionable milestone belonging to a CareerRoadmap week."""

    __tablename__ = "roadmap_items"
    __table_args__ = (
        CheckConstraint(
            "category IN ('skill', 'project', 'certification', 'interview_prep', 'resume_task')",
            name="ck_roadmap_items_category",
        ),
        CheckConstraint(
            "priority IN ('high', 'medium', 'low')",
            name="ck_roadmap_items_priority",
        ),
    )

    roadmap_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("career_roadmaps.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    week_number: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    category: Mapped[str] = mapped_column(String(24), nullable=False)
    priority: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    roadmap: Mapped[CareerRoadmap] = relationship(back_populates="items")
