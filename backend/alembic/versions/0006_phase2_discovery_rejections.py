"""Phase 2 migration: job_sources, job_listings, saved_jobs, job_matches, rejection_analyses.

Revision ID: 0006_phase2_discovery_rejections
Revises: 0005_resumes_and_analyses
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0006_phase2_discovery_rejections"
down_revision: str | None = "0005_resumes_and_analyses"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "job_sources",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("source_type", sa.String(length=32), nullable=False),
        sa.Column("base_url", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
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
            "source_type IN ('official_api', 'public_board_api', 'manual_submission')",
            name="ck_job_sources_type",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_job_sources_slug"), "job_sources", ["slug"], unique=True)

    op.create_table(
        "job_listings",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("source_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("external_id", sa.String(length=255), nullable=False),
        sa.Column("title", sa.String(length=250), nullable=False),
        sa.Column("company_name", sa.String(length=200), nullable=False),
        sa.Column("location", sa.String(length=200), nullable=True),
        sa.Column("work_mode", sa.String(length=60), nullable=True),
        sa.Column("salary_text", sa.String(length=150), nullable=True),
        sa.Column("apply_url", sa.Text(), nullable=False),
        sa.Column("raw_description", sa.Text(), nullable=True),
        sa.Column("extracted_skills", JSONBType, nullable=False),
        sa.Column("posted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submitted_by_user_id", sa.Uuid(as_uuid=True), nullable=True),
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
        sa.ForeignKeyConstraint(["source_id"], ["job_sources.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["submitted_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("source_id", "external_id", name="uq_job_listings_source_external"),
    )
    op.create_index(op.f("ix_job_listings_source_id"), "job_listings", ["source_id"], unique=False)
    op.create_index(
        "ix_job_listings_title_company",
        "job_listings",
        ["title", "company_name"],
        unique=False,
    )

    op.create_table(
        "saved_jobs",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("job_listing_id", sa.Uuid(as_uuid=True), nullable=False),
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
        sa.ForeignKeyConstraint(["job_listing_id"], ["job_listings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "job_listing_id", name="uq_saved_jobs_user_listing"),
    )
    op.create_index(op.f("ix_saved_jobs_user_id"), "saved_jobs", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_saved_jobs_job_listing_id"),
        "saved_jobs",
        ["job_listing_id"],
        unique=False,
    )

    op.create_table(
        "job_matches",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("job_listing_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("matching_skills", JSONBType, nullable=False),
        sa.Column("missing_mandatory_skills", JSONBType, nullable=False),
        sa.Column("missing_preferred_skills", JSONBType, nullable=False),
        sa.Column("suitability_summary", sa.Text(), nullable=False),
        sa.Column("profile_snapshot_hash", sa.String(length=64), nullable=False),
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
        sa.ForeignKeyConstraint(["job_listing_id"], ["job_listings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_job_matches_user_id"), "job_matches", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_job_matches_job_listing_id"),
        "job_matches",
        ["job_listing_id"],
        unique=False,
    )
    op.create_index(
        "ix_job_matches_user_listing",
        "job_matches",
        ["user_id", "job_listing_id"],
        unique=False,
    )

    op.create_table(
        "rejection_analyses",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("company_name", sa.String(length=200), nullable=True),
        sa.Column("job_role", sa.String(length=200), nullable=True),
        sa.Column("raw_email_text", sa.Text(), nullable=False),
        sa.Column("determination_status", sa.String(length=32), nullable=False),
        sa.Column("confirmed_reasons", JSONBType, nullable=False),
        sa.Column("possible_reasons", JSONBType, nullable=False),
        sa.Column("recommendations", JSONBType, nullable=False),
        sa.Column("confidence_note", sa.Text(), nullable=False),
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
            "determination_status IN ('confirmed_reasons_found', "
            "'possible_only', 'insufficient_evidence')",
            name="ck_rejection_analyses_status",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_rejection_analyses_user_id"),
        "rejection_analyses",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_rejection_analyses_user_created",
        "rejection_analyses",
        ["user_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_rejection_analyses_user_created", table_name="rejection_analyses")
    op.drop_index(op.f("ix_rejection_analyses_user_id"), table_name="rejection_analyses")
    op.drop_table("rejection_analyses")

    op.drop_index("ix_job_matches_user_listing", table_name="job_matches")
    op.drop_index(op.f("ix_job_matches_job_listing_id"), table_name="job_matches")
    op.drop_index(op.f("ix_job_matches_user_id"), table_name="job_matches")
    op.drop_table("job_matches")

    op.drop_index(op.f("ix_saved_jobs_job_listing_id"), table_name="saved_jobs")
    op.drop_index(op.f("ix_saved_jobs_user_id"), table_name="saved_jobs")
    op.drop_table("saved_jobs")

    op.drop_index("ix_job_listings_title_company", table_name="job_listings")
    op.drop_index(op.f("ix_job_listings_source_id"), table_name="job_listings")
    op.drop_table("job_listings")

    op.drop_index(op.f("ix_job_sources_slug"), table_name="job_sources")
    op.drop_table("job_sources")
