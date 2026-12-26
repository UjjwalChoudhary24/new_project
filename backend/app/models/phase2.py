"""Phase 2 ORM models: Job Discovery Engine and Rejection Email Analysis."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin


class JobSource(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Registry of authorized/permitted job sources (official APIs or manual submissions)."""

    __tablename__ = "job_sources"
    __table_args__ = (
        CheckConstraint(
            "source_type IN ('official_api', 'public_board_api', 'manual_submission')",
            name="ck_job_sources_type",
        ),
    )

    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False)
    base_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    listings: Mapped[list[JobListing]] = relationship(back_populates="source")


class JobListing(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Normalized discovered or candidate-submitted job posting with original source link."""

    __tablename__ = "job_listings"
    __table_args__ = (
        UniqueConstraint("source_id", "external_id", name="uq_job_listings_source_external"),
        Index("ix_job_listings_title_company", "title", "company_name"),
    )

    source_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("job_sources.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    external_id: Mapped[str] = mapped_column(String(255), nullable=False)
    title: Mapped[str] = mapped_column(String(250), nullable=False)
    company_name: Mapped[str] = mapped_column(String(200), nullable=False)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    work_mode: Mapped[str | None] = mapped_column(String(60), nullable=True)
    salary_text: Mapped[str | None] = mapped_column(String(150), nullable=True)
    apply_url: Mapped[str] = mapped_column(Text, nullable=False)
    raw_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    submitted_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    source: Mapped[JobSource] = relationship(back_populates="listings")


class SavedJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Candidate bookmark linking a user to a discovered or submitted JobListing."""

    __tablename__ = "saved_jobs"
    __table_args__ = (
        UniqueConstraint("user_id", "job_listing_id", name="uq_saved_jobs_user_listing"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_listing_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("job_listings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


class JobMatch(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Candidate ↔ JobListing skill match and suitability explanation."""

    __tablename__ = "job_matches"
    __table_args__ = (
        Index("ix_job_matches_user_listing", "user_id", "job_listing_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_listing_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("job_listings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    matching_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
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
    suitability_summary: Mapped[str] = mapped_column(Text, nullable=False)
    profile_snapshot_hash: Mapped[str] = mapped_column(String(64), nullable=False)


class RejectionAnalysis(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Honest rejection email analysis strictly separating verified quotes from AI hypotheses."""

    __tablename__ = "rejection_analyses"
    __table_args__ = (
        CheckConstraint(
            "determination_status IN ('confirmed_reasons_found', "
            "'possible_only', 'insufficient_evidence')",
            name="ck_rejection_analyses_status",
        ),
        Index("ix_rejection_analyses_user_created", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    company_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    job_role: Mapped[str | None] = mapped_column(String(200), nullable=True)
    raw_email_text: Mapped[str] = mapped_column(Text, nullable=False)
    determination_status: Mapped[str] = mapped_column(String(32), nullable=False)
    confirmed_reasons: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    possible_reasons: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    recommendations: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    confidence_note: Mapped[str] = mapped_column(Text, nullable=False)
    model_version: Mapped[str] = mapped_column(String(120), nullable=False)
