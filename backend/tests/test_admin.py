"""Admin RBAC, privilege escalation prevention, audit logging, and secret safety tests."""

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

from app.core.database import Base, dispose_async_engine, get_db
from app.core.security import REFRESH_COOKIE_NAME, hash_password
from app.main import create_app
from app.models.document import UploadedDocument
from app.models.phase2 import JobListing, JobSource
from app.models.user import User
from tests.helpers import register_verified_user, reset_auth_limiters, verified_now


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def admin_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'admin.db'}"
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
    await dispose_async_engine()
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
    password: str = "StrongPassword123!",
) -> tuple[dict[str, str], dict[str, Any]]:
    res = await register_verified_user(
        client,
        session_factory,
        email=email,
        full_name=name,
        password=password,
        account_role=role,
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data


async def _seed_and_login_admin(
    client: httpx.AsyncClient,
    session_factory: async_sessionmaker[AsyncSession],
    *,
    email: str = "owner@example.com",
    password: str = "OwnerStrongPassword!99",
) -> tuple[dict[str, str], str]:
    async with session_factory() as db:
        admin = User(
            email=email,
            full_name="Platform Owner",
            password_hash=hash_password(password),
            account_role="admin",
            is_active=True,
            email_verified_at=verified_now(),
        )
        db.add(admin)
        await db.commit()
        admin_id = str(admin.id)

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, admin_id


async def test_public_admin_registration_blocked_and_rbac_enforced(
    admin_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = admin_env

    # Privilege escalation via public register must fail validation (422).
    esc = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Attacker",
            "email": "attacker@example.com",
            "password": "StrongPassword123!",
            "account_role": "admin",
        },
    )
    assert esc.status_code == 422

    # Unauthenticated calls must return 401.
    assert (await client.get("/api/v1/admin/overview")).status_code == 401
    assert (await client.get("/api/v1/admin/users")).status_code == 401
    assert (await client.get("/api/v1/admin/audit-logs")).status_code == 401

    cand_headers, cand_data = await _register(
        client, session_factory, email="cand@example.com", name="Candidate One", role="candidate"
    )
    rec_headers, _ = await _register(
        client, session_factory, email="rec@example.com", name="Recruiter One", role="recruiter"
    )
    cand_id = cand_data["user"]["id"]

    # Both candidate and recruiter must get 403 on every admin route.
    for headers in (cand_headers, rec_headers):
        assert (await client.get("/api/v1/admin/overview", headers=headers)).status_code == 403
        assert (await client.get("/api/v1/admin/users", headers=headers)).status_code == 403
        assert (await client.get("/api/v1/admin/companies", headers=headers)).status_code == 403
        assert (await client.get("/api/v1/admin/jobs", headers=headers)).status_code == 403
        assert (await client.get("/api/v1/admin/audit-logs", headers=headers)).status_code == 403
        assert (
            await client.post(
                f"/api/v1/admin/users/{cand_id}/suspend",
                headers=headers,
                json={"reason": "Unauthorized attempt"},
            )
        ).status_code == 403

    # Verify DB truly has no attacker admin row.
    async with session_factory() as db:
        admins = (
            await db.execute(select(User).where(User.account_role == "admin"))
        ).scalars().all()
        assert admins == []


async def test_admin_overview_privacy_and_management_audit_logs(
    admin_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = admin_env

    cand_headers, cand_data = await _register(
        client,
        session_factory,
        email="privcand@example.com",
        name="Private Candidate",
        role="candidate",
    )
    cand_refresh_cookie = client.cookies.get(REFRESH_COOKIE_NAME)
    assert cand_refresh_cookie
    cand_id = cand_data["user"]["id"]
    rec_headers, _ = await _register(
        client,
        session_factory,
        email="recruiter@company.com",
        name="Acme Recruiter",
        role="recruiter",
    )
    assert (
        await client.post(
            "/api/v1/recruiter/profile",
            headers=rec_headers,
            json={"company_name": "Acme Corp", "industry": "Software"},
        )
    ).status_code == 201

    # Seed a private uploaded document and a public job listing.
    async with session_factory() as db:
        cand_user = (
            await db.execute(select(User).where(User.email == "privcand@example.com"))
        ).scalar_one()
        doc = UploadedDocument(
            user_id=cand_user.id,
            doc_type="resume",
            original_filename="secret_resume.pdf",
            mime_type="application/pdf",
            size_bytes=1234,
            storage_key="private/secret_resume.pdf",
            sha256_hash="a" * 64,
            extracted_text="HIGHLY_CONFIDENTIAL_CANDIDATE_RESUME_TEXT",
            parse_status="parsed",
        )
        source = JobSource(
            slug="greenhouse-test",
            name="Greenhouse Test",
            source_type="public_board_api",
            base_url="https://boards-api.greenhouse.io/v1/boards",
            is_active=True,
        )
        db.add_all([doc, source])
        await db.flush()
        job = JobListing(
            source_id=source.id,
            external_id="gh-101",
            title="Backend Engineer",
            company_name="Acme Corp",
            location="Remote",
            raw_description="Build scalable APIs.",
            apply_url="https://acme.example.com/jobs/101",
        )
        db.add(job)
        await db.commit()
        job_id = str(job.id)

    admin_headers, admin_id = await _seed_and_login_admin(client, session_factory)

    # Admin overview returns accurate KPI counts & system health.
    ov_res = await client.get("/api/v1/admin/overview", headers=admin_headers)
    assert ov_res.status_code == 200, ov_res.text
    ov = ov_res.json()
    assert ov["users"]["total"] == 3
    assert ov["users"]["candidates"] == 1
    assert ov["users"]["recruiters"] == 1
    assert ov["users"]["admins"] == 1
    assert ov["activity"]["companies"] == 1
    assert ov["activity"]["job_listings"] == 1
    assert ov["activity"]["documents_uploaded"] == 1

    # Check admin endpoints never leak secrets or private candidate document contents.
    users_res = await client.get("/api/v1/admin/users", headers=admin_headers)
    assert users_res.status_code == 200
    companies_res = await client.get("/api/v1/admin/companies", headers=admin_headers)
    assert companies_res.status_code == 200
    jobs_res = await client.get("/api/v1/admin/jobs", headers=admin_headers)
    assert jobs_res.status_code == 200

    for blob in (ov_res.text, users_res.text, companies_res.text, jobs_res.text):
        lowered = blob.lower()
        assert "password_hash" not in lowered
        assert "secret_key" not in lowered
        assert "api_key" not in lowered
        assert "refresh_token" not in lowered
        assert "highly_confidential_candidate_resume_text" not in lowered
        assert "secret_resume.pdf" not in lowered

    # Admin cannot suspend themselves.
    self_susp = await client.post(
        f"/api/v1/admin/users/{admin_id}/suspend",
        headers=admin_headers,
        json={"reason": "Accidental self lock"},
    )
    assert self_susp.status_code == 400

    # Admin suspends candidate -> immediately blocks active API use, login, and refresh.
    susp_res = await client.post(
        f"/api/v1/admin/users/{cand_id}/suspend",
        headers=admin_headers,
        json={"reason": "Policy review requested"},
    )
    assert susp_res.status_code == 200
    assert susp_res.json()["is_active"] is False

    # Existing access token fails because get_current_user reloads DB active status.
    assert (await client.get("/api/v1/auth/me", headers=cand_headers)).status_code == 401
    # Login fails while suspended.
    assert (
        await client.post(
            "/api/v1/auth/login",
            json={"email": "privcand@example.com", "password": "StrongPassword123!"},
        )
    ).status_code in {401, 403}

    # Candidate's previously issued refresh token must be revoked.
    refresh_res = await client.post(
        "/api/v1/auth/refresh",
        cookies={REFRESH_COOKIE_NAME: cand_refresh_cookie},
    )
    assert refresh_res.status_code == 401

    # Admin reactivates candidate -> login works again.
    react_res = await client.post(
        f"/api/v1/admin/users/{cand_id}/reactivate",
        headers=admin_headers,
    )
    assert react_res.status_code == 200
    assert react_res.json()["is_active"] is True
    assert (
        await client.post(
            "/api/v1/auth/login",
            json={"email": "privcand@example.com", "password": "StrongPassword123!"},
        )
    ).status_code == 200

    # Company verification toggle + job deletion write audit logs.
    company_id = companies_res.json()[0]["id"]
    ver_res = await client.patch(
        f"/api/v1/admin/companies/{company_id}/verify",
        headers=admin_headers,
        json={"is_verified": True},
    )
    assert ver_res.status_code == 200
    assert ver_res.json()["is_verified"] is True

    del_res = await client.delete(f"/api/v1/admin/jobs/{job_id}", headers=admin_headers)
    assert del_res.status_code == 204

    logs_res = await client.get("/api/v1/admin/audit-logs", headers=admin_headers)
    assert logs_res.status_code == 200
    actions = {entry["action"] for entry in logs_res.json()}
    assert {
        "user_suspended",
        "user_reactivated",
        "company_verified",
        "job_listing_deleted",
    }.issubset(actions)
    assert "password" not in logs_res.text.lower()
