"""HireProof Connect ORM models: follows, connections, feed, messaging, notifications & mod."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin


class ConnectPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Per-user discoverability, messaging, and notification preferences."""

    __tablename__ = "connect_preferences"
    __table_args__ = (
        CheckConstraint(
            "allow_messages_from IN ('connections_only', 'connections_and_recruiters')",
            name="ck_connect_prefs_msg_policy",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    is_discoverable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allow_connection_requests: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allow_messages_from: Mapped[str] = mapped_column(
        String(32), default="connections_and_recruiters", nullable=False
    )
    notify_connections: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notify_follows: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notify_engagement: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notify_messages: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class UserBlock(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Blocking relation preventing either user from following, connecting, or messaging."""

    __tablename__ = "user_blocks"
    __table_args__ = (
        UniqueConstraint("blocker_id", "blocked_id", name="uq_user_blocks_pair"),
        CheckConstraint("blocker_id <> blocked_id", name="ck_user_blocks_not_self"),
    )

    blocker_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    blocked_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


class Follow(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Follow relationship targeting either a discoverable user or a company profile."""

    __tablename__ = "follows"
    __table_args__ = (
        CheckConstraint("target_type IN ('user', 'company')", name="ck_follows_target_type"),
        UniqueConstraint("follower_id", "target_user_id", name="uq_follows_follower_user"),
        UniqueConstraint("follower_id", "target_company_id", name="uq_follows_follower_company"),
        Index("ix_follows_target_user", "target_user_id"),
        Index("ix_follows_target_company", "target_company_id"),
    )

    follower_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_type: Mapped[str] = mapped_column(String(16), nullable=False)
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
    )
    target_company_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("company_profiles.id", ondelete="CASCADE"),
        nullable=True,
    )


class ConnectionRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Stateful professional connection request between two individual accounts."""

    __tablename__ = "connection_requests"
    __table_args__ = (
        CheckConstraint("sender_id <> receiver_id", name="ck_conn_req_not_self"),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected', 'cancelled')",
            name="ck_conn_req_status",
        ),
        Index("ix_conn_req_receiver_status", "receiver_id", "status"),
        Index("ix_conn_req_sender_status", "sender_id", "status"),
    )

    sender_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    receiver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Connection(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Canonical undirected professional connection (user_low_id < user_high_id)."""

    __tablename__ = "connections"
    __table_args__ = (
        UniqueConstraint("user_low_id", "user_high_id", name="uq_connections_pair"),
        CheckConstraint("user_low_id <> user_high_id", name="ck_connections_not_self"),
    )

    user_low_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_high_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


class Post(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Public or connections-only professional update published intentionally by a user."""

    __tablename__ = "posts"
    __table_args__ = (
        CheckConstraint(
            "post_type IN ('update', 'project', 'certification', 'achievement', "
            "'portfolio', 'milestone', 'learning')",
            name="ck_posts_type",
        ),
        CheckConstraint("visibility IN ('public', 'connections')", name="ck_posts_visibility"),
        Index("ix_posts_created_at", "created_at"),
    )

    author_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    post_type: Mapped[str] = mapped_column(String(24), default="update", nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    link_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    link_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    shared_post_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("posts.id", ondelete="SET NULL"),
        nullable=True,
    )
    visibility: Mapped[str] = mapped_column(String(20), default="public", nullable=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class PostReaction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Single reaction per user per post."""

    __tablename__ = "post_reactions"
    __table_args__ = (
        UniqueConstraint("post_id", "user_id", name="uq_post_reactions_post_user"),
        CheckConstraint(
            "reaction_type IN ('like', 'celebrate', 'insightful', 'support')",
            name="ck_post_reactions_type",
        ),
    )

    post_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("posts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reaction_type: Mapped[str] = mapped_column(String(20), default="like", nullable=False)


class PostComment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Comment on a professional update."""

    __tablename__ = "post_comments"

    post_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("posts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Conversation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Private direct message thread strictly visible to members."""

    __tablename__ = "conversations"

    is_request: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ConversationMember(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Membership linking a User to a Conversation with read cursor."""

    __tablename__ = "conversation_members"
    __table_args__ = (
        UniqueConstraint("conversation_id", "user_id", name="uq_conv_members_pair"),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    last_read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Message(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Direct message or recruiter interview invitation inside a Conversation."""

    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint(
            "message_type IN ('text', 'interview_invitation')",
            name="ck_messages_type",
        ),
        Index("ix_messages_conv_created", "conversation_id", "created_at"),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    sender_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    message_type: Mapped[str] = mapped_column(String(24), default="text", nullable=False)


class Notification(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """In-app notification record for social and hiring events."""

    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_read", "user_id", "is_read"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    notif_type: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    target_href: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ModerationReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Abuse/spam report queued strictly for Admin moderation."""

    __tablename__ = "moderation_reports"
    __table_args__ = (
        CheckConstraint(
            "target_type IN ('post', 'comment', 'user', 'message')",
            name="ck_mod_reports_target_type",
        ),
        CheckConstraint(
            "status IN ('open', 'reviewed', 'dismissed', 'action_taken')",
            name="ck_mod_reports_status",
        ),
    )

    reporter_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_type: Mapped[str] = mapped_column(String(20), nullable=False)
    target_id: Mapped[str] = mapped_column(String(120), nullable=False)
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="open", nullable=False)
    resolution_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
