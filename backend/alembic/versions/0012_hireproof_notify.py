"""Add HireProof Notify OTP, verified contacts, preferences, delivery & marketing tables.

Revision ID: 0012_hireproof_notify
Revises: 0011_hireproof_connect
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0012_hireproof_notify"
down_revision: str | None = "0011_hireproof_connect"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _ts() -> list[sa.Column]:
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
        "verified_contacts",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("contact_type", sa.String(length=16), nullable=False),
        sa.Column("contact_value", sa.String(length=255), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=False),
        *_ts(),
        sa.CheckConstraint("contact_type IN ('email', 'mobile')", name="ck_verified_contacts_type"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_verified_contacts_contact_value"),
        "verified_contacts",
        ["contact_value"],
        unique=True,
    )
    op.create_index(
        "ix_verified_contacts_user_type", "verified_contacts", ["user_id", "contact_type"]
    )

    op.create_table(
        "otp_challenges",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("channel", sa.String(length=16), nullable=False),
        sa.Column("destination", sa.String(length=255), nullable=False),
        sa.Column("purpose", sa.String(length=24), nullable=False),
        sa.Column("otp_hash", sa.String(length=64), nullable=False),
        sa.Column("attempts", sa.SmallInteger(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        *_ts(),
        sa.CheckConstraint("channel IN ('email', 'mobile')", name="ck_otp_channel"),
        sa.CheckConstraint(
            "purpose IN ('login', 'verify_email', 'verify_mobile', 'link_email', 'link_mobile')",
            name="ck_otp_purpose",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_otp_challenges_user_id"), "otp_challenges", ["user_id"])
    op.create_index(
        "ix_otp_dest_purpose_created",
        "otp_challenges",
        ["destination", "purpose", "created_at"],
    )

    op.create_table(
        "notification_preferences",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("security_alerts", sa.Boolean(), nullable=False),
        sa.Column("account_verification", sa.Boolean(), nullable=False),
        sa.Column("application_updates", sa.Boolean(), nullable=False),
        sa.Column("interview_updates", sa.Boolean(), nullable=False),
        sa.Column("job_recommendations", sa.Boolean(), nullable=False),
        sa.Column("company_updates", sa.Boolean(), nullable=False),
        sa.Column("connection_activity", sa.Boolean(), nullable=False),
        sa.Column("weekly_digest", sa.Boolean(), nullable=False),
        sa.Column("career_suggestions", sa.Boolean(), nullable=False),
        sa.Column("marketing_product_news", sa.Boolean(), nullable=False),
        sa.Column("marketing_promotions", sa.Boolean(), nullable=False),
        sa.Column("marketing_newsletters", sa.Boolean(), nullable=False),
        *_ts(),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_notification_preferences_user_id"),
        "notification_preferences",
        ["user_id"],
        unique=True,
    )

    op.create_table(
        "marketing_consents",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("consented", sa.Boolean(), nullable=False),
        sa.Column("source", sa.String(length=64), nullable=False),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        *_ts(),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_marketing_consents_user_id"), "marketing_consents", ["user_id"])

    op.create_table(
        "email_unsubscribe_records",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("unsubscribed_at", sa.DateTime(timezone=True), nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_email_unsubscribe_records_email"),
        "email_unsubscribe_records",
        ["email"],
        unique=True,
    )

    op.create_table(
        "email_delivery_logs",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("idempotency_key", sa.String(length=120), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("recipient_email", sa.String(length=255), nullable=False),
        sa.Column("template_key", sa.String(length=64), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("attempts", sa.SmallInteger(), nullable=False),
        sa.Column("error_summary", sa.String(length=300), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        *_ts(),
        sa.CheckConstraint(
            "status IN ('queued', 'sent', 'failed', 'bounced', 'suppressed')",
            name="ck_email_delivery_status",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index(
        op.f("ix_email_delivery_logs_user_id"), "email_delivery_logs", ["user_id"]
    )
    op.create_index(
        "ix_email_delivery_status_created", "email_delivery_logs", ["status", "created_at"]
    )

    op.create_table(
        "email_templates",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("template_key", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("subject", sa.String(length=200), nullable=False),
        sa.Column("html_body", sa.Text(), nullable=False),
        sa.Column("text_body", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_email_templates_template_key"),
        "email_templates",
        ["template_key"],
        unique=True,
    )

    op.create_table(
        "email_campaigns",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("subject", sa.String(length=200), nullable=False),
        sa.Column("template_key", sa.String(length=64), nullable=False),
        sa.Column("body_html", sa.Text(), nullable=False),
        sa.Column("body_text", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sent_count", sa.Integer(), nullable=False),
        *_ts(),
        sa.CheckConstraint(
            "status IN ('draft', 'scheduled', 'active', 'paused', 'completed')",
            name="ck_email_campaigns_status",
        ),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("email_campaigns")
    op.drop_index(op.f("ix_email_templates_template_key"), table_name="email_templates")
    op.drop_table("email_templates")
    op.drop_index("ix_email_delivery_status_created", table_name="email_delivery_logs")
    op.drop_index(op.f("ix_email_delivery_logs_user_id"), table_name="email_delivery_logs")
    op.drop_table("email_delivery_logs")
    op.drop_index(
        op.f("ix_email_unsubscribe_records_email"), table_name="email_unsubscribe_records"
    )
    op.drop_table("email_unsubscribe_records")
    op.drop_index(op.f("ix_marketing_consents_user_id"), table_name="marketing_consents")
    op.drop_table("marketing_consents")
    op.drop_index(
        op.f("ix_notification_preferences_user_id"), table_name="notification_preferences"
    )
    op.drop_table("notification_preferences")
    op.drop_index("ix_otp_dest_purpose_created", table_name="otp_challenges")
    op.drop_index(op.f("ix_otp_challenges_user_id"), table_name="otp_challenges")
    op.drop_table("otp_challenges")
    op.drop_index("ix_verified_contacts_user_type", table_name="verified_contacts")
    op.drop_index(op.f("ix_verified_contacts_contact_value"), table_name="verified_contacts")
    op.drop_table("verified_contacts")
