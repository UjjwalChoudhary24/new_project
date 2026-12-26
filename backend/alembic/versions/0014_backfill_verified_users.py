"""Backfill email_verified_at for existing accounts created before mandatory OTP signup.

Revision ID: 0014_backfill_verified_users
Revises: 0013_notify_campaign_cancel
Create Date: 2026-12-26

Notes:
- `users.email_verified_at` already exists from migration 0012_hireproof_notify.
- This migration marks pre-existing users as verified using their `created_at` timestamp
  so existing candidate, recruiter, and owner admin accounts are NOT locked out or forced
  to re-register when mandatory registration email verification is enabled.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0014_backfill_verified_users"
down_revision: str | None = "0013_notify_campaign_cancel"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL"
        )
    )


def downgrade() -> None:
    # Intentionally non-destructive: do not clear verification state on rollback.
    pass
