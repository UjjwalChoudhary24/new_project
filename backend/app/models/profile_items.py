"""Candidate profile sub-entity ORM models (Skills, Education, Experiences, Projects, Certs)."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.user import CandidateProfile


class ProfileSkill(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Technical or domain skill claimed by a candidate with honest proof status."""

    __tablename__ = "profile_skills"
    __table_args__ = (
        UniqueConstraint("profile_id", "normalized_name", name="uq_profile_skills_profile_norm"),
        CheckConstraint(
            "category IN ('language', 'framework', 'tool', 'database', 'cloud', "
            "'ml_ai', 'soft_skill', 'domain', 'other')",
            name="ck_profile_skills_category",
        ),
        CheckConstraint(
            "proficiency IS NULL OR proficiency IN ('beginner', 'intermediate', 'advanced')",
            name="ck_profile_skills_proficiency",
        ),
        CheckConstraint(
            "proof_status IN ('claimed', 'evidence_linked', 'repo_analyzed', "
            "'assessed', 'verified')",
            name="ck_profile_skills_proof_status",
        ),
        CheckConstraint(
            "years_experience IS NULL OR years_experience >= 0",
            name="ck_profile_skills_years_non_negative",
        ),
        Index("ix_profile_skills_normalized_name", "normalized_name"),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(100), nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="other", nullable=False)
    proficiency: Mapped[str | None] = mapped_column(String(20), nullable=True)
    years_experience: Mapped[Decimal | None] = mapped_column(Numeric(4, 1), nullable=True)
    # Never auto-promoted to 'verified' merely by linking a repo or certificate.
    proof_status: Mapped[str] = mapped_column(String(32), default="claimed", nullable=False)

    profile: Mapped[CandidateProfile] = relationship(back_populates="skills")


class ProfileEducation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Academic qualification belonging to a candidate profile."""

    __tablename__ = "profile_educations"
    __table_args__ = (
        CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_profile_educations_date_order",
        ),
        Index("ix_profile_educations_profile_order", "profile_id", "sort_order"),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    institution: Mapped[str] = mapped_column(String(200), nullable=False)
    degree: Mapped[str] = mapped_column(String(150), nullable=False)
    field_of_study: Mapped[str | None] = mapped_column(String(150), nullable=True)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    grade_text: Mapped[str | None] = mapped_column(String(50), nullable=True)
    coursework: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    profile: Mapped[CandidateProfile] = relationship(back_populates="educations")


class ProfileExperience(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Work experience or internship entry belonging to a candidate profile."""

    __tablename__ = "profile_experiences"
    __table_args__ = (
        CheckConstraint(
            "experience_type IN ('internship', 'full_time', 'part_time', 'freelance', 'volunteer')",
            name="ck_profile_experiences_type",
        ),
        CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_profile_experiences_date_order",
        ),
        Index("ix_profile_experiences_profile_order", "profile_id", "sort_order"),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    experience_type: Mapped[str] = mapped_column(String(24), default="full_time", nullable=False)
    company: Mapped[str] = mapped_column(String(200), nullable=False)
    role_title: Mapped[str] = mapped_column(String(150), nullable=False)
    location: Mapped[str | None] = mapped_column(String(120), nullable=True)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # List of source-traceable bullet objects: [{"id": "...", "text": "...", "skills": [...]}]
    bullets: Mapped[list[dict[str, Any]]] = mapped_column(JSONBType, default=list, nullable=False)
    technologies: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    profile: Mapped[CandidateProfile] = relationship(back_populates="experiences")


class ProfileProject(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Technical or portfolio project belonging to a candidate profile."""

    __tablename__ = "profile_projects"
    __table_args__ = (
        CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_profile_projects_date_order",
        ),
        Index("ix_profile_projects_profile_order", "profile_id", "sort_order"),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str | None] = mapped_column(String(100), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    bullets: Mapped[list[dict[str, Any]]] = mapped_column(JSONBType, default=list, nullable=False)
    tech_stack: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    repo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    live_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    profile: Mapped[CandidateProfile] = relationship(back_populates="projects")


class ProfileCertification(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Certification entry belonging to a candidate profile."""

    __tablename__ = "profile_certifications"
    __table_args__ = (
        CheckConstraint(
            "verification_status IN ('self_reported', 'url_provided', 'verified')",
            name="ck_profile_certifications_verification_status",
        ),
        CheckConstraint(
            "expiry_date IS NULL OR issued_date IS NULL OR expiry_date >= issued_date",
            name="ck_profile_certifications_date_order",
        ),
        Index("ix_profile_certifications_profile_issued", "profile_id", "issued_date"),
    )

    profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    issuer: Mapped[str | None] = mapped_column(String(200), nullable=True)
    issued_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    credential_id: Mapped[str | None] = mapped_column(String(150), nullable=True)
    credential_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(24),
        default="self_reported",
        nullable=False,
    )

    profile: Mapped[CandidateProfile] = relationship(back_populates="certifications")
