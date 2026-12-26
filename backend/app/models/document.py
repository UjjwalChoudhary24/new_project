"""Private uploaded document ORM model (resumes, emails, feedback, certificates)."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import JSONBType, TimestampMixin, UUIDPrimaryKeyMixin


class UploadedDocument(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Metadata and parsed text for a user-owned private document."""

    __tablename__ = "uploaded_documents"
    __table_args__ = (
        CheckConstraint(
            "doc_type IN ('resume', 'rejection_email', 'interview_feedback', "
            "'certificate', 'other')",
            name="ck_uploaded_documents_doc_type",
        ),
        CheckConstraint(
            "parse_status IN ('pending', 'parsed', 'failed')",
            name="ck_uploaded_documents_parse_status",
        ),
        CheckConstraint(
            "size_bytes > 0",
            name="ck_uploaded_documents_size_positive",
        ),
        Index("ix_uploaded_documents_user_created", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    doc_type: Mapped[str] = mapped_column(String(32), default="resume", nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    # Internal UUID storage key — never exposed in API responses.
    storage_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    extraction_metadata: Mapped[dict[str, Any]] = mapped_column(
        JSONBType,
        default=dict,
        nullable=False,
    )
    parse_status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
