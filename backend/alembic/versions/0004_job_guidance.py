"""Add target_jobs and job_guidance_reports tables for Module 1 (AI Job Requirement Guidance).

Revision ID: 0004_job_guidance
Revises: 0003_uploaded_documents
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0004_job_guidance"
down_revision: str | None = "0003_uploaded_documents"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "target_jobs",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("company_name", sa.String(length=200), nullable=True),
        sa.Column("industry", sa.String(length=150), nullable=True),
        sa.Column("experience_level", sa.String(length=50), nullable=True),
        sa.Column("source_type", sa.String(length=24), nullable=False),
        sa.Column("raw_description", sa.Text(), nullable=True),
        sa.Column("parsed_requirements", JSONBType, nullable=False),
        sa.Column("is_saved", sa.Boolean(), nullable=False),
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
        sa.CheckConstraint(
            "source_type IN ('pasted_jd', 'role_only')",
            name="ck_target_jobs_source_type",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_target_jobs_user_id"), "target_jobs", ["user_id"], unique=False)
    op.create_index(
        "ix_target_jobs_user_created",
        "target_jobs",
        ["user_id", "created_at"],
        unique=False,
    )

    op.create_table(
        "job_guidance_reports",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("target_job_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_snapshot_hash", sa.String(length=64), nullable=False),
        sa.Column("readiness_summary", sa.Text(), nullable=False),
        sa.Column("possessed_skills", JSONBType, nullable=False),
        sa.Column("missing_mandatory_skills", JSONBType, nullable=False),
        sa.Column("missing_preferred_skills", JSONBType, nullable=False),
        sa.Column("skills_to_improve", JSONBType, nullable=False),
        sa.Column("recommended_projects", JSONBType, nullable=False),
        sa.Column("recommended_certifications", JSONBType, nullable=False),
        sa.Column("experience_gaps", JSONBType, nullable=False),
        sa.Column("action_items", JSONBType, nullable=False),
        sa.Column("model_version", sa.String(length=120), nullable=False),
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
        sa.ForeignKeyConstraint(["target_job_id"], ["target_jobs.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_job_guidance_reports_user_id"),
        "job_guidance_reports",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_job_guidance_reports_target_job_id"),
        "job_guidance_reports",
        ["target_job_id"],
        unique=False,
    )
    op.create_index(
        "ix_job_guidance_reports_job_created",
        "job_guidance_reports",
        ["target_job_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_job_guidance_reports_job_created", table_name="job_guidance_reports")
    op.drop_index(
        op.f("ix_job_guidance_reports_target_job_id"),
        table_name="job_guidance_reports",
    )
    op.drop_index(op.f("ix_job_guidance_reports_user_id"), table_name="job_guidance_reports")
    op.drop_table("job_guidance_reports")

    op.drop_index("ix_target_jobs_user_created", table_name="target_jobs")
    op.drop_index(op.f("ix_target_jobs_user_id"), table_name="target_jobs")
    op.drop_table("target_jobs")
