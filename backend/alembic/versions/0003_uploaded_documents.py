"""Add uploaded_documents table for private document uploads and parsing metadata.

Revision ID: 0003_uploaded_documents
Revises: 0002_auth_refresh_tokens
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0003_uploaded_documents"
down_revision: str | None = "0002_auth_refresh_tokens"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONBType = sa.JSON().with_variant(JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "uploaded_documents",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("doc_type", sa.String(length=32), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("storage_key", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("sha256_hash", sa.String(length=64), nullable=False),
        sa.Column("extracted_text", sa.Text(), nullable=True),
        sa.Column("extraction_metadata", JSONBType, nullable=False),
        sa.Column("parse_status", sa.String(length=20), nullable=False),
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
            "doc_type IN ('resume', 'rejection_email', 'interview_feedback', "
            "'certificate', 'other')",
            name="ck_uploaded_documents_doc_type",
        ),
        sa.CheckConstraint(
            "parse_status IN ('pending', 'parsed', 'failed')",
            name="ck_uploaded_documents_parse_status",
        ),
        sa.CheckConstraint(
            "size_bytes > 0",
            name="ck_uploaded_documents_size_positive",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("storage_key"),
    )
    op.create_index(
        op.f("ix_uploaded_documents_user_id"),
        "uploaded_documents",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_uploaded_documents_sha256_hash"),
        "uploaded_documents",
        ["sha256_hash"],
        unique=False,
    )
    op.create_index(
        "ix_uploaded_documents_user_created",
        "uploaded_documents",
        ["user_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_uploaded_documents_user_created", table_name="uploaded_documents")
    op.drop_index(op.f("ix_uploaded_documents_sha256_hash"), table_name="uploaded_documents")
    op.drop_index(op.f("ix_uploaded_documents_user_id"), table_name="uploaded_documents")
    op.drop_table("uploaded_documents")
