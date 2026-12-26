"""HireProof MatchAI ORM models: Requirements, Matching, Two-Way Feedback & Evidence."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin


class JobRequirement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Structured, recruiter-editable requirements extracted from a RecruiterJobPosting."""

    __tablename__ = "job_requirements"

    recruiter_job_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("recruiter_job_postings.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    mandatory_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    preferred_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    experience_requirements: Mapped[list[str]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    min_years_experience: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    education_requirements: Mapped[list[str]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    required_projects: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    certifications: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    location: Mapped[str | None] = mapped_column(String(160), nullable=True)
    work_mode: Mapped[str | None] = mapped_column(String(40), nullable=True)
    salary_range: Mapped[str | None] = mapped_column(String(120), nullable=True)
    employment_type: Mapped[str | None] = mapped_column(String(60), nullable=True)
    responsibilities: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    communication_requirements: Mapped[list[str]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    extraction_source: Mapped[str] = mapped_column(
        String(32), default="deterministic_parser", nullable=False
    )
    reviewed_by_recruiter: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class MatchResult(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Deterministic, explainable match snapshot (never an ATS score or auto-reject)."""

    __tablename__ = "match_results"
    __table_args__ = (
        CheckConstraint(
            "overall_score >= 0 AND overall_score <= 100",
            name="ck_match_results_score_range",
        ),
        CheckConstraint(
            "match_direction IN ('candidate_to_job', 'job_to_candidate')",
            name="ck_match_results_direction",
        ),
        CheckConstraint(
            "invitation_status IN ('none', 'invited_to_apply', 'invited_to_interview')",
            name="ck_match_results_invitation",
        ),
        Index("ix_match_results_candidate_dir", "candidate_user_id", "match_direction"),
        Index("ix_match_results_recruiter_job", "recruiter_job_id"),
    )

    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recruiter_job_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("recruiter_job_postings.id", ondelete="CASCADE"),
        nullable=True,
    )
    job_listing_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("job_listings.id", ondelete="CASCADE"),
        nullable=True,
    )
    consent_grant_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("recruiter_access_grants.id", ondelete="SET NULL"),
        nullable=True,
    )
    match_direction: Mapped[str] = mapped_column(String(24), nullable=False)
    overall_score: Mapped[float] = mapped_column(Float, nullable=False)
    dimension_scores: Mapped[dict[str, Any]] = mapped_column(
        JSONBType, default=dict, nullable=False
    )
    matching_mandatory: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    matching_preferred: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    missing_mandatory: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    missing_preferred: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    evidence_summary: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    missing_data_notes: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    explanation_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    score_formula_version: Mapped[str] = mapped_column(
        String(64), default="matchai_v1_deterministic", nullable=False
    )
    is_shortlisted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    invitation_status: Mapped[str] = mapped_column(String(32), default="none", nullable=False)


class RecruiterCandidateFeedback(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Structured, factual, job-related feedback connecting recruiter observations to growth."""

    __tablename__ = "recruiter_candidate_feedback"
    __table_args__ = (
        CheckConstraint(
            "category IN ("
            "'missing_mandatory_skill', 'missing_preferred_skill', "
            "'insufficient_project_evidence', 'experience_gap', "
            "'missing_certification', 'technical_knowledge_gap', 'other_job_requirement')",
            name="ck_rec_cand_feedback_category",
        ),
        CheckConstraint(
            "candidate_status IN ("
            "'not_started', 'understood', 'in_progress', "
            "'evidence_submitted', 'completed', 'dismissed')",
            name="ck_rec_cand_feedback_status",
        ),
        Index("ix_rec_cand_feedback_cand_shared", "candidate_user_id", "shared_with_candidate"),
    )

    recruiter_job_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("recruiter_job_postings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recruiter_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_requirement: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_improvement: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Strictly recruiter-only — NEVER exposed to candidates or admin analytics.
    confidential_internal_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    shared_with_candidate: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    candidate_status: Mapped[str] = mapped_column(
        String(32), default="not_started", nullable=False
    )
    is_reported: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    report_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    reported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    skill_gaps: Mapped[list[FeedbackSkillGap]] = relationship(
        back_populates="feedback",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    evidence_submissions: Mapped[list[FeedbackEvidenceSubmission]] = relationship(
        back_populates="feedback",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class FeedbackSkillGap(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Proposed improvement item derived from recruiter feedback, linkable to CareerRoadmap."""

    __tablename__ = "feedback_skill_gaps"
    __table_args__ = (
        CheckConstraint(
            "suggested_priority IN ('high', 'medium', 'low')",
            name="ck_feedback_skill_gaps_priority",
        ),
        CheckConstraint(
            "candidate_decision IN ('pending', 'accepted', 'edited', 'dismissed')",
            name="ck_feedback_skill_gaps_decision",
        ),
    )

    feedback_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("recruiter_candidate_feedback.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    skill_name: Mapped[str] = mapped_column(String(120), nullable=False)
    normalized_skill: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    already_in_profile: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    already_in_roadmap: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    suggested_priority: Mapped[str] = mapped_column(String(16), default="high", nullable=False)
    suggested_actions: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    candidate_decision: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    roadmap_item_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("roadmap_items.id", ondelete="SET NULL"),
        nullable=True,
    )

    feedback: Mapped[RecruiterCandidateFeedback] = relationship(back_populates="skill_gaps")


class FeedbackEvidenceSubmission(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """New candidate-submitted evidence (never auto-verifies a skill)."""

    __tablename__ = "feedback_evidence_submissions"
    __table_args__ = (
        CheckConstraint(
            "verification_status IN ('pending_review', 'reviewed', 'needs_more_info')",
            name="ck_feedback_evidence_status",
        ),
    )

    feedback_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("recruiter_candidate_feedback.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    skill_gap_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("feedback_skill_gaps.id", ondelete="SET NULL"),
        nullable=True,
    )
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    evidence_title: Mapped[str] = mapped_column(String(200), nullable=False)
    evidence_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    # Never automatically set to verified; always starts as pending_review.
    verification_status: Mapped[str] = mapped_column(
        String(24), default="pending_review", nullable=False
    )

    feedback: Mapped[RecruiterCandidateFeedback] = relationship(
        back_populates="evidence_submissions"
    )


class RecommendationFeedback(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Thumbs up/down quality signal on a MatchAI recommendation."""

    __tablename__ = "recommendation_feedback"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    match_result_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("match_results.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    helpful: Mapped[bool] = mapped_column(Boolean, nullable=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
