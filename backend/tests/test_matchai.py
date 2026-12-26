"""Comprehensive tests for HireProof MatchAI: scoring, consent, feedback, roadmap & RBAC."""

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
from app.core.security import hash_password
from app.main import create_app
from app.models.profile_items import ProfileSkill
from app.models.user import User
from tests.helpers import register_verified_user, reset_auth_limiters, verified_now


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def matchai_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'matchai.db'}"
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
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]["id"]


async def test_matchai_full_two_sided_loop_consent_feedback_roadmap_and_rbac(
    matchai_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = matchai_env

    # Seed admin directly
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

    cand_h, cand_id = await _register(
        client, session_factory, email="cand@example.com", name="Aarav", role="candidate"
    )
    unauth_cand_h, unauth_cand_id = await _register(
        client, session_factory, email="other@example.com", name="Other Candidate", role="candidate"
    )
    rec_h, _ = await _register(
        client, session_factory, email="rec@example.com", name="Recruiter", role="recruiter"
    )
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminStrongPassword!99"},
    )
    admin_h = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Public formula documentation endpoint works
    formula = await client.get("/api/v1/matchai/formula")
    assert formula.status_code == 200
    assert sum(formula.json()["weights_percent"].values()) == 100

    # Candidate builds partial profile (Python + SQL, missing FastAPI)
    assert (
        await client.post(
            "/api/v1/profile/skills",
            headers=cand_h,
            json={"name": "Python", "category": "language"},
        )
    ).status_code == 201
    assert (
        await client.post(
            "/api/v1/profile/skills",
            headers=cand_h,
            json={"name": "SQL", "category": "database"},
        )
    ).status_code == 201

    # Recruiter creates company & job posting
    await client.post(
        "/api/v1/recruiter/profile",
        headers=rec_h,
        json={"company_name": "Acme Labs", "industry": "SaaS"},
    )
    job_res = await client.post(
        "/api/v1/recruiter/jobs",
        headers=rec_h,
        json={
            "title": "Backend Python Developer",
            "description": "Remote full-time role building REST APIs with Python, SQL, FastAPI.",
            "mandatory_skills": ["Python", "SQL", "FastAPI"],
            "preferred_skills": ["Docker"],
        },
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["id"]

    # Recruiter reviews and edits structured requirements
    req_upd = await client.put(
        f"/api/v1/matchai/recruiter/jobs/{job_id}/requirements",
        headers=rec_h,
        json={
            "mandatory_skills": ["Python", "SQL", "FastAPI"],
            "preferred_skills": ["Docker"],
            "work_mode": "remote",
            "min_years_experience": 1,
        },
    )
    assert req_upd.status_code == 200
    assert req_upd.json()["reviewed_by_recruiter"] is True

    # Candidate gets deterministic job recommendations twice -> identical scores
    rec1 = (await client.get("/api/v1/matchai/candidate/recommendations", headers=cand_h)).json()
    rec2 = (await client.get("/api/v1/matchai/candidate/recommendations", headers=cand_h)).json()
    assert rec1["total"] == 1
    item1 = rec1["items"][0]
    assert item1["overall_score"] == rec2["items"][0]["overall_score"]
    assert "Python" in item1["matching_mandatory"]
    assert "FastAPI" in item1["missing_mandatory"]
    assert item1["score_formula_version"] == "matchai_v1_deterministic"
    assert "not an employer ats score" in item1["disclaimer"].lower()

    # Before consent, recruiter sees ZERO candidates AND cannot submit feedback (403)
    assert (
        await client.get(f"/api/v1/matchai/recruiter/jobs/{job_id}/candidates", headers=rec_h)
    ).json() == []
    unauth_fb = await client.post(
        "/api/v1/matchai/recruiter/feedback",
        headers=rec_h,
        json={
            "recruiter_job_id": job_id,
            "candidate_user_id": unauth_cand_id,
            "target_requirement": "FastAPI",
            "category": "missing_mandatory_skill",
            "explanation": "FastAPI project evidence is missing for this role.",
        },
    )
    assert unauth_fb.status_code == 403

    # Candidate generates Skill Proof report and explicitly grants consent
    rep = await client.post(
        "/api/v1/skill-proof/reports/generate",
        headers=cand_h,
        json={"target_role": "Backend Python Developer"},
    )
    assert rep.status_code == 201
    grant = await client.post(
        "/api/v1/recruiter/grants",
        headers=cand_h,
        json={
            "recruiter_email": "rec@example.com",
            "report_id": rep.json()["id"],
        },
    )
    assert grant.status_code == 201

    # Recruiter now sees consented candidate & can shortlist / invite (no auto-reject)
    c_matches = (
        await client.get(f"/api/v1/matchai/recruiter/jobs/{job_id}/candidates", headers=rec_h)
    ).json()
    assert len(c_matches) == 1
    match_id = c_matches[0]["match_id"]
    action = await client.post(
        f"/api/v1/matchai/recruiter/matches/{match_id}/action",
        headers=rec_h,
        json={"is_shortlisted": True, "invitation_status": "invited_to_interview"},
    )
    assert action.status_code == 200
    assert action.json()["is_shortlisted"] is True

    # Anti-discrimination guardrail rejects protected-trait feedback (422)
    bad_fb = await client.post(
        "/api/v1/matchai/recruiter/feedback",
        headers=rec_h,
        json={
            "recruiter_job_id": job_id,
            "candidate_user_id": cand_id,
            "target_requirement": "FastAPI",
            "category": "other_job_requirement",
            "explanation": "Candidate seems too young for this senior role.",
        },
    )
    assert bad_fb.status_code == 422

    # Valid factual feedback WITH confidential internal note succeeds
    good_fb = await client.post(
        "/api/v1/matchai/recruiter/feedback",
        headers=rec_h,
        json={
            "recruiter_job_id": job_id,
            "candidate_user_id": cand_id,
            "target_requirement": "FastAPI",
            "category": "missing_mandatory_skill",
            "explanation": "FastAPI experience or supporting project evidence is missing.",
            "suggested_improvement": "Build a REST API using FastAPI and PostgreSQL.",
            "confidential_internal_note": "TOP_SECRET_INTERNAL_HIRING_NOTE",
            "shared_with_candidate": True,
            "skill_name": "FastAPI",
        },
    )
    assert good_fb.status_code == 201
    fb_id = good_fb.json()["id"]
    gap_id = good_fb.json()["skill_gap_id"]

    # Candidate sees shared feedback, NEVER sees confidential internal note
    cand_fb = await client.get("/api/v1/matchai/candidate/feedback", headers=cand_h)
    assert cand_fb.status_code == 200
    assert len(cand_fb.json()) == 1
    assert "TOP_SECRET_INTERNAL_HIRING_NOTE" not in cand_fb.text
    # Other candidate sees ZERO feedback
    assert (
        await client.get("/api/v1/matchai/candidate/feedback", headers=unauth_cand_h)
    ).json() == []

    # Candidate accepts skill gap -> creates real CareerRoadmap item
    decide = await client.post(
        f"/api/v1/matchai/candidate/skill-gaps/{gap_id}/decide",
        headers=cand_h,
        json={"decision": "accepted", "priority": "high"},
    )
    assert decide.status_code == 200
    assert decide.json()["roadmap_item_id"] is not None
    roadmaps = (await client.get("/api/v1/roadmaps", headers=cand_h)).json()
    assert len(roadmaps) == 1
    assert any("FastAPI" in i["title"] for i in roadmaps[0]["items"])

    # Candidate submits new evidence -> pending_review, does NOT auto-verify skill
    ev = await client.post(
        f"/api/v1/matchai/candidate/feedback/{fb_id}/evidence",
        headers=cand_h,
        json={
            "skill_gap_id": gap_id,
            "evidence_title": "FastAPI CRUD API",
            "evidence_url": "https://github.com/aarav/fastapi-api",
            "description": "Implemented async endpoints with pytest suite.",
        },
    )
    assert ev.status_code == 201
    assert ev.json()["verification_status"] == "pending_review"
    async with session_factory() as db:
        skills = (await db.execute(select(ProfileSkill))).scalars().all()
        assert all(s.proof_status == "claimed" for s in skills)

    # RBAC isolation checks
    assert (
        await client.get("/api/v1/matchai/recruiter/feedback", headers=cand_h)
    ).status_code == 403
    assert (await client.get("/api/v1/matchai/admin/metrics", headers=rec_h)).status_code == 403
    assert (await client.get("/api/v1/matchai/admin/metrics", headers=cand_h)).status_code == 403

    # Admin monitoring returns aggregate metrics without confidential recruiter notes
    metrics = await client.get("/api/v1/matchai/admin/metrics", headers=admin_h)
    assert metrics.status_code == 200
    assert metrics.json()["matches_generated"] >= 2
    assert metrics.json()["recruiter_feedback_total"] == 1
    assert metrics.json()["skill_gaps_accepted_to_roadmap"] == 1
    assert "TOP_SECRET_INTERNAL_HIRING_NOTE" not in metrics.text
