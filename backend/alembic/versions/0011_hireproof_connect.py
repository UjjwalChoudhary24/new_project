"""Add HireProof Connect networking, feed, messaging, notifications & moderation tables.

Revision ID: 0011_hireproof_connect
Revises: 0010_hireproof_matchai
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0011_hireproof_connect"
down_revision: str | None = "0010_hireproof_matchai"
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
        "connect_preferences",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("is_discoverable", sa.Boolean(), nullable=False),
        sa.Column("allow_connection_requests", sa.Boolean(), nullable=False),
        sa.Column("allow_messages_from", sa.String(length=32), nullable=False),
        sa.Column("notify_connections", sa.Boolean(), nullable=False),
        sa.Column("notify_follows", sa.Boolean(), nullable=False),
        sa.Column("notify_engagement", sa.Boolean(), nullable=False),
        sa.Column("notify_messages", sa.Boolean(), nullable=False),
        *_ts(),
        sa.CheckConstraint(
            "allow_messages_from IN ('connections_only', 'connections_and_recruiters')",
            name="ck_connect_prefs_msg_policy",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_connect_preferences_user_id"), "connect_preferences", ["user_id"], unique=True
    )

    op.create_table(
        "user_blocks",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("blocker_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("blocked_id", sa.Uuid(as_uuid=True), nullable=False),
        *_ts(),
        sa.CheckConstraint("blocker_id <> blocked_id", name="ck_user_blocks_not_self"),
        sa.ForeignKeyConstraint(["blocked_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["blocker_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("blocker_id", "blocked_id", name="uq_user_blocks_pair"),
    )
    op.create_index(op.f("ix_user_blocks_blocked_id"), "user_blocks", ["blocked_id"])
    op.create_index(op.f("ix_user_blocks_blocker_id"), "user_blocks", ["blocker_id"])

    op.create_table(
        "follows",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("follower_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("target_type", sa.String(length=16), nullable=False),
        sa.Column("target_user_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("target_company_id", sa.Uuid(as_uuid=True), nullable=True),
        *_ts(),
        sa.CheckConstraint("target_type IN ('user', 'company')", name="ck_follows_target_type"),
        sa.ForeignKeyConstraint(["follower_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_company_id"], ["company_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("follower_id", "target_company_id", name="uq_follows_follower_company"),
        sa.UniqueConstraint("follower_id", "target_user_id", name="uq_follows_follower_user"),
    )
    op.create_index(op.f("ix_follows_follower_id"), "follows", ["follower_id"])
    op.create_index("ix_follows_target_company", "follows", ["target_company_id"])
    op.create_index("ix_follows_target_user", "follows", ["target_user_id"])

    op.create_table(
        "connection_requests",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("sender_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("receiver_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("note", sa.String(length=300), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        *_ts(),
        sa.CheckConstraint("sender_id <> receiver_id", name="ck_conn_req_not_self"),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected', 'cancelled')",
            name="ck_conn_req_status",
        ),
        sa.ForeignKeyConstraint(["receiver_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sender_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_conn_req_receiver_status", "connection_requests", ["receiver_id", "status"])
    op.create_index("ix_conn_req_sender_status", "connection_requests", ["sender_id", "status"])

    op.create_table(
        "connections",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_low_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_high_id", sa.Uuid(as_uuid=True), nullable=False),
        *_ts(),
        sa.CheckConstraint("user_low_id <> user_high_id", name="ck_connections_not_self"),
        sa.ForeignKeyConstraint(["user_high_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_low_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_low_id", "user_high_id", name="uq_connections_pair"),
    )
    op.create_index(op.f("ix_connections_user_high_id"), "connections", ["user_high_id"])
    op.create_index(op.f("ix_connections_user_low_id"), "connections", ["user_low_id"])

    op.create_table(
        "posts",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("author_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("post_type", sa.String(length=24), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("link_url", sa.Text(), nullable=True),
        sa.Column("link_label", sa.String(length=120), nullable=True),
        sa.Column("shared_post_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("visibility", sa.String(length=20), nullable=False),
        sa.Column("is_hidden", sa.Boolean(), nullable=False),
        *_ts(),
        sa.CheckConstraint(
            "post_type IN ('update', 'project', 'certification', 'achievement', "
            "'portfolio', 'milestone', 'learning')",
            name="ck_posts_type",
        ),
        sa.CheckConstraint("visibility IN ('public', 'connections')", name="ck_posts_visibility"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["shared_post_id"], ["posts.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_posts_author_id"), "posts", ["author_id"])
    op.create_index("ix_posts_created_at", "posts", ["created_at"])

    op.create_table(
        "post_reactions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("post_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("reaction_type", sa.String(length=20), nullable=False),
        *_ts(),
        sa.CheckConstraint(
            "reaction_type IN ('like', 'celebrate', 'insightful', 'support')",
            name="ck_post_reactions_type",
        ),
        sa.ForeignKeyConstraint(["post_id"], ["posts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("post_id", "user_id", name="uq_post_reactions_post_user"),
    )
    op.create_index(op.f("ix_post_reactions_post_id"), "post_reactions", ["post_id"])
    op.create_index(op.f("ix_post_reactions_user_id"), "post_reactions", ["user_id"])

    op.create_table(
        "post_comments",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("post_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("author_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("is_hidden", sa.Boolean(), nullable=False),
        *_ts(),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["post_id"], ["posts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_post_comments_author_id"), "post_comments", ["author_id"])
    op.create_index(op.f("ix_post_comments_post_id"), "post_comments", ["post_id"])

    op.create_table(
        "conversations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("is_request", sa.Boolean(), nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "conversation_members",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("conversation_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("last_read_at", sa.DateTime(timezone=True), nullable=True),
        *_ts(),
        sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("conversation_id", "user_id", name="uq_conv_members_pair"),
    )
    op.create_index(
        op.f("ix_conversation_members_conversation_id"), "conversation_members", ["conversation_id"]
    )
    op.create_index(op.f("ix_conversation_members_user_id"), "conversation_members", ["user_id"])

    op.create_table(
        "messages",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("conversation_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("sender_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("message_type", sa.String(length=24), nullable=False),
        *_ts(),
        sa.CheckConstraint(
            "message_type IN ('text', 'interview_invitation')", name="ck_messages_type"
        ),
        sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sender_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_messages_conv_created", "messages", ["conversation_id", "created_at"])

    op.create_table(
        "notifications",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("actor_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("notif_type", sa.String(length=40), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("body", sa.String(length=300), nullable=False),
        sa.Column("target_href", sa.String(length=255), nullable=True),
        sa.Column("is_read", sa.Boolean(), nullable=False),
        *_ts(),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_notifications_user_id"), "notifications", ["user_id"])
    op.create_index("ix_notifications_user_read", "notifications", ["user_id", "is_read"])

    op.create_table(
        "moderation_reports",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("reporter_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("target_type", sa.String(length=20), nullable=False),
        sa.Column("target_id", sa.String(length=120), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("resolution_note", sa.String(length=500), nullable=True),
        *_ts(),
        sa.CheckConstraint(
            "target_type IN ('post', 'comment', 'user', 'message')",
            name="ck_mod_reports_target_type",
        ),
        sa.CheckConstraint(
            "status IN ('open', 'reviewed', 'dismissed', 'action_taken')",
            name="ck_mod_reports_status",
        ),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_moderation_reports_reporter_id"), "moderation_reports", ["reporter_id"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_moderation_reports_reporter_id"), table_name="moderation_reports")
    op.drop_table("moderation_reports")
    op.drop_index("ix_notifications_user_read", table_name="notifications")
    op.drop_index(op.f("ix_notifications_user_id"), table_name="notifications")
    op.drop_table("notifications")
    op.drop_index("ix_messages_conv_created", table_name="messages")
    op.drop_table("messages")
    op.drop_index(op.f("ix_conversation_members_user_id"), table_name="conversation_members")
    op.drop_index(
        op.f("ix_conversation_members_conversation_id"), table_name="conversation_members"
    )
    op.drop_table("conversation_members")
    op.drop_table("conversations")
    op.drop_index(op.f("ix_post_comments_post_id"), table_name="post_comments")
    op.drop_index(op.f("ix_post_comments_author_id"), table_name="post_comments")
    op.drop_table("post_comments")
    op.drop_index(op.f("ix_post_reactions_user_id"), table_name="post_reactions")
    op.drop_index(op.f("ix_post_reactions_post_id"), table_name="post_reactions")
    op.drop_table("post_reactions")
    op.drop_index("ix_posts_created_at", table_name="posts")
    op.drop_index(op.f("ix_posts_author_id"), table_name="posts")
    op.drop_table("posts")
    op.drop_index(op.f("ix_connections_user_low_id"), table_name="connections")
    op.drop_index(op.f("ix_connections_user_high_id"), table_name="connections")
    op.drop_table("connections")
    op.drop_index("ix_conn_req_sender_status", table_name="connection_requests")
    op.drop_index("ix_conn_req_receiver_status", table_name="connection_requests")
    op.drop_table("connection_requests")
    op.drop_index("ix_follows_target_user", table_name="follows")
    op.drop_index("ix_follows_target_company", table_name="follows")
    op.drop_index(op.f("ix_follows_follower_id"), table_name="follows")
    op.drop_table("follows")
    op.drop_index(op.f("ix_user_blocks_blocker_id"), table_name="user_blocks")
    op.drop_index(op.f("ix_user_blocks_blocked_id"), table_name="user_blocks")
    op.drop_table("user_blocks")
    op.drop_index(op.f("ix_connect_preferences_user_id"), table_name="connect_preferences")
    op.drop_table("connect_preferences")
