"""Add HireProof MatchAI tables (requirements, matches, two-way feedback, evidence).

Revision ID: 0010_hireproof_matchai
Revises: 0009_admin_audit_logs
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0010_hireproof_matchai"
down_revision: str | None = "0009_admin_audit_logs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def _ts_cols() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "job_requirements",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recruiter_job_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("mandatory_skills", JSONBType, nullable=False),
        sa.Column("preferred_skills", JSONBType, nullable=False),
        sa.Column("experience_requirements", JSONBType, nullable=False),
        sa.Column("min_years_experience", sa.SmallInteger(), nullable=True),
        sa.Column("education_requirements", JSONBType, nullable=False),
        sa.Column("required_projects", JSONBType, nullable=False),
        sa.Column("certifications", JSONBType, nullable=False),
        sa.Column("location", sa.String(length=160), nullable=True),
        sa.Column("work_mode", sa.String(length=40), nullable=True),
        sa.Column("salary_range", sa.String(length=120), nullable=True),
        sa.Column("employment_type", sa.String(length=60), nullable=True),
        sa.Column("responsibilities", JSONBType, nullable=False),
        sa.Column("communication_requirements", JSONBType, nullable=False),
        sa.Column("extraction_source", sa.String(length=32), nullable=False),
        sa.Column("reviewed_by_recruiter", sa.Boolean(), nullable=False),
        *_ts_cols(),
        sa.ForeignKeyConstraint(
            ["recruiter_job_id"], ["recruiter_job_postings.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_job_requirements_recruiter_job_id"),
        "job_requirements",
        ["recruiter_job_id"],
        unique=True,
    )

    op.create_table(
        "match_results",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recruiter_job_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("job_listing_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("consent_grant_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("match_direction", sa.String(length=24), nullable=False),
        sa.Column("overall_score", sa.Float(), nullable=False),
        sa.Column("dimension_scores", JSONBType, nullable=False),
        sa.Column("matching_mandatory", JSONBType, nullable=False),
        sa.Column("matching_preferred", JSONBType, nullable=False),
        sa.Column("missing_mandatory", JSONBType, nullable=False),
        sa.Column("missing_preferred", JSONBType, nullable=False),
        sa.Column("evidence_summary", JSONBType, nullable=False),
        sa.Column("missing_data_notes", JSONBType, nullable=False),
        sa.Column("explanation_text", sa.Text(), nullable=False),
        sa.Column("score_formula_version", sa.String(length=64), nullable=False),
        sa.Column("is_shortlisted", sa.Boolean(), nullable=False),
        sa.Column("invitation_status", sa.String(length=32), nullable=False),
        *_ts_cols(),
        sa.CheckConstraint(
            "overall_score >= 0 AND overall_score <= 100", name="ck_match_results_score_range"
        ),
        sa.CheckConstraint(
            "match_direction IN ('candidate_to_job', 'job_to_candidate')",
            name="ck_match_results_direction",
        ),
        sa.CheckConstraint(
            "invitation_status IN ('none', 'invited_to_apply', 'invited_to_interview')",
            name="ck_match_results_invitation",
        ),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["consent_grant_id"], ["recruiter_access_grants.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(["job_listing_id"], ["job_listings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["recruiter_job_id"], ["recruiter_job_postings.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_match_results_candidate_user_id"),
        "match_results",
        ["candidate_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_match_results_candidate_dir",
        "match_results",
        ["candidate_user_id", "match_direction"],
        unique=False,
    )
    op.create_index(
        "ix_match_results_recruiter_job",
        "match_results",
        ["recruiter_job_id"],
        unique=False,
    )

    op.create_table(
        "recruiter_candidate_feedback",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recruiter_job_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recruiter_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("target_requirement", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=48), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("suggested_improvement", sa.Text(), nullable=True),
        sa.Column("confidential_internal_note", sa.Text(), nullable=True),
        sa.Column("shared_with_candidate", sa.Boolean(), nullable=False),
        sa.Column("candidate_status", sa.String(length=32), nullable=False),
        sa.Column("is_reported", sa.Boolean(), nullable=False),
        sa.Column("report_reason", sa.String(length=255), nullable=True),
        sa.Column("reported_at", sa.DateTime(timezone=True), nullable=True),
        *_ts_cols(),
        sa.CheckConstraint(
            "category IN ('missing_mandatory_skill', 'missing_preferred_skill', "
            "'insufficient_project_evidence', 'experience_gap', "
            "'missing_certification', 'technical_knowledge_gap', 'other_job_requirement')",
            name="ck_rec_cand_feedback_category",
        ),
        sa.CheckConstraint(
            "candidate_status IN ('not_started', 'understood', 'in_progress', "
            "'evidence_submitted', 'completed', 'dismissed')",
            name="ck_rec_cand_feedback_status",
        ),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["recruiter_job_id"], ["recruiter_job_postings.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["recruiter_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_recruiter_candidate_feedback_candidate_user_id"),
        "recruiter_candidate_feedback",
        ["candidate_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_recruiter_candidate_feedback_recruiter_job_id"),
        "recruiter_candidate_feedback",
        ["recruiter_job_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_recruiter_candidate_feedback_recruiter_user_id"),
        "recruiter_candidate_feedback",
        ["recruiter_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_rec_cand_feedback_cand_shared",
        "recruiter_candidate_feedback",
        ["candidate_user_id", "shared_with_candidate"],
        unique=False,
    )

    op.create_table(
        "feedback_skill_gaps",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("feedback_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("skill_name", sa.String(length=120), nullable=False),
        sa.Column("normalized_skill", sa.String(length=120), nullable=False),
        sa.Column("already_in_profile", sa.Boolean(), nullable=False),
        sa.Column("already_in_roadmap", sa.Boolean(), nullable=False),
        sa.Column("suggested_priority", sa.String(length=16), nullable=False),
        sa.Column("suggested_actions", JSONBType, nullable=False),
        sa.Column("candidate_decision", sa.String(length=20), nullable=False),
        sa.Column("roadmap_item_id", sa.Uuid(as_uuid=True), nullable=True),
        *_ts_cols(),
        sa.CheckConstraint(
            "suggested_priority IN ('high', 'medium', 'low')",
            name="ck_feedback_skill_gaps_priority",
        ),
        sa.CheckConstraint(
            "candidate_decision IN ('pending', 'accepted', 'edited', 'dismissed')",
            name="ck_feedback_skill_gaps_decision",
        ),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["feedback_id"], ["recruiter_candidate_feedback.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["roadmap_item_id"], ["roadmap_items.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_feedback_skill_gaps_candidate_user_id"),
        "feedback_skill_gaps",
        ["candidate_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_feedback_skill_gaps_feedback_id"),
        "feedback_skill_gaps",
        ["feedback_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_feedback_skill_gaps_normalized_skill"),
        "feedback_skill_gaps",
        ["normalized_skill"],
        unique=False,
    )

    op.create_table(
        "feedback_evidence_submissions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("feedback_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("skill_gap_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("candidate_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("evidence_title", sa.String(length=200), nullable=False),
        sa.Column("evidence_url", sa.Text(), nullable=True),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("verification_status", sa.String(length=24), nullable=False),
        *_ts_cols(),
        sa.CheckConstraint(
            "verification_status IN ('pending_review', 'reviewed', 'needs_more_info')",
            name="ck_feedback_evidence_status",
        ),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["feedback_id"], ["recruiter_candidate_feedback.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["skill_gap_id"], ["feedback_skill_gaps.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_feedback_evidence_submissions_candidate_user_id"),
        "feedback_evidence_submissions",
        ["candidate_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_feedback_evidence_submissions_feedback_id"),
        "feedback_evidence_submissions",
        ["feedback_id"],
        unique=False,
    )

    op.create_table(
        "recommendation_feedback",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("match_result_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("helpful", sa.Boolean(), nullable=False),
        sa.Column("reason", sa.String(length=255), nullable=True),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["match_result_id"], ["match_results.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_recommendation_feedback_match_result_id"),
        "recommendation_feedback",
        ["match_result_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_recommendation_feedback_user_id"),
        "recommendation_feedback",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_recommendation_feedback_user_id"), table_name="recommendation_feedback")
    op.drop_index(
        op.f("ix_recommendation_feedback_match_result_id"), table_name="recommendation_feedback"
    )
    op.drop_table("recommendation_feedback")

    op.drop_index(
        op.f("ix_feedback_evidence_submissions_feedback_id"),
        table_name="feedback_evidence_submissions",
    )
    op.drop_index(
        op.f("ix_feedback_evidence_submissions_candidate_user_id"),
        table_name="feedback_evidence_submissions",
    )
    op.drop_table("feedback_evidence_submissions")

    op.drop_index(
        op.f("ix_feedback_skill_gaps_normalized_skill"), table_name="feedback_skill_gaps"
    )
    op.drop_index(op.f("ix_feedback_skill_gaps_feedback_id"), table_name="feedback_skill_gaps")
    op.drop_index(
        op.f("ix_feedback_skill_gaps_candidate_user_id"), table_name="feedback_skill_gaps"
    )
    op.drop_table("feedback_skill_gaps")

    op.drop_index("ix_rec_cand_feedback_cand_shared", table_name="recruiter_candidate_feedback")
    op.drop_index(
        op.f("ix_recruiter_candidate_feedback_recruiter_user_id"),
        table_name="recruiter_candidate_feedback",
    )
    op.drop_index(
        op.f("ix_recruiter_candidate_feedback_recruiter_job_id"),
        table_name="recruiter_candidate_feedback",
    )
    op.drop_index(
        op.f("ix_recruiter_candidate_feedback_candidate_user_id"),
        table_name="recruiter_candidate_feedback",
    )
    op.drop_table("recruiter_candidate_feedback")

    op.drop_index("ix_match_results_recruiter_job", table_name="match_results")
    op.drop_index("ix_match_results_candidate_dir", table_name="match_results")
    op.drop_index(op.f("ix_match_results_candidate_user_id"), table_name="match_results")
    op.drop_table("match_results")

    op.drop_index(
        op.f("ix_job_requirements_recruiter_job_id"), table_name="job_requirements"
    )
    op.drop_table("job_requirements")
