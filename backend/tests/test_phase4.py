"""Phase 4 tests: RBAC, explicit revocable candidate consent, comparison & data export."""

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
from app.main import create_app
from tests.helpers import register_verified_user, reset_auth_limiters

_active_sf: async_sessionmaker[AsyncSession] | None = None


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def p4_client(tmp_path: Path) -> AsyncGenerator[httpx.AsyncClient, None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'phase4.db'}"
    engine = create_async_engine(db_url)
    _enable_sqlite_fks(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    global _active_sf
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    _active_sf = session_factory
    reset_auth_limiters()
    app = create_app()

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client
    app.dependency_overrides.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _register(
    client: httpx.AsyncClient,
    *,
    email: str,
    name: str,
    role: str,
) -> dict[str, str]:
    assert _active_sf is not None
    res = await register_verified_user(
        client,
        _active_sf,
        full_name=name,
        email=email,
        password="StrongPassword123!",
        account_role=role,
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_two_sided_rbac_consent_compare_revoke_and_export(
    p4_client: httpx.AsyncClient,
) -> None:
    client = p4_client
    cand_headers = await _register(
        client,
        email="cand@example.com",
        name="Aarav",
        role="candidate",
    )
    rec_headers = await _register(
        client,
        email="rec@company.com",
        name="Hiring Lead",
        role="recruiter",
    )

    # Candidate must get 403 on recruiter-only endpoint
    forbidden = await client.get("/api/v1/recruiter/candidates", headers=cand_headers)
    assert forbidden.status_code == 403

    # Recruiter creates company profile & job posting
    assert (
        await client.post(
            "/api/v1/recruiter/profile",
            headers=rec_headers,
            json={"company_name": "Acme Inc", "industry": "SaaS"},
        )
    ).status_code == 201
    job_res = await client.post(
        "/api/v1/recruiter/jobs",
        headers=rec_headers,
        json={
            "title": "Backend Engineer",
            "mandatory_skills": ["Python", "Docker"],
            "preferred_skills": ["Redis"],
        },
    )
    assert job_res.status_code == 201
    posting_id = job_res.json()["id"]

    # Before explicit grant, recruiter sees ZERO candidates
    assert (await client.get("/api/v1/recruiter/candidates", headers=rec_headers)).json() == []

    # Candidate creates skill, project, and generates report
    await client.post(
        "/api/v1/profile/skills",
        headers=cand_headers,
        json={"name": "Python", "category": "language"},
    )
    rep_res = await client.post(
        "/api/v1/skill-proof/reports/generate",
        headers=cand_headers,
        json={"target_role": "Backend Engineer"},
    )
    assert rep_res.status_code == 201
    report_id = rep_res.json()["id"]

    # Candidate explicitly grants limited sections (NO clarification_areas)
    grant_res = await client.post(
        "/api/v1/recruiter/grants",
        headers=cand_headers,
        json={
            "recruiter_email": "rec@company.com",
            "report_id": report_id,
            "allowed_sections": ["summary", "strengths"],
            "expires_in_days": 14,
        },
    )
    assert grant_res.status_code == 201
    grant_id = grant_res.json()["id"]

    # Recruiter sees consented candidate ONLY with allowed sections
    cands = (await client.get("/api/v1/recruiter/candidates", headers=rec_headers)).json()
    assert len(cands) == 1
    assert "summary" in cands[0]
    assert "clarification_areas" not in cands[0]

    # Transparent comparison includes mandatory human-evaluation notice
    cmp_res = await client.post(
        "/api/v1/recruiter/compare",
        headers=rec_headers,
        json={"job_posting_id": posting_id},
    )
    assert cmp_res.status_code == 200
    assert "never automatically selects or rejects" in cmp_res.json()["decision_notice"].lower()

    # Candidate revokes grant -> recruiter immediately loses access
    rev_res = await client.post(
        f"/api/v1/recruiter/grants/{grant_id}/revoke",
        headers=cand_headers,
    )
    assert rev_res.status_code == 200
    assert (await client.get("/api/v1/recruiter/candidates", headers=rec_headers)).json() == []

    # Candidate JSON data export works
    exp_res = await client.get("/api/v1/auth/export", headers=cand_headers)
    assert exp_res.status_code == 200
    assert exp_res.json()["user"]["email"] == "cand@example.com"
    assert "Python" in exp_res.json()["profile"]["skills"]
