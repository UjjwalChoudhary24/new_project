"""Slice 1.3 integration tests for Authentication, Refresh Rotation, and Profile CRUD."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import httpx
import pytest
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.database import Base, get_db
from app.main import create_app
from app.models import CandidateProfile, ProfileSkill, RefreshToken, User
from tests.helpers import register_verified_user, reset_auth_limiters


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def api_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'auth_profile.db'}"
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


async def _register_user(
    client: httpx.AsyncClient,
    session_factory: async_sessionmaker[AsyncSession],
    *,
    email: str,
    full_name: str = "Aarav Sharma",
    password: str = "StrongPass123!",
) -> dict[str, Any]:
    res = await register_verified_user(
        client, session_factory, email=email, full_name=full_name, password=password
    )
    assert res.status_code == 201, res.text
    return res.json()


async def test_register_login_me_and_duplicate_email(api_env: Any) -> None:
    client, session_factory = api_env
    data = await _register_user(client, session_factory, email="Student@Example.com")

    assert data["user"]["email"] == "student@example.com"
    assert data["user"]["account_role"] == "candidate"
    assert data["user"]["email_verified_at"] is not None
    assert "password" not in data["user"]
    assert "password_hash" not in data["user"]
    assert "hireproof_refresh" in client.cookies

    # Duplicate email (case-insensitive) rejected even with a fresh OTP
    dup = await register_verified_user(
        client,
        session_factory,
        full_name="Dup",
        email="student@example.com",
        password="StrongPass123!",
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "student@example.com", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Valid login works
    good_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "student@example.com", "password": "StrongPass123!"},
    )
    assert good_login.status_code == 200
    token = good_login.json()["access_token"]

    # /me requires auth
    assert (await client.get("/api/v1/auth/me")).status_code == 401
    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "student@example.com"


async def test_refresh_rotation_and_logout(api_env: Any) -> None:
    client, session_factory = api_env
    await _register_user(client, session_factory, email="rotate@example.com")
    old_cookie = client.cookies.get("hireproof_refresh")
    assert old_cookie is not None

    refreshed = await client.post("/api/v1/auth/refresh")
    assert refreshed.status_code == 200
    new_cookie = client.cookies.get("hireproof_refresh")
    assert new_cookie is not None and new_cookie != old_cookie

    # Reusing the revoked old refresh cookie must fail
    client.cookies.set("hireproof_refresh", old_cookie, path="/api/v1/auth")
    reuse = await client.post("/api/v1/auth/refresh")
    assert reuse.status_code == 401

    # Logout with valid current cookie revokes session
    client.cookies.set("hireproof_refresh", new_cookie, path="/api/v1/auth")
    out = await client.post("/api/v1/auth/logout")
    assert out.status_code == 200

    after_logout = await client.post("/api/v1/auth/refresh")
    assert after_logout.status_code == 401


async def test_profile_crud_completion_score_and_user_isolation(api_env: Any) -> None:
    client, session_factory = api_env
    user_a = await _register_user(
        client, session_factory, email="alice@example.com", full_name="Alice"
    )
    headers_a = {"Authorization": f"Bearer {user_a['access_token']}"}

    # Update profile summary & target roles
    patch_res = await client.patch(
        "/api/v1/profile",
        headers=headers_a,
        json={
            "headline": "Backend Developer",
            "summary": "Building reliable Python and PostgreSQL APIs.",
            "experience_level": "fresher",
            "target_roles": ["Backend Engineer"],
            "github_url": "https://github.com/alice",
        },
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["completion_score"] == 40

    # Add skill (and verify duplicate rejected)
    skill_res = await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "FastAPI", "category": "framework", "proficiency": "intermediate"},
    )
    assert skill_res.status_code == 201
    skill_id = skill_res.json()["id"]
    assert skill_res.json()["proof_status"] == "claimed"

    dup_skill = await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "  fastapi ", "category": "framework"},
    )
    assert dup_skill.status_code == 409

    # Add education, experience, project, certification -> completion reaches 100
    assert (
        await client.post(
            "/api/v1/profile/educations",
            headers=headers_a,
            json={
                "institution": "State University",
                "degree": "B.Tech",
                "field_of_study": "CSE",
                "start_date": "2022-08-01",
            },
        )
    ).status_code == 201

    assert (
        await client.post(
            "/api/v1/profile/experiences",
            headers=headers_a,
            json={
                "experience_type": "internship",
                "company": "Acme Corp",
                "role_title": "Software Intern",
                "bullets": [{"id": "b1", "text": "Built API tests", "skills": ["fastapi"]}],
            },
        )
    ).status_code == 201

    assert (
        await client.post(
            "/api/v1/profile/projects",
            headers=headers_a,
            json={"title": "HireProof", "tech_stack": ["Python", "React"]},
        )
    ).status_code == 201

    cert_res = await client.post(
        "/api/v1/profile/certifications",
        headers=headers_a,
        json={
            "name": "Cloud Foundations",
            "issuer": "AWS",
            "credential_url": "https://example.com/cert/123",
        },
    )
    assert cert_res.status_code == 201
    assert cert_res.json()["verification_status"] == "url_provided"

    full_profile = await client.get("/api/v1/profile", headers=headers_a)
    assert full_profile.status_code == 200
    assert full_profile.json()["completion_score"] == 100

    # Isolation: User B cannot modify or delete User A's skill
    user_b = await _register_user(client, session_factory, email="bob@example.com", full_name="Bob")
    headers_b = {"Authorization": f"Bearer {user_b['access_token']}"}
    assert (
        await client.patch(
            f"/api/v1/profile/skills/{skill_id}",
            headers=headers_b,
            json={"name": "Hacked"},
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/v1/profile/skills/{skill_id}", headers=headers_b)
    ).status_code == 404

    # Deleting User A cascades to profile, skills, and refresh tokens
    del_res = await client.delete("/api/v1/auth/me", headers=headers_a)
    assert del_res.status_code == 200

    async with session_factory() as session:
        remaining_users = (await session.execute(select(User))).scalars().all()
        remaining_profiles = (await session.execute(select(CandidateProfile))).scalars().all()
        remaining_skills = (await session.execute(select(ProfileSkill))).scalars().all()
        remaining_tokens = (await session.execute(select(RefreshToken))).scalars().all()

        assert len(remaining_users) == 1
        assert remaining_users[0].email == "bob@example.com"
        assert len(remaining_profiles) == 1
        assert len(remaining_skills) == 0
        assert len(remaining_tokens) == 1
