"""Add resumes, resume_versions, and resume_analyses tables (Slices 1.6–1.7).

Revision ID: 0005_resumes_and_analyses
Revises: 0004_job_guidance
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0005_resumes_and_analyses"
down_revision: str | None = "0004_job_guidance"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "resumes",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("creation_mode", sa.String(length=32), nullable=False),
        sa.Column("source_document_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("target_role", sa.String(length=200), nullable=True),
        sa.Column("template_key", sa.String(length=40), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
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
            "creation_mode IN ('scratch', 'uploaded_customize')",
            name="ck_resumes_creation_mode",
        ),
        sa.CheckConstraint(
            "template_key IN ('classic_ats', 'modern_clean')",
            name="ck_resumes_template_key",
        ),
        sa.ForeignKeyConstraint(
            ["source_document_id"],
            ["uploaded_documents.id"],
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_resumes_user_id"), "resumes", ["user_id"], unique=False)
    op.create_index("ix_resumes_user_created", "resumes", ["user_id", "created_at"], unique=False)

    op.create_table(
        "resume_versions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("resume_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=150), nullable=False),
        sa.Column("target_job_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("content_json", JSONBType, nullable=False),
        sa.Column("customization_diff", JSONBType, nullable=True),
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
        sa.CheckConstraint("version_number >= 1", name="ck_resume_versions_positive_num"),
        sa.ForeignKeyConstraint(["resume_id"], ["resumes.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_job_id"], ["target_jobs.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("resume_id", "version_number", name="uq_resume_versions_resume_num"),
    )
    op.create_index(
        op.f("ix_resume_versions_resume_id"),
        "resume_versions",
        ["resume_id"],
        unique=False,
    )

    op.create_table(
        "resume_analyses",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("document_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("resume_version_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("target_job_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("job_title", sa.String(length=200), nullable=False),
        sa.Column("compatibility_score", sa.SmallInteger(), nullable=False),
        sa.Column("score_disclaimer", sa.Text(), nullable=False),
        sa.Column("sub_scores", JSONBType, nullable=False),
        sa.Column("matching_skills", JSONBType, nullable=False),
        sa.Column("missing_mandatory_skills", JSONBType, nullable=False),
        sa.Column("missing_preferred_skills", JSONBType, nullable=False),
        sa.Column("weak_sections", JSONBType, nullable=False),
        sa.Column("missing_information", JSONBType, nullable=False),
        sa.Column("recommendations", JSONBType, nullable=False),
        sa.Column("readability_warnings", JSONBType, nullable=False),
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
        sa.CheckConstraint(
            "compatibility_score >= 0 AND compatibility_score <= 100",
            name="ck_resume_analyses_score_range",
        ),
        sa.ForeignKeyConstraint(["document_id"], ["uploaded_documents.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(
            ["resume_version_id"],
            ["resume_versions.id"],
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(["target_job_id"], ["target_jobs.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_resume_analyses_user_id"),
        "resume_analyses",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_resume_analyses_user_created",
        "resume_analyses",
        ["user_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_resume_analyses_user_created", table_name="resume_analyses")
    op.drop_index(op.f("ix_resume_analyses_user_id"), table_name="resume_analyses")
    op.drop_table("resume_analyses")

    op.drop_index(op.f("ix_resume_versions_resume_id"), table_name="resume_versions")
    op.drop_table("resume_versions")

    op.drop_index("ix_resumes_user_created", table_name="resumes")
    op.drop_index(op.f("ix_resumes_user_id"), table_name="resumes")
    op.drop_table("resumes")
