"""Resume Builder (Mode A/B) and Resume Analyzer ORM models."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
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


class Resume(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Logical resume document owned by a user (supports multiple tailored versions)."""

    __tablename__ = "resumes"
    __table_args__ = (
        CheckConstraint(
            "creation_mode IN ('scratch', 'uploaded_customize')",
            name="ck_resumes_creation_mode",
        ),
        CheckConstraint(
            "template_key IN ('classic_ats', 'modern_clean')",
            name="ck_resumes_template_key",
        ),
        Index("ix_resumes_user_created", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    creation_mode: Mapped[str] = mapped_column(String(32), default="scratch", nullable=False)
    source_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("uploaded_documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    target_role: Mapped[str | None] = mapped_column(String(200), nullable=True)
    template_key: Mapped[str] = mapped_column(String(40), default="classic_ats", nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    versions: Mapped[list[ResumeVersion]] = relationship(
        back_populates="resume",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="desc(ResumeVersion.version_number)",
    )


class ResumeVersion(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Immutable-history snapshot of a resume's structured content & optional customization diff."""

    __tablename__ = "resume_versions"
    __table_args__ = (
        UniqueConstraint("resume_id", "version_number", name="uq_resume_versions_resume_num"),
        CheckConstraint("version_number >= 1", name="ck_resume_versions_positive_num"),
    )

    resume_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("resumes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    label: Mapped[str] = mapped_column(String(150), default="v1 — Initial Draft", nullable=False)
    target_job_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("target_jobs.id", ondelete="SET NULL"),
        nullable=True,
    )
    content_json: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    customization_diff: Mapped[list[dict[str, Any]] | None] = mapped_column(
        JSONBType,
        nullable=True,
    )

    resume: Mapped[Resume] = relationship(back_populates="versions")


class ResumeAnalysis(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Transparent HireProof Compatibility Estimate comparing a resume against a target JD."""

    __tablename__ = "resume_analyses"
    __table_args__ = (
        CheckConstraint(
            "compatibility_score >= 0 AND compatibility_score <= 100",
            name="ck_resume_analyses_score_range",
        ),
        Index("ix_resume_analyses_user_created", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("uploaded_documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    resume_version_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("resume_versions.id", ondelete="SET NULL"),
        nullable=True,
    )
    target_job_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("target_jobs.id", ondelete="SET NULL"),
        nullable=True,
    )
    job_title: Mapped[str] = mapped_column(String(200), nullable=False)
    # Explicitly an estimate — NEVER claims to be a company's internal ATS score.
    compatibility_score: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    score_disclaimer: Mapped[str] = mapped_column(Text, nullable=False)
    sub_scores: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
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
    weak_sections: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    missing_information: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    recommendations: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType,
        default=list,
        nullable=False,
    )
    readability_warnings: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    model_version: Mapped[str] = mapped_column(String(120), nullable=False)
