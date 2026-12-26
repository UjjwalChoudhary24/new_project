"""HireProof Connect REST APIs: follows, connections, feed, messaging, notifications & mod.

Privacy & Safety Invariants:
- Public profiles & feeds NEVER expose email, phone, password hashes, or private resumes.
- Blocking prevents either party from following, connecting, commenting, reacting, or messaging.
- Direct messages are strictly restricted to conversation members (admin cannot read private DMs).
- Links are validated to http/https schemes only.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal
from urllib.parse import urlparse
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.rate_limit import SlidingWindowRateLimiter
from app.models.admin import AdminAuditLog
from app.models.connect import (
    Connection,
    ConnectionRequest,
    ConnectPreference,
    Conversation,
    ConversationMember,
    Follow,
    Message,
    ModerationReport,
    Notification,
    Post,
    PostComment,
    PostReaction,
    UserBlock,
)
from app.models.phase4 import CompanyProfile
from app.models.user import CandidateProfile, User
from app.services.notify_dispatcher import (
    enqueue_connection_accepted,
    enqueue_connection_request,
    enqueue_interview_invitation,
)
from app.services.profile_service import get_or_create_profile

router = APIRouter(prefix="/connect", tags=["HireProof Connect"])

follow_limiter = SlidingWindowRateLimiter(max_requests=40, window_seconds=60)
request_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
message_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60)
post_limiter = SlidingWindowRateLimiter(max_requests=20, window_seconds=60)


# --- Helpers ---
def _pair(a: UUID, b: UUID) -> tuple[UUID, UUID]:
    return (a, b) if str(a) < str(b) else (b, a)


def _validate_safe_url(url: str | None) -> str | None:
    if not url:
        return None
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise AppError(
            "Only valid http:// or https:// links are allowed.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        )
    return cleaned


async def _get_prefs(db: AsyncSession, user_id: UUID) -> ConnectPreference:
    prefs = (
        await db.execute(select(ConnectPreference).where(ConnectPreference.user_id == user_id))
    ).scalar_one_or_none()
    if prefs is None:
        prefs = ConnectPreference(user_id=user_id)
        db.add(prefs)
        await db.flush()
    return prefs


async def _is_blocked(db: AsyncSession, a: UUID, b: UUID) -> bool:
    row = (
        await db.execute(
            select(UserBlock.id).where(
                or_(
                    and_(UserBlock.blocker_id == a, UserBlock.blocked_id == b),
                    and_(UserBlock.blocker_id == b, UserBlock.blocked_id == a),
                )
            )
        )
    ).scalar_one_or_none()
    return row is not None


async def _are_connected(db: AsyncSession, a: UUID, b: UUID) -> bool:
    low, high = _pair(a, b)
    row = (
        await db.execute(
            select(Connection.id).where(
                Connection.user_low_id == low,
                Connection.user_high_id == high,
            )
        )
    ).scalar_one_or_none()
    return row is not None


async def _connected_user_ids(db: AsyncSession, user_id: UUID) -> set[UUID]:
    rows = (
        await db.execute(
            select(Connection).where(
                or_(Connection.user_low_id == user_id, Connection.user_high_id == user_id)
            )
        )
    ).scalars().all()
    return {r.user_high_id if r.user_low_id == user_id else r.user_low_id for r in rows}


async def _notify(
    db: AsyncSession,
    *,
    user_id: UUID,
    actor_id: UUID | None,
    notif_type: str,
    title: str,
    body: str = "",
    target_href: str | None = None,
) -> None:
    if actor_id and actor_id == user_id:
        return
    prefs = await _get_prefs(db, user_id)
    if notif_type.startswith("connection") and not prefs.notify_connections:
        return
    if notif_type == "follow" and not prefs.notify_follows:
        return
    if notif_type in {"reaction", "comment", "share"} and not prefs.notify_engagement:
        return
    if notif_type in {"message", "interview_invitation"} and not prefs.notify_messages:
        return
    db.add(
        Notification(
            user_id=user_id,
            actor_id=actor_id,
            notif_type=notif_type,
            title=title[:160],
            body=body[:300],
            target_href=target_href,
        )
    )


async def _public_user_card(db: AsyncSession, user: User) -> dict[str, Any]:
    """Return privacy-safe public profile summary (NO email, phone, or private docs)."""
    profile = (
        await db.execute(select(CandidateProfile).where(CandidateProfile.user_id == user.id))
    ).scalar_one_or_none()
    followers_count = int(
        (
            await db.execute(
                select(func.count()).select_from(Follow).where(Follow.target_user_id == user.id)
            )
        ).scalar_one()
        or 0
    )
    connections_count = len(await _connected_user_ids(db, user.id))
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "account_role": user.account_role,
        "headline": profile.headline if profile else None,
        "location": profile.location if profile else None,
        "portfolio_url": profile.portfolio_url if profile else None,
        "github_url": profile.github_url if profile else None,
        "followers_count": followers_count,
        "connections_count": connections_count,
    }


# --- Schemas ---
class PreferencesUpdateRequest(BaseModel):
    is_discoverable: bool | None = None
    allow_connection_requests: bool | None = None
    allow_messages_from: Literal["connections_only", "connections_and_recruiters"] | None = None
    notify_connections: bool | None = None
    notify_follows: bool | None = None
    notify_engagement: bool | None = None
    notify_messages: bool | None = None


class ConnectionRequestCreate(BaseModel):
    receiver_id: UUID
    note: str | None = Field(default=None, max_length=300)


class PostCreateRequest(BaseModel):
    post_type: Literal[
        "update", "project", "certification", "achievement", "portfolio", "milestone", "learning"
    ] = "update"
    body: str = Field(min_length=2, max_length=3000)
    link_url: str | None = Field(default=None, max_length=500)
    link_label: str | None = Field(default=None, max_length=120)
    visibility: Literal["public", "connections"] = "public"
    shared_post_id: UUID | None = None


class PostUpdateRequest(BaseModel):
    body: str = Field(min_length=2, max_length=3000)
    visibility: Literal["public", "connections"] | None = None


class ReactionRequest(BaseModel):
    reaction_type: Literal["like", "celebrate", "insightful", "support"] = "like"


class CommentRequest(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


class SendMessageRequest(BaseModel):
    recipient_id: UUID
    body: str = Field(min_length=1, max_length=2000)
    message_type: Literal["text", "interview_invitation"] = "text"


class ReportRequest(BaseModel):
    target_type: Literal["post", "comment", "user", "message"]
    target_id: str = Field(min_length=1, max_length=120)
    reason: str = Field(min_length=5, max_length=500)


class ModerationUpdateRequest(BaseModel):
    status: Literal["open", "reviewed", "dismissed", "action_taken"]
    hide_content: bool = False
    resolution_note: str | None = Field(default=None, max_length=500)


# --- Preferences & Blocking ---
@router.get("/preferences")
async def get_connect_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    p = await _get_prefs(db, current_user.id)
    await db.commit()
    return {
        "is_discoverable": p.is_discoverable,
        "allow_connection_requests": p.allow_connection_requests,
        "allow_messages_from": p.allow_messages_from,
        "notify_connections": p.notify_connections,
        "notify_follows": p.notify_follows,
        "notify_engagement": p.notify_engagement,
        "notify_messages": p.notify_messages,
    }


@router.put("/preferences")
async def update_connect_preferences(
    payload: PreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    p = await _get_prefs(db, current_user.id)
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(p, k, v)
    await db.commit()
    return {"status": "updated"}


@router.post("/blocks/{target_user_id}", status_code=status.HTTP_201_CREATED)
async def block_user(
    target_user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    if target_user_id == current_user.id:
        raise AppError("You cannot block yourself.", status_code=status.HTTP_400_BAD_REQUEST)
    exists = (
        await db.execute(
            select(UserBlock).where(
                UserBlock.blocker_id == current_user.id,
                UserBlock.blocked_id == target_user_id,
            )
        )
    ).scalar_one_or_none()
    if exists is None:
        db.add(UserBlock(blocker_id=current_user.id, blocked_id=target_user_id))
    # Sever follows & connection on block
    await db.execute(
        delete(Follow).where(
            or_(
                and_(
                    Follow.follower_id == current_user.id,
                    Follow.target_user_id == target_user_id,
                ),
                and_(
                    Follow.follower_id == target_user_id,
                    Follow.target_user_id == current_user.id,
                ),
            )
        )
    )
    low, high = _pair(current_user.id, target_user_id)
    await db.execute(
        delete(Connection).where(Connection.user_low_id == low, Connection.user_high_id == high)
    )
    await db.commit()
    return {"status": "blocked"}


@router.delete("/blocks/{target_user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unblock_user(
    target_user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await db.execute(
        delete(UserBlock).where(
            UserBlock.blocker_id == current_user.id,
            UserBlock.blocked_id == target_user_id,
        )
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Discovery & Public Profiles ---
@router.get("/discover/people")
async def discover_people(
    q: str | None = Query(default=None),
    role: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = (
        select(User)
        .where(
            User.id != current_user.id,
            User.is_active.is_(True),
            User.account_role.in_(["candidate", "recruiter"]),
        )
        .limit(limit)
    )
    if q:
        stmt = stmt.where(User.full_name.ilike(f"%{q.strip()}%"))
    if role in {"candidate", "recruiter"}:
        stmt = stmt.where(User.account_role == role)
    users = (await db.execute(stmt)).scalars().all()

    following_ids = set(
        (
            await db.execute(
                select(Follow.target_user_id).where(
                    Follow.follower_id == current_user.id, Follow.target_type == "user"
                )
            )
        ).scalars().all()
    )
    connected_ids = await _connected_user_ids(db, current_user.id)

    out: list[dict[str, Any]] = []
    for u in users:
        if await _is_blocked(db, current_user.id, u.id):
            continue
        prefs = await _get_prefs(db, u.id)
        if not prefs.is_discoverable:
            continue
        card = await _public_user_card(db, u)
        card["is_following"] = u.id in following_ids
        card["is_connected"] = u.id in connected_ids
        out.append(card)
    await db.commit()
    return out


@router.get("/discover/companies")
async def discover_companies(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    companies = (
        await db.execute(
            select(CompanyProfile).order_by(CompanyProfile.created_at.desc()).limit(50)
        )
    ).scalars().all()
    followed = set(
        (
            await db.execute(
                select(Follow.target_company_id).where(
                    Follow.follower_id == current_user.id, Follow.target_type == "company"
                )
            )
        ).scalars().all()
    )
    out = []
    for c in companies:
        cnt = int(
            (
                await db.execute(
                    select(func.count()).select_from(Follow).where(Follow.target_company_id == c.id)
                )
            ).scalar_one()
            or 0
        )
        out.append(
            {
                "id": str(c.id),
                "name": c.name,
                "industry": c.industry,
                "domain": c.domain,
                "is_verified": c.is_verified,
                "followers_count": cnt,
                "is_following": c.id in followed,
            }
        )
    return out


@router.get("/profile/{user_id}")
async def get_connect_profile(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    target = await db.get(User, user_id)
    if target is None or not target.is_active:
        raise AppError("Profile not found.", status_code=status.HTTP_404_NOT_FOUND)
    if target.id != current_user.id and await _is_blocked(db, current_user.id, target.id):
        raise AppError("Profile not available.", status_code=status.HTTP_404_NOT_FOUND)

    prefs = await _get_prefs(db, target.id)
    is_conn = target.id == current_user.id or await _are_connected(db, current_user.id, target.id)
    if target.id != current_user.id and not prefs.is_discoverable and not is_conn:
        raise AppError("This profile is private.", status_code=status.HTTP_403_FORBIDDEN)

    card = await _public_user_card(db, target)
    is_following = (
        await db.execute(
            select(Follow.id).where(
                Follow.follower_id == current_user.id, Follow.target_user_id == target.id
            )
        )
    ).scalar_one_or_none() is not None

    # Public projects & skills only (NO private resumes, email, phone)
    skills: list[str] = []
    projects: list[dict[str, Any]] = []
    if target.account_role == "candidate":
        prof = await get_or_create_profile(db, target.id)
        skills = [s.name for s in prof.skills[:20]]
        projects = [
            {"title": p.title, "description": p.description, "tech_stack": p.tech_stack or []}
            for p in prof.projects[:10]
        ]

    # Mutual connections
    my_conns = await _connected_user_ids(db, current_user.id)
    their_conns = await _connected_user_ids(db, target.id)
    mutual_count = len(my_conns & their_conns) if target.id != current_user.id else 0

    post_rows = (
        await db.execute(
            select(Post)
            .where(
                Post.author_id == target.id,
                Post.is_hidden.is_(False),
                or_(Post.visibility == "public", is_conn),
            )
            .order_by(Post.created_at.desc())
            .limit(20)
        )
    ).scalars().all()

    return {
        **card,
        "is_following": is_following,
        "is_connected": is_conn and target.id != current_user.id,
        "is_self": target.id == current_user.id,
        "can_message": (
            target.id != current_user.id
            and (
                is_conn
                or (
                    prefs.allow_messages_from == "connections_and_recruiters"
                    and current_user.account_role == "recruiter"
                )
            )
        ),
        "mutual_connections_count": mutual_count,
        "skills": skills,
        "projects": projects,
        "posts": [
            {
                "id": str(p.id),
                "post_type": p.post_type,
                "body": p.body,
                "link_url": p.link_url,
                "link_label": p.link_label,
                "created_at": p.created_at.isoformat(),
            }
            for p in post_rows
        ],
    }


# --- Follow System ---
@router.post("/follow/user/{target_user_id}", status_code=status.HTTP_201_CREATED)
async def follow_user(
    target_user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    follow_limiter.check(f"follow:{current_user.id}")
    if target_user_id == current_user.id:
        raise AppError("You cannot follow yourself.", status_code=status.HTTP_400_BAD_REQUEST)
    target = await db.get(User, target_user_id)
    if target is None or not target.is_active:
        raise AppError("User not found.", status_code=status.HTTP_404_NOT_FOUND)
    if await _is_blocked(db, current_user.id, target_user_id):
        raise AppError("Action not allowed.", status_code=status.HTTP_403_FORBIDDEN)

    existing = (
        await db.execute(
            select(Follow).where(
                Follow.follower_id == current_user.id,
                Follow.target_user_id == target_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise AppError("Already following this user.", status_code=status.HTTP_409_CONFLICT)

    db.add(
        Follow(
            follower_id=current_user.id,
            target_type="user",
            target_user_id=target_user_id,
        )
    )
    await _notify(
        db,
        user_id=target_user_id,
        actor_id=current_user.id,
        notif_type="follow",
        title=f"{current_user.full_name} started following you",
        target_href=f"/connect/profile/{current_user.id}",
    )
    await db.commit()
    return {"status": "following"}


@router.delete("/follow/user/{target_user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unfollow_user(
    target_user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await db.execute(
        delete(Follow).where(
            Follow.follower_id == current_user.id,
            Follow.target_user_id == target_user_id,
        )
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/follow/company/{company_id}", status_code=status.HTTP_201_CREATED)
async def follow_company(
    company_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    follow_limiter.check(f"follow:{current_user.id}")
    if await db.get(CompanyProfile, company_id) is None:
        raise AppError("Company not found.", status_code=status.HTTP_404_NOT_FOUND)
    existing = (
        await db.execute(
            select(Follow).where(
                Follow.follower_id == current_user.id,
                Follow.target_company_id == company_id,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise AppError("Already following this company.", status_code=status.HTTP_409_CONFLICT)
    db.add(
        Follow(
            follower_id=current_user.id,
            target_type="company",
            target_company_id=company_id,
        )
    )
    await db.commit()
    return {"status": "following"}


@router.delete("/follow/company/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unfollow_company(
    company_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await db.execute(
        delete(Follow).where(
            Follow.follower_id == current_user.id,
            Follow.target_company_id == company_id,
        )
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Connection Requests & Connections ---
@router.post("/connections/requests", status_code=status.HTTP_201_CREATED)
async def send_connection_request(
    payload: ConnectionRequestCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    request_limiter.check(f"connreq:{current_user.id}")
    if payload.receiver_id == current_user.id:
        raise AppError("Cannot connect with yourself.", status_code=status.HTTP_400_BAD_REQUEST)
    target = await db.get(User, payload.receiver_id)
    if target is None or not target.is_active:
        raise AppError("User not found.", status_code=status.HTTP_404_NOT_FOUND)
    if await _is_blocked(db, current_user.id, payload.receiver_id):
        raise AppError("Action not allowed.", status_code=status.HTTP_403_FORBIDDEN)
    prefs = await _get_prefs(db, payload.receiver_id)
    if not prefs.allow_connection_requests:
        raise AppError(
            "This user is not accepting connection requests.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    if await _are_connected(db, current_user.id, payload.receiver_id):
        raise AppError("Already connected.", status_code=status.HTTP_409_CONFLICT)

    dup = (
        await db.execute(
            select(ConnectionRequest).where(
                ConnectionRequest.status == "pending",
                or_(
                    and_(
                        ConnectionRequest.sender_id == current_user.id,
                        ConnectionRequest.receiver_id == payload.receiver_id,
                    ),
                    and_(
                        ConnectionRequest.sender_id == payload.receiver_id,
                        ConnectionRequest.receiver_id == current_user.id,
                    ),
                ),
            )
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise AppError(
            "A pending connection request already exists between you.",
            status_code=status.HTTP_409_CONFLICT,
        )

    req = ConnectionRequest(
        sender_id=current_user.id,
        receiver_id=payload.receiver_id,
        note=payload.note.strip() if payload.note else None,
        status="pending",
    )
    db.add(req)
    await db.flush()
    await _notify(
        db,
        user_id=payload.receiver_id,
        actor_id=current_user.id,
        notif_type="connection_request",
        title=f"{current_user.full_name} sent you a connection request",
        body=req.note or "",
        target_href="/connect/requests",
    )
    await db.commit()
    enqueue_connection_request(
        background_tasks,
        receiver_user_id=payload.receiver_id,
        request_id=req.id,
        sender_name=current_user.full_name,
    )
    return {"id": str(req.id), "status": req.status}


@router.post("/connections/requests/{request_id}/{action}")
async def respond_connection_request(
    request_id: UUID,
    action: Literal["accept", "reject", "cancel"],
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    req = await db.get(ConnectionRequest, request_id)
    if req is None:
        raise AppError("Connection request not found.", status_code=status.HTTP_404_NOT_FOUND)
    if req.status != "pending":
        raise AppError(
            f"Cannot {action} a request that is already '{req.status}'.",
            status_code=status.HTTP_409_CONFLICT,
        )

    now = datetime.now(UTC)
    if action == "cancel":
        if req.sender_id != current_user.id:
            raise AppError("Only the sender can cancel.", status_code=status.HTTP_403_FORBIDDEN)
        req.status = "cancelled"
    else:
        if req.receiver_id != current_user.id:
            raise AppError(
                "Only the recipient can accept or reject.", status_code=status.HTTP_403_FORBIDDEN
            )
        req.status = "accepted" if action == "accept" else "rejected"
        if action == "accept":
            low, high = _pair(req.sender_id, req.receiver_id)
            if not await _are_connected(db, low, high):
                db.add(Connection(user_low_id=low, user_high_id=high))
            await _notify(
                db,
                user_id=req.sender_id,
                actor_id=current_user.id,
                notif_type="connection_accepted",
                title=f"{current_user.full_name} accepted your connection request",
                target_href=f"/connect/profile/{current_user.id}",
            )
    req.responded_at = now
    await db.commit()
    if action == "accept":
        enqueue_connection_accepted(
            background_tasks,
            sender_user_id=req.sender_id,
            request_id=req.id,
            accepter_name=current_user.full_name,
            accepter_id=current_user.id,
        )
    return {"id": str(req.id), "status": req.status}


@router.get("/connections/requests")
async def list_connection_requests(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, list[dict[str, Any]]]:
    received_rows = (
        await db.execute(
            select(ConnectionRequest)
            .where(
                ConnectionRequest.receiver_id == current_user.id,
                ConnectionRequest.status == "pending",
            )
            .order_by(ConnectionRequest.created_at.desc())
        )
    ).scalars().all()
    sent_rows = (
        await db.execute(
            select(ConnectionRequest)
            .where(
                ConnectionRequest.sender_id == current_user.id,
                ConnectionRequest.status == "pending",
            )
            .order_by(ConnectionRequest.created_at.desc())
        )
    ).scalars().all()

    received = []
    for r in received_rows:
        sender = await db.get(User, r.sender_id)
        if sender:
            received.append(
                {
                    "id": str(r.id),
                    "user_id": str(sender.id),
                    "full_name": sender.full_name,
                    "account_role": sender.account_role,
                    "note": r.note,
                    "status": r.status,
                    "created_at": r.created_at.isoformat(),
                }
            )
    sent = []
    for r in sent_rows:
        recv = await db.get(User, r.receiver_id)
        if recv:
            sent.append(
                {
                    "id": str(r.id),
                    "user_id": str(recv.id),
                    "full_name": recv.full_name,
                    "account_role": recv.account_role,
                    "note": r.note,
                    "status": r.status,
                    "created_at": r.created_at.isoformat(),
                }
            )
    return {"received": received, "sent": sent}


@router.get("/connections")
async def list_connections(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    ids = await _connected_user_ids(db, current_user.id)
    out = []
    for uid in ids:
        u = await db.get(User, uid)
        if u and u.is_active:
            out.append(await _public_user_card(db, u))
    return out


@router.delete("/connections/{other_user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_connection(
    other_user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    low, high = _pair(current_user.id, other_user_id)
    await db.execute(
        delete(Connection).where(Connection.user_low_id == low, Connection.user_high_id == high)
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Professional Activity Feed ---
@router.post("/posts", status_code=status.HTTP_201_CREATED)
async def create_post(
    payload: PostCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    post_limiter.check(f"post:{current_user.id}")
    safe_url = _validate_safe_url(payload.link_url)
    post = Post(
        author_id=current_user.id,
        post_type=payload.post_type,
        body=payload.body.strip(),
        link_url=safe_url,
        link_label=payload.link_label.strip() if payload.link_label else None,
        visibility=payload.visibility,
        shared_post_id=payload.shared_post_id,
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)
    return {
        "id": str(post.id),
        "author_id": str(post.author_id),
        "post_type": post.post_type,
        "body": post.body,
        "link_url": post.link_url,
        "link_label": post.link_label,
        "visibility": post.visibility,
        "created_at": post.created_at.isoformat(),
    }


@router.get("/feed")
async def get_feed(
    limit: int = Query(default=25, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    connected_ids = await _connected_user_ids(db, current_user.id)
    visible_authors = connected_ids | {current_user.id}

    rows = (
        await db.execute(
            select(Post)
            .where(
                Post.is_hidden.is_(False),
                or_(
                    Post.visibility == "public",
                    Post.author_id.in_(visible_authors),
                ),
            )
            .order_by(Post.created_at.desc())
            .limit(limit)
        )
    ).scalars().all()

    out = []
    for p in rows:
        if p.author_id != current_user.id and await _is_blocked(db, current_user.id, p.author_id):
            continue
        author = await db.get(User, p.author_id)
        if not author:
            continue
        reactions_count = int(
            (
                await db.execute(
                    select(func.count())
                    .select_from(PostReaction)
                    .where(PostReaction.post_id == p.id)
                )
            ).scalar_one()
            or 0
        )
        my_reaction = (
            await db.execute(
                select(PostReaction.reaction_type).where(
                    PostReaction.post_id == p.id, PostReaction.user_id == current_user.id
                )
            )
        ).scalar_one_or_none()
        comments_rows = (
            await db.execute(
                select(PostComment)
                .where(PostComment.post_id == p.id, PostComment.is_hidden.is_(False))
                .order_by(PostComment.created_at.asc())
                .limit(20)
            )
        ).scalars().all()
        comments = []
        for c in comments_rows:
            ca = await db.get(User, c.author_id)
            if ca and not await _is_blocked(db, current_user.id, ca.id):
                comments.append(
                    {
                        "id": str(c.id),
                        "author_id": str(ca.id),
                        "author_name": ca.full_name,
                        "body": c.body,
                        "created_at": c.created_at.isoformat(),
                    }
                )
        out.append(
            {
                "id": str(p.id),
                "author_id": str(author.id),
                "author_name": author.full_name,
                "author_role": author.account_role,
                "post_type": p.post_type,
                "body": p.body,
                "link_url": p.link_url,
                "link_label": p.link_label,
                "visibility": p.visibility,
                "is_own": p.author_id == current_user.id,
                "reactions_count": reactions_count,
                "my_reaction": my_reaction,
                "comments": comments,
                "created_at": p.created_at.isoformat(),
            }
        )
    return out


@router.patch("/posts/{post_id}")
async def edit_post(
    post_id: UUID,
    payload: PostUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    post = await db.get(Post, post_id)
    if post is None or post.author_id != current_user.id:
        raise AppError("Post not found.", status_code=status.HTTP_404_NOT_FOUND)
    post.body = payload.body.strip()
    if payload.visibility:
        post.visibility = payload.visibility
    await db.commit()
    return {"id": str(post.id), "status": "updated"}


@router.delete("/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    post = await db.get(Post, post_id)
    if post is None or post.author_id != current_user.id:
        raise AppError("Post not found.", status_code=status.HTTP_404_NOT_FOUND)
    await db.delete(post)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/posts/{post_id}/react")
async def react_to_post(
    post_id: UUID,
    payload: ReactionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    post = await db.get(Post, post_id)
    if post is None or post.is_hidden:
        raise AppError("Post not found.", status_code=status.HTTP_404_NOT_FOUND)
    if post.author_id != current_user.id and await _is_blocked(db, current_user.id, post.author_id):
        raise AppError("Action not allowed.", status_code=status.HTTP_403_FORBIDDEN)
    if post.visibility == "connections" and post.author_id != current_user.id:
        if not await _are_connected(db, current_user.id, post.author_id):
            raise AppError("Post not visible.", status_code=status.HTTP_403_FORBIDDEN)

    existing = (
        await db.execute(
            select(PostReaction).where(
                PostReaction.post_id == post_id, PostReaction.user_id == current_user.id
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(
            PostReaction(
                post_id=post_id, user_id=current_user.id, reaction_type=payload.reaction_type
            )
        )
        await _notify(
            db,
            user_id=post.author_id,
            actor_id=current_user.id,
            notif_type="reaction",
            title=f"{current_user.full_name} reacted to your post",
            target_href="/connect/feed",
        )
    else:
        existing.reaction_type = payload.reaction_type
    await db.commit()
    return {"reaction_type": payload.reaction_type}


@router.post("/posts/{post_id}/comments", status_code=status.HTTP_201_CREATED)
async def add_comment(
    post_id: UUID,
    payload: CommentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    post = await db.get(Post, post_id)
    if post is None or post.is_hidden:
        raise AppError("Post not found.", status_code=status.HTTP_404_NOT_FOUND)
    if post.author_id != current_user.id and await _is_blocked(db, current_user.id, post.author_id):
        raise AppError("Action not allowed.", status_code=status.HTTP_403_FORBIDDEN)
    if post.visibility == "connections" and post.author_id != current_user.id:
        if not await _are_connected(db, current_user.id, post.author_id):
            raise AppError("Post not visible.", status_code=status.HTTP_403_FORBIDDEN)

    c = PostComment(post_id=post_id, author_id=current_user.id, body=payload.body.strip())
    db.add(c)
    await _notify(
        db,
        user_id=post.author_id,
        actor_id=current_user.id,
        notif_type="comment",
        title=f"{current_user.full_name} commented on your post",
        body=c.body[:120],
        target_href="/connect/feed",
    )
    await db.commit()
    await db.refresh(c)
    return {
        "id": str(c.id),
        "author_id": str(current_user.id),
        "author_name": current_user.full_name,
        "body": c.body,
        "created_at": c.created_at.isoformat(),
    }


# --- Direct Messaging (Strictly Member-Only) ---
async def _find_dm_conversation(db: AsyncSession, a: UUID, b: UUID) -> Conversation | None:
    sub_a = select(ConversationMember.conversation_id).where(ConversationMember.user_id == a)
    sub_b = select(ConversationMember.conversation_id).where(ConversationMember.user_id == b)
    return (
        await db.execute(
            select(Conversation).where(Conversation.id.in_(sub_a), Conversation.id.in_(sub_b))
        )
    ).scalar_one_or_none()


@router.post("/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    payload: SendMessageRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    message_limiter.check(f"msg:{current_user.id}")
    if payload.recipient_id == current_user.id:
        raise AppError("Cannot message yourself.", status_code=status.HTTP_400_BAD_REQUEST)
    recipient = await db.get(User, payload.recipient_id)
    if recipient is None or not recipient.is_active:
        raise AppError("Recipient not found.", status_code=status.HTTP_404_NOT_FOUND)
    if await _is_blocked(db, current_user.id, payload.recipient_id):
        raise AppError(
            "Messaging is blocked between these accounts.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    connected = await _are_connected(db, current_user.id, payload.recipient_id)
    prefs = await _get_prefs(db, payload.recipient_id)
    allowed_recruiter = (
        current_user.account_role == "recruiter"
        and prefs.allow_messages_from == "connections_and_recruiters"
    )
    if not connected and not allowed_recruiter:
        raise AppError(
            "Direct messaging requires an accepted connection.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if payload.message_type == "interview_invitation" and current_user.account_role != "recruiter":
        raise AppError(
            "Only recruiter accounts can send interview invitations.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    conv = await _find_dm_conversation(db, current_user.id, payload.recipient_id)
    if conv is None:
        conv = Conversation(is_request=not connected)
        db.add(conv)
        await db.flush()
        db.add_all(
            [
                ConversationMember(conversation_id=conv.id, user_id=current_user.id),
                ConversationMember(conversation_id=conv.id, user_id=payload.recipient_id),
            ]
        )
    msg = Message(
        conversation_id=conv.id,
        sender_id=current_user.id,
        body=payload.body.strip(),
        message_type=payload.message_type,
    )
    db.add(msg)
    await _notify(
        db,
        user_id=payload.recipient_id,
        actor_id=current_user.id,
        notif_type=(
            "interview_invitation" if payload.message_type == "interview_invitation" else "message"
        ),
        title=(
            f"Interview invitation from {current_user.full_name}"
            if payload.message_type == "interview_invitation"
            else f"New message from {current_user.full_name}"
        ),
        body=msg.body[:120],
        target_href="/connect/messages",
    )
    await db.commit()
    await db.refresh(msg)
    if payload.message_type == "interview_invitation":
        enqueue_interview_invitation(
            background_tasks,
            candidate_user_id=payload.recipient_id,
            reference_id=f"connect_msg:{msg.id}",
            sender_name=current_user.full_name,
            action_path="/connect/messages",
        )
    return {
        "id": str(msg.id),
        "conversation_id": str(conv.id),
        "message_type": msg.message_type,
        "body": msg.body,
        "created_at": msg.created_at.isoformat(),
    }


@router.get("/conversations")
async def list_conversations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    my_memberships = (
        await db.execute(
            select(ConversationMember).where(ConversationMember.user_id == current_user.id)
        )
    ).scalars().all()
    out = []
    for mem in my_memberships:
        other_mem = (
            await db.execute(
                select(ConversationMember).where(
                    ConversationMember.conversation_id == mem.conversation_id,
                    ConversationMember.user_id != current_user.id,
                )
            )
        ).scalar_one_or_none()
        other_user = await db.get(User, other_mem.user_id) if other_mem else None
        last_msg = (
            await db.execute(
                select(Message)
                .where(Message.conversation_id == mem.conversation_id)
                .order_by(Message.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        unread = 0
        if last_msg and last_msg.sender_id != current_user.id:
            if mem.last_read_at is None or last_msg.created_at > mem.last_read_at:
                unread = 1
        out.append(
            {
                "id": str(mem.conversation_id),
                "other_user_id": str(other_user.id) if other_user else None,
                "other_user_name": other_user.full_name if other_user else "Unknown",
                "other_user_role": other_user.account_role if other_user else "unknown",
                "last_message": last_msg.body if last_msg else "",
                "last_message_at": last_msg.created_at.isoformat() if last_msg else None,
                "unread": unread,
            }
        )
    return out


@router.get("/conversations/{conversation_id}/messages")
async def get_conversation_messages(
    conversation_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    mem = (
        await db.execute(
            select(ConversationMember).where(
                ConversationMember.conversation_id == conversation_id,
                ConversationMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if mem is None:
        # Strictly deny non-members (including admins without formal authorization).
        raise AppError("Conversation not accessible.", status_code=status.HTTP_403_FORBIDDEN)

    mem.last_read_at = datetime.now(UTC)
    rows = (
        await db.execute(
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(Message.created_at.asc())
            .limit(200)
        )
    ).scalars().all()
    await db.commit()
    return [
        {
            "id": str(m.id),
            "sender_id": str(m.sender_id),
            "is_mine": m.sender_id == current_user.id,
            "body": m.body,
            "message_type": m.message_type,
            "created_at": m.created_at.isoformat(),
        }
        for m in rows
    ]


# --- Notifications ---
@router.get("/notifications")
async def list_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(Notification)
            .where(Notification.user_id == current_user.id)
            .order_by(Notification.created_at.desc())
            .limit(100)
        )
    ).scalars().all()
    return [
        {
            "id": str(n.id),
            "notif_type": n.notif_type,
            "title": n.title,
            "body": n.body,
            "target_href": n.target_href,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]


@router.post("/notifications/{notif_id}/read")
async def mark_notification_read(
    notif_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    n = await db.get(Notification, notif_id)
    if n is None or n.user_id != current_user.id:
        raise AppError("Notification not found.", status_code=status.HTTP_404_NOT_FOUND)
    n.is_read = True
    await db.commit()
    return {"status": "read"}


# --- Reporting & Admin Moderation (NO unrestricted DM access) ---
@router.post("/reports", status_code=status.HTTP_201_CREATED)
async def submit_moderation_report(
    payload: ReportRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    rep = ModerationReport(
        reporter_id=current_user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason.strip(),
        status="open",
    )
    db.add(rep)
    await db.flush()
    db.add(
        AdminAuditLog(
            actor_user_id=current_user.id,
            action="connect_report_submitted",
            target_type=payload.target_type,
            target_id=payload.target_id,
            summary=f"Reported {payload.target_type}: {payload.reason[:120]}",
        )
    )
    await db.commit()
    return {"id": str(rep.id), "status": "open"}


@router.get("/admin/reports")
async def admin_list_reports(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(ModerationReport).order_by(ModerationReport.created_at.desc()).limit(200)
        )
    ).scalars().all()
    return [
        {
            "id": str(r.id),
            "target_type": r.target_type,
            "target_id": r.target_id,
            "reason": r.reason,
            "status": r.status,
            "resolution_note": r.resolution_note,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.patch("/admin/reports/{report_id}")
async def admin_resolve_report(
    report_id: UUID,
    payload: ModerationUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    rep = await db.get(ModerationReport, report_id)
    if rep is None:
        raise AppError("Report not found.", status_code=status.HTTP_404_NOT_FOUND)
    rep.status = payload.status
    rep.resolution_note = payload.resolution_note

    if payload.hide_content and rep.target_type == "post":
        post = await db.get(Post, UUID(rep.target_id))
        if post:
            post.is_hidden = True
    elif payload.hide_content and rep.target_type == "comment":
        comment = await db.get(PostComment, UUID(rep.target_id))
        if comment:
            comment.is_hidden = True

    db.add(
        AdminAuditLog(
            actor_user_id=admin_user.id,
            action="connect_report_moderated",
            target_type=rep.target_type,
            target_id=rep.target_id,
            summary=f"Set report status={payload.status} (hide={payload.hide_content})",
        )
    )
    await db.commit()
    return {"id": str(rep.id), "status": rep.status}
