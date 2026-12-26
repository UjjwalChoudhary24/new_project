"""Comprehensive tests for HireProof Connect: follows, requests, feed, DMs, block & mod."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import httpx
import pytest
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import create_app
from app.models.user import User
from tests.helpers import register_verified_user, reset_auth_limiters, verified_now


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def conn_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'connect.db'}"
    reset_auth_limiters()
    engine = create_async_engine(db_url)
    _enable_sqlite_fks(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    app = create_app()

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client, session_factory
    app.dependency_overrides.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _register(
    client: httpx.AsyncClient,
    session_factory: async_sessionmaker[AsyncSession],
    *,
    email: str,
    name: str,
    role: str,
) -> tuple[dict[str, str], str]:
    res = await register_verified_user(
        client, session_factory, full_name=name, email=email, account_role=role
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}, res.json()["user"]["id"]


async def test_connect_social_lifecycle_privacy_blocking_and_moderation(
    conn_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = conn_env

    # Seed admin
    async with session_factory() as db:
        db.add(
            User(
                email="admin@example.com",
                full_name="Owner Admin",
                password_hash=hash_password("AdminStrongPassword!99"),
                account_role="admin",
                is_active=True,
                email_verified_at=verified_now(),
            )
        )
        await db.commit()

    c1_h, c1_id = await _register(
        client, session_factory, email="c1@example.com", name="Alice", role="candidate"
    )
    c2_h, c2_id = await _register(
        client, session_factory, email="c2@example.com", name="Bob", role="candidate"
    )
    rec_h, _ = await _register(
        client, session_factory, email="rec@example.com", name="Recruiter", role="recruiter"
    )
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminStrongPassword!99"},
    )
    admin_h = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Public profile NEVER leaks email or phone
    prof = await client.get(f"/api/v1/connect/profile/{c1_id}", headers=c2_h)
    assert prof.status_code == 200
    assert "c1@example.com" not in prof.text

    # Self-follow blocked (400), follow + duplicate follow (409), unfollow (204)
    assert (
        await client.post(f"/api/v1/connect/follow/user/{c1_id}", headers=c1_h)
    ).status_code == 400
    assert (
        await client.post(f"/api/v1/connect/follow/user/{c2_id}", headers=c1_h)
    ).status_code == 201
    assert (
        await client.post(f"/api/v1/connect/follow/user/{c2_id}", headers=c1_h)
    ).status_code == 409
    assert (
        await client.delete(f"/api/v1/connect/follow/user/{c2_id}", headers=c1_h)
    ).status_code == 204

    # Connection request lifecycle + duplicate prevention
    req1 = await client.post(
        "/api/v1/connect/connections/requests",
        headers=c1_h,
        json={"receiver_id": c2_id, "note": "Let's connect!"},
    )
    assert req1.status_code == 201
    req_id = req1.json()["id"]
    dup = await client.post(
        "/api/v1/connect/connections/requests",
        headers=c2_h,
        json={"receiver_id": c1_id},
    )
    assert dup.status_code == 409
    # Sender cannot accept their own request (403)
    assert (
        await client.post(f"/api/v1/connect/connections/requests/{req_id}/accept", headers=c1_h)
    ).status_code == 403
    # Receiver accepts
    assert (
        await client.post(f"/api/v1/connect/connections/requests/{req_id}/accept", headers=c2_h)
    ).status_code == 200
    # Re-accepting fails (409)
    assert (
        await client.post(f"/api/v1/connect/connections/requests/{req_id}/accept", headers=c2_h)
    ).status_code == 409

    # Post creation (rejects javascript: link), reaction, comment, visibility
    bad_post = await client.post(
        "/api/v1/connect/posts",
        headers=c1_h,
        json={"body": "Bad link", "link_url": "javascript:alert(1)"},
    )
    assert bad_post.status_code == 422

    post = await client.post(
        "/api/v1/connect/posts",
        headers=c1_h,
        json={
            "post_type": "project",
            "body": "Built a FastAPI + PostgreSQL resume analyzer!",
            "link_url": "https://github.com/alice/hireproof",
            "visibility": "connections",
        },
    )
    assert post.status_code == 201
    post_id = post.json()["id"]

    # Connected friend sees connections-only post; non-connected recruiter does NOT
    assert any(
        p["id"] == post_id for p in (await client.get("/api/v1/connect/feed", headers=c2_h)).json()
    )
    assert all(
        p["id"] != post_id for p in (await client.get("/api/v1/connect/feed", headers=rec_h)).json()
    )

    assert (
        await client.post(
            f"/api/v1/connect/posts/{post_id}/react",
            headers=c2_h,
            json={"reaction_type": "celebrate"},
        )
    ).status_code == 200
    assert (
        await client.post(
            f"/api/v1/connect/posts/{post_id}/comments",
            headers=c2_h,
            json={"body": "Awesome work!"},
        )
    ).status_code == 201

    # Direct messaging strictly member-only (recruiter AND admin get 403 reading private DM)
    dm = await client.post(
        "/api/v1/connect/messages",
        headers=c1_h,
        json={"recipient_id": c2_id, "body": "Hi Bob, congrats on the internship!"},
    )
    assert dm.status_code == 201
    conv_id = dm.json()["conversation_id"]
    assert (
        await client.get(f"/api/v1/connect/conversations/{conv_id}/messages", headers=c2_h)
    ).status_code == 200
    assert (
        await client.get(f"/api/v1/connect/conversations/{conv_id}/messages", headers=rec_h)
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/connect/conversations/{conv_id}/messages", headers=admin_h)
    ).status_code == 403

    # Only recruiters can send interview invitations
    assert (
        await client.post(
            "/api/v1/connect/messages",
            headers=c1_h,
            json={
                "recipient_id": c2_id,
                "body": "Interview!",
                "message_type": "interview_invitation",
            },
        )
    ).status_code == 403

    # Notifications generated & mark-as-read works
    c2_notifs = (await client.get("/api/v1/connect/notifications", headers=c2_h)).json()
    assert len(c2_notifs) >= 2
    assert (
        await client.post(f"/api/v1/connect/notifications/{c2_notifs[0]['id']}/read", headers=c2_h)
    ).status_code == 200

    # Report & admin moderation hides post
    rep = await client.post(
        "/api/v1/connect/reports",
        headers=c2_h,
        json={"target_type": "post", "target_id": post_id, "reason": "Spam link test report"},
    )
    assert rep.status_code == 201
    assert (await client.get("/api/v1/connect/admin/reports", headers=c1_h)).status_code == 403
    mod = await client.patch(
        f"/api/v1/connect/admin/reports/{rep.json()['id']}",
        headers=admin_h,
        json={"status": "action_taken", "hide_content": True, "resolution_note": "Hidden"},
    )
    assert mod.status_code == 200
    assert all(
        p["id"] != post_id for p in (await client.get("/api/v1/connect/feed", headers=c2_h)).json()
    )

    # Blocking prevents messaging and following
    assert (await client.post(f"/api/v1/connect/blocks/{c2_id}", headers=c1_h)).status_code == 201
    assert (
        await client.post(f"/api/v1/connect/follow/user/{c1_id}", headers=c2_h)
    ).status_code == 403
    assert (
        await client.post(
            "/api/v1/connect/messages",
            headers=c2_h,
            json={"recipient_id": c1_id, "body": "Blocked message"},
        )
    ).status_code == 403
