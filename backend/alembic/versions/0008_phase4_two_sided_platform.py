"""Phase 4 migration: two-sided recruiter, company, consent & access grant tables.

Revision ID: 0008_phase4_two_sided_platform
Revises: 0007_phase3_intelligence_ats
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0008_phase4_two_sided_platform"
down_revision: str | None = "0007_phase3_intelligence_ats"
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
        "company_profiles",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("domain", sa.String(length=200), nullable=True),
        sa.Column("industry", sa.String(length=120), nullable=True),
        sa.Column("size_band", sa.String(length=60), nullable=True),
        sa.Column("is_verified", sa.Boolean(), nullable=False),
        *_ts_cols(),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "recruiter_profiles",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("company_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("job_title", sa.String(length=150), nullable=True),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["company_id"], ["company_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_recruiter_profiles_user_id"),
        "recruiter_profiles",
        ["user_id"],
        unique=True,
    )
    op.create_index(
        op.f("ix_recruiter_profiles_company_id"),
        "recruiter_profiles",
        ["company_id"],
        unique=False,
    )

    op.create_table(
        "recruiter_job_postings",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recruiter_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("company_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("mandatory_skills", JSONBType, nullable=False),
        sa.Column("preferred_skills", JSONBType, nullable=False),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["company_id"], ["company_profiles.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["recruiter_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_recruiter_job_postings_recruiter_user_id"),
        "recruiter_job_postings",
        ["recruiter_user_id"],
        unique=False,
    )

    op.create_table(
        "candidate_consent_records",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("action", sa.String(length=32), nullable=False),
        sa.Column("scope_json", JSONBType, nullable=False),
        sa.Column("granted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_candidate_consent_records_candidate_user_id"),
        "candidate_consent_records",
        ["candidate_user_id"],
        unique=False,
    )

    op.create_table(
        "recruiter_access_grants",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recruiter_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("report_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("allowed_sections", JSONBType, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        *_ts_cols(),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recruiter_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["report_id"],
            ["candidate_intelligence_reports.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_recruiter_access_grants_candidate_user_id"),
        "recruiter_access_grants",
        ["candidate_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_recruiter_access_grants_recruiter_user_id"),
        "recruiter_access_grants",
        ["recruiter_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_recruiter_access_grants_report_id"),
        "recruiter_access_grants",
        ["report_id"],
        unique=False,
    )
    op.create_index(
        "ix_recruiter_grants_recruiter_active",
        "recruiter_access_grants",
        ["recruiter_user_id", "revoked_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_recruiter_grants_recruiter_active", table_name="recruiter_access_grants")
    op.drop_index(
        op.f("ix_recruiter_access_grants_report_id"),
        table_name="recruiter_access_grants",
    )
    op.drop_index(
        op.f("ix_recruiter_access_grants_recruiter_user_id"),
        table_name="recruiter_access_grants",
    )
    op.drop_index(
        op.f("ix_recruiter_access_grants_candidate_user_id"),
        table_name="recruiter_access_grants",
    )
    op.drop_table("recruiter_access_grants")

    op.drop_index(
        op.f("ix_candidate_consent_records_candidate_user_id"),
        table_name="candidate_consent_records",
    )
    op.drop_table("candidate_consent_records")

    op.drop_index(
        op.f("ix_recruiter_job_postings_recruiter_user_id"),
        table_name="recruiter_job_postings",
    )
    op.drop_table("recruiter_job_postings")

    op.drop_index(op.f("ix_recruiter_profiles_company_id"), table_name="recruiter_profiles")
    op.drop_index(op.f("ix_recruiter_profiles_user_id"), table_name="recruiter_profiles")
    op.drop_table("recruiter_profiles")

    op.drop_table("company_profiles")
