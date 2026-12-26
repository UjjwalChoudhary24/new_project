"""Add campaign cancellation status and worker tracking timestamps.

Revision ID: 0013_notify_campaign_cancel
Revises: 0012_hireproof_notify
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0013_notify_campaign_cancel"
down_revision: str | None = "0012_hireproof_notify"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("email_campaigns") as batch_op:
        batch_op.add_column(sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.drop_constraint("ck_email_campaigns_status", type_="check")
        batch_op.create_check_constraint(
            "ck_email_campaigns_status",
            "status IN ('draft', 'scheduled', 'active', 'paused', 'completed', 'cancelled')",
        )


def downgrade() -> None:
    with op.batch_alter_table("email_campaigns") as batch_op:
        batch_op.drop_constraint("ck_email_campaigns_status", type_="check")
        batch_op.create_check_constraint(
            "ck_email_campaigns_status",
            "status IN ('draft', 'scheduled', 'active', 'paused', 'completed')",
        )
        batch_op.drop_column("cancelled_at")
        batch_op.drop_column("completed_at")
        batch_op.drop_column("last_run_at")
