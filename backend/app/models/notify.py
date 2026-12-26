"""HireProof Notify ORM models: OTP, verified contacts, preferences, delivery, marketing."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin


class VerifiedContact(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Unique verified email or mobile identity linked to exactly one User account."""

    __tablename__ = "verified_contacts"
    __table_args__ = (
        CheckConstraint("contact_type IN ('email', 'mobile')", name="ck_verified_contacts_type"),
        Index("ix_verified_contacts_user_type", "user_id", "contact_type"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    contact_type: Mapped[str] = mapped_column(String(16), nullable=False)
    contact_value: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class OTPChallenge(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Hashed one-time password challenge (plaintext OTP is NEVER stored or logged)."""

    __tablename__ = "otp_challenges"
    __table_args__ = (
        CheckConstraint("channel IN ('email', 'mobile')", name="ck_otp_channel"),
        CheckConstraint(
            "purpose IN ('login', 'verify_email', 'verify_mobile', 'link_email', 'link_mobile')",
            name="ck_otp_purpose",
        ),
        Index("ix_otp_dest_purpose_created", "destination", "purpose", "created_at"),
    )

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    destination: Mapped[str] = mapped_column(String(255), nullable=False)
    purpose: Mapped[str] = mapped_column(String(24), nullable=False)
    # HMAC-SHA256 hex digest using server SECRET_KEY — never plaintext OTP.
    otp_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    attempts: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)


class NotificationPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """User email & marketing preferences (marketing ALWAYS defaults to opt-out False)."""

    __tablename__ = "notification_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    # Transactional / security
    security_alerts: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    account_verification: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    application_updates: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    interview_updates: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Optional activity emails
    job_recommendations: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    company_updates: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    connection_activity: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    weekly_digest: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    career_suggestions: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Marketing (explicit separate opt-in — default False)
    marketing_product_news: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    marketing_promotions: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    marketing_newsletters: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class MarketingConsent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Immutable auditable record of explicit marketing opt-in / opt-out."""

    __tablename__ = "marketing_consents"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    consented: Mapped[bool] = mapped_column(Boolean, nullable=False)
    source: Mapped[str] = mapped_column(String(64), default="settings_page", nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)


class EmailUnsubscribeRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Global marketing suppression list honored immediately on every campaign send."""

    __tablename__ = "email_unsubscribe_records"

    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    unsubscribed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class EmailDeliveryLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Idempotent email delivery status log (zero API keys or OTPs stored)."""

    __tablename__ = "email_delivery_logs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('queued', 'sent', 'failed', 'bounced', 'suppressed')",
            name="ck_email_delivery_status",
        ),
        Index("ix_email_delivery_status_created", "status", "created_at"),
    )

    idempotency_key: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    recipient_email: Mapped[str] = mapped_column(String(255), nullable=False)
    template_key: Mapped[str] = mapped_column(String(64), nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="transactional", nullable=False)
    provider: Mapped[str] = mapped_column(String(32), default="none", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="queued", nullable=False)
    attempts: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    error_summary: Mapped[str | None] = mapped_column(String(300), nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class EmailTemplate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Reusable branded HTML + plain-text email templates managed by Admin."""

    __tablename__ = "email_templates"

    template_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="transactional", nullable=False)
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    html_body: Mapped[str] = mapped_column(Text, nullable=False)
    text_body: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class EmailCampaign(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Admin promotional/announcement campaign (only targets opted-in, non-unsubscribed users)."""

    __tablename__ = "email_campaigns"
    __table_args__ = (
        CheckConstraint(
            "status IN ('draft', 'scheduled', 'active', 'paused', 'completed', 'cancelled')",
            name="ck_email_campaigns_status",
        ),
    )

    name: Mapped[str] = mapped_column(String(160), nullable=False)
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    template_key: Mapped[str] = mapped_column(String(64), default="product_announcement")
    body_html: Mapped[str] = mapped_column(Text, default="", nullable=False)
    body_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="marketing", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
