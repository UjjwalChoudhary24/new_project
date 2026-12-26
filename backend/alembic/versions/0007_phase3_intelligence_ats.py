"""Phase 3 migration: Skill Proof, Intelligence Reports, Applications, and Career Roadmap.

Revision ID: 0007_phase3_intelligence_ats
Revises: 0006_phase2_discovery_rejections
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0007_phase3_intelligence_ats"
down_revision: str | None = "0006_phase2_discovery_rejections"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def _ts_cols() -> tuple[sa.Column, sa.Column]:
    return (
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
    )


def upgrade() -> None:
    op.create_table(
        "connected_accounts",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("external_handle", sa.String(length=255), nullable=False),
        sa.Column("profile_url", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("metadata_json", JSONBType, nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        *_ts_cols(),
        sa.CheckConstraint(
            "provider IN ('github', 'huggingface', 'kaggle', 'portfolio', 'blog')",
            name="ck_connected_accounts_provider",
        ),
        sa.CheckConstraint(
            "status IN ('linked', 'synced', 'error')",
            name="ck_connected_accounts_status",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "profile_id",
            "provider",
            name="uq_connected_accounts_profile_provider",
        ),
    )
    op.create_index(
        op.f("ix_connected_accounts_profile_id"),
        "connected_accounts",
        ["profile_id"],
        unique=False,
    )

    op.create_table(
        "repository_analyses",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("connected_account_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("repo_full_name", sa.String(length=255), nullable=False),
        sa.Column("repo_url", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("primary_language", sa.String(length=80), nullable=True),
        sa.Column("languages", JSONBType, nullable=False),
        sa.Column("topics", JSONBType, nullable=False),
        sa.Column("has_readme", sa.Boolean(), nullable=False),
        sa.Column("has_tests", sa.Boolean(), nullable=False),
        sa.Column("dependency_files", JSONBType, nullable=False),
        sa.Column("technical_summary", sa.Text(), nullable=False),
        sa.Column("last_checked_at", sa.DateTime(timezone=True), nullable=True),
        *_ts_cols(),
        sa.ForeignKeyConstraint(
            ["connected_account_id"],
            ["connected_accounts.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "connected_account_id",
            "repo_full_name",
            name="uq_repo_analyses_account_repo",
        ),
    )
    op.create_index(
        op.f("ix_repository_analyses_connected_account_id"),
        "repository_analyses",
        ["connected_account_id"],
        unique=False,
    )

    op.create_table(
        "profile_evidence",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("skill_name", sa.String(length=100), nullable=False),
        sa.Column("claim_alignment", sa.String(length=32), nullable=False),
        sa.Column("fact_type", sa.String(length=32), nullable=False),
        sa.Column("source_type", sa.String(length=40), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=True),
        sa.Column("evidence_excerpt", sa.Text(), nullable=False),
        sa.Column("last_checked_at", sa.DateTime(timezone=True), nullable=True),
        *_ts_cols(),
        sa.CheckConstraint(
            "claim_alignment IN ('supported', 'partially_supported', "
            "'insufficient_evidence', 'needs_clarification')",
            name="ck_profile_evidence_alignment",
        ),
        sa.CheckConstraint(
            "fact_type IN ('verified_fact', 'candidate_provided', 'ai_assessment')",
            name="ck_profile_evidence_fact_type",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_profile_evidence_profile_id"),
        "profile_evidence",
        ["profile_id"],
        unique=False,
    )

    op.create_table(
        "candidate_intelligence_reports",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("target_role", sa.String(length=200), nullable=True),
        sa.Column("share_slug", sa.String(length=64), nullable=True),
        sa.Column("is_shared", sa.Boolean(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("strengths", JSONBType, nullable=False),
        sa.Column("missing_evidence", JSONBType, nullable=False),
        sa.Column("consistency_matrix", JSONBType, nullable=False),
        sa.Column("clarification_areas", JSONBType, nullable=False),
        sa.Column("suggested_interview_questions", JSONBType, nullable=False),
        sa.Column("provenance_note", sa.Text(), nullable=False),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("share_slug"),
    )
    op.create_index(
        op.f("ix_candidate_intelligence_reports_user_id"),
        "candidate_intelligence_reports",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_candidate_intelligence_reports_profile_id"),
        "candidate_intelligence_reports",
        ["profile_id"],
        unique=False,
    )

    op.create_table(
        "job_applications",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("resume_version_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("company_name", sa.String(length=200), nullable=False),
        sa.Column("job_role", sa.String(length=200), nullable=False),
        sa.Column("applied_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("job_url", sa.Text(), nullable=True),
        sa.Column("salary_range", sa.String(length=120), nullable=True),
        sa.Column("outcome_notes", sa.Text(), nullable=True),
        *_ts_cols(),
        sa.CheckConstraint(
            "status IN ('saved', 'applied', 'screening', 'interview', "
            "'offer', 'rejected', 'withdrawn', 'ghosted')",
            name="ck_job_applications_status",
        ),
        sa.ForeignKeyConstraint(
            ["resume_version_id"],
            ["resume_versions.id"],
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_job_applications_user_id"),
        "job_applications",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_job_applications_user_status",
        "job_applications",
        ["user_id", "status"],
        unique=False,
    )

    op.create_table(
        "application_events",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("application_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("event_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["application_id"], ["job_applications.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_application_events_application_id"),
        "application_events",
        ["application_id"],
        unique=False,
    )

    op.create_table(
        "career_roadmaps",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("target_role", sa.String(length=200), nullable=False),
        sa.Column("duration_weeks", sa.SmallInteger(), nullable=False),
        sa.Column("progress_percent", sa.SmallInteger(), nullable=False),
        sa.Column("model_version", sa.String(length=120), nullable=False),
        *_ts_cols(),
        sa.CheckConstraint(
            "progress_percent >= 0 AND progress_percent <= 100",
            name="ck_career_roadmaps_progress_range",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_career_roadmaps_user_id"),
        "career_roadmaps",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "roadmap_items",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("roadmap_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("week_number", sa.SmallInteger(), nullable=False),
        sa.Column("category", sa.String(length=24), nullable=False),
        sa.Column("priority", sa.String(length=16), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("is_completed", sa.Boolean(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        *_ts_cols(),
        sa.CheckConstraint(
            "category IN ('skill', 'project', 'certification', 'interview_prep', 'resume_task')",
            name="ck_roadmap_items_category",
        ),
        sa.CheckConstraint(
            "priority IN ('high', 'medium', 'low')",
            name="ck_roadmap_items_priority",
        ),
        sa.ForeignKeyConstraint(["roadmap_id"], ["career_roadmaps.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_roadmap_items_roadmap_id"),
        "roadmap_items",
        ["roadmap_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_roadmap_items_roadmap_id"), table_name="roadmap_items")
    op.drop_table("roadmap_items")
    op.drop_index(op.f("ix_career_roadmaps_user_id"), table_name="career_roadmaps")
    op.drop_table("career_roadmaps")
    op.drop_index(op.f("ix_application_events_application_id"), table_name="application_events")
    op.drop_table("application_events")
    op.drop_index("ix_job_applications_user_status", table_name="job_applications")
    op.drop_index(op.f("ix_job_applications_user_id"), table_name="job_applications")
    op.drop_table("job_applications")
    op.drop_index(
        op.f("ix_candidate_intelligence_reports_profile_id"),
        table_name="candidate_intelligence_reports",
    )
    op.drop_index(
        op.f("ix_candidate_intelligence_reports_user_id"),
        table_name="candidate_intelligence_reports",
    )
    op.drop_table("candidate_intelligence_reports")
    op.drop_index(op.f("ix_profile_evidence_profile_id"), table_name="profile_evidence")
    op.drop_table("profile_evidence")
    op.drop_index(
        op.f("ix_repository_analyses_connected_account_id"),
        table_name="repository_analyses",
    )
    op.drop_table("repository_analyses")
    op.drop_index(op.f("ix_connected_accounts_profile_id"), table_name="connected_accounts")
    op.drop_table("connected_accounts")
