"""Phase 4 ORM models: Company/Recruiter profiles, Consent Records & Revocable Access Grants."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin


class CompanyProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Organization record associated with one or more recruiters."""

    __tablename__ = "company_profiles"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    domain: Mapped[str | None] = mapped_column(String(200), nullable=True)
    industry: Mapped[str | None] = mapped_column(String(120), nullable=True)
    size_band: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    recruiters: Mapped[list[RecruiterProfile]] = relationship(back_populates="company")


class RecruiterProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Recruiter identity tied to a User (account_role='recruiter') and CompanyProfile."""

    __tablename__ = "recruiter_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("company_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_title: Mapped[str | None] = mapped_column(String(150), nullable=True)

    company: Mapped[CompanyProfile] = relationship(back_populates="recruiters")


class RecruiterJobPosting(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Job requirement created by a recruiter for transparent evidence-based comparisons."""

    __tablename__ = "recruiter_job_postings"

    recruiter_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    company_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("company_profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    mandatory_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    preferred_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)


class CandidateConsentRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Immutable audit record capturing candidate consent grant/revocation events."""

    __tablename__ = "candidate_consent_records"

    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    scope_json: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RecruiterAccessGrant(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Explicit, time-bound, revocable grant letting a recruiter view one shared report."""

    __tablename__ = "recruiter_access_grants"
    __table_args__ = (
        Index("ix_recruiter_grants_recruiter_active", "recruiter_user_id", "revoked_at"),
    )

    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recruiter_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    report_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_intelligence_reports.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    allowed_sections: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
