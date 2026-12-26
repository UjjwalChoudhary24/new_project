"""Initial schema: users, candidate_profiles, skills, educations, experiences, projects, certs.

Revision ID: 0001_initial_profile_schema
Revises:
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0001_initial_profile_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("full_name", sa.String(length=150), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False),
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)

    op.create_table(
        "candidate_profiles",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("headline", sa.String(length=200), nullable=True),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("experience_level", sa.String(length=32), nullable=True),
        sa.Column("target_roles", JSONBType, nullable=False),
        sa.Column("location", sa.String(length=120), nullable=True),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("linkedin_url", sa.Text(), nullable=True),
        sa.Column("github_url", sa.Text(), nullable=True),
        sa.Column("portfolio_url", sa.Text(), nullable=True),
        sa.Column("completion_score", sa.SmallInteger(), nullable=False),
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
            "completion_score >= 0 AND completion_score <= 100",
            name="ck_candidate_profiles_completion_score_range",
        ),
        sa.CheckConstraint(
            "experience_level IS NULL OR experience_level IN "
            "('student', 'fresher', 'entry', 'mid', 'senior', 'career_switcher')",
            name="ck_candidate_profiles_experience_level",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_candidate_profiles_user_id"),
        "candidate_profiles",
        ["user_id"],
        unique=True,
    )
    op.create_index(
        "ix_candidate_profiles_experience_level",
        "candidate_profiles",
        ["experience_level"],
        unique=False,
    )

    op.create_table(
        "profile_skills",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("normalized_name", sa.String(length=100), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("proficiency", sa.String(length=20), nullable=True),
        sa.Column("years_experience", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("proof_status", sa.String(length=32), nullable=False),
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
            "category IN ('language', 'framework', 'tool', 'database', 'cloud', "
            "'ml_ai', 'soft_skill', 'domain', 'other')",
            name="ck_profile_skills_category",
        ),
        sa.CheckConstraint(
            "proficiency IS NULL OR proficiency IN ('beginner', 'intermediate', 'advanced')",
            name="ck_profile_skills_proficiency",
        ),
        sa.CheckConstraint(
            "proof_status IN ('claimed', 'evidence_linked', 'repo_analyzed', "
            "'assessed', 'verified')",
            name="ck_profile_skills_proof_status",
        ),
        sa.CheckConstraint(
            "years_experience IS NULL OR years_experience >= 0",
            name="ck_profile_skills_years_non_negative",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("profile_id", "normalized_name", name="uq_profile_skills_profile_norm"),
    )
    op.create_index(
        op.f("ix_profile_skills_profile_id"),
        "profile_skills",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_skills_normalized_name",
        "profile_skills",
        ["normalized_name"],
        unique=False,
    )

    op.create_table(
        "profile_educations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("institution", sa.String(length=200), nullable=False),
        sa.Column("degree", sa.String(length=150), nullable=False),
        sa.Column("field_of_study", sa.String(length=150), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("is_current", sa.Boolean(), nullable=False),
        sa.Column("grade_text", sa.String(length=50), nullable=True),
        sa.Column("coursework", JSONBType, nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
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
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_profile_educations_date_order",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_profile_educations_profile_id"),
        "profile_educations",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_educations_profile_order",
        "profile_educations",
        ["profile_id", "sort_order"],
        unique=False,
    )

    op.create_table(
        "profile_experiences",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("experience_type", sa.String(length=24), nullable=False),
        sa.Column("company", sa.String(length=200), nullable=False),
        sa.Column("role_title", sa.String(length=150), nullable=False),
        sa.Column("location", sa.String(length=120), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("is_current", sa.Boolean(), nullable=False),
        sa.Column("bullets", JSONBType, nullable=False),
        sa.Column("technologies", JSONBType, nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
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
            "experience_type IN ('internship', 'full_time', 'part_time', 'freelance', 'volunteer')",
            name="ck_profile_experiences_type",
        ),
        sa.CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_profile_experiences_date_order",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_profile_experiences_profile_id"),
        "profile_experiences",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_experiences_profile_order",
        "profile_experiences",
        ["profile_id", "sort_order"],
        unique=False,
    )

    op.create_table(
        "profile_projects",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("role", sa.String(length=100), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("bullets", JSONBType, nullable=False),
        sa.Column("tech_stack", JSONBType, nullable=False),
        sa.Column("repo_url", sa.Text(), nullable=True),
        sa.Column("live_url", sa.Text(), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False),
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
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_profile_projects_date_order",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_profile_projects_profile_id"),
        "profile_projects",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_projects_profile_order",
        "profile_projects",
        ["profile_id", "sort_order"],
        unique=False,
    )

    op.create_table(
        "profile_certifications",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("issuer", sa.String(length=200), nullable=True),
        sa.Column("issued_date", sa.Date(), nullable=True),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.Column("credential_id", sa.String(length=150), nullable=True),
        sa.Column("credential_url", sa.Text(), nullable=True),
        sa.Column("verification_status", sa.String(length=24), nullable=False),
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
            "verification_status IN ('self_reported', 'url_provided', 'verified')",
            name="ck_profile_certifications_verification_status",
        ),
        sa.CheckConstraint(
            "expiry_date IS NULL OR issued_date IS NULL OR expiry_date >= issued_date",
            name="ck_profile_certifications_date_order",
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_profile_certifications_profile_id"),
        "profile_certifications",
        ["profile_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_certifications_profile_issued",
        "profile_certifications",
        ["profile_id", "issued_date"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_profile_certifications_profile_issued", table_name="profile_certifications")
    op.drop_index(op.f("ix_profile_certifications_profile_id"), table_name="profile_certifications")
    op.drop_table("profile_certifications")

    op.drop_index("ix_profile_projects_profile_order", table_name="profile_projects")
    op.drop_index(op.f("ix_profile_projects_profile_id"), table_name="profile_projects")
    op.drop_table("profile_projects")

    op.drop_index("ix_profile_experiences_profile_order", table_name="profile_experiences")
    op.drop_index(op.f("ix_profile_experiences_profile_id"), table_name="profile_experiences")
    op.drop_table("profile_experiences")

    op.drop_index("ix_profile_educations_profile_order", table_name="profile_educations")
    op.drop_index(op.f("ix_profile_educations_profile_id"), table_name="profile_educations")
    op.drop_table("profile_educations")

    op.drop_index("ix_profile_skills_normalized_name", table_name="profile_skills")
    op.drop_index(op.f("ix_profile_skills_profile_id"), table_name="profile_skills")
    op.drop_table("profile_skills")

    op.drop_index("ix_candidate_profiles_experience_level", table_name="candidate_profiles")
    op.drop_index(op.f("ix_candidate_profiles_user_id"), table_name="candidate_profiles")
    op.drop_table("candidate_profiles")

    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.drop_table("users")
