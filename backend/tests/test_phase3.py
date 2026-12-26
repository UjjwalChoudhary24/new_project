"""Phase 3 tests: Skill Proof, SSRF guard, Intelligence Reports, ATS Tracker & Roadmap."""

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

from app.ai.llm_client import BaseLLMProvider
from app.ai.prompts.roadmap_v1 import CareerRoadmapLLM, RoadmapItemLLM
from app.api.v1.roadmap import _get_provider as get_roadmap_provider
from app.core.database import Base, get_db
from app.core.exceptions import AppError
from app.main import create_app
from app.services.evidence_connectors import parse_github_repo_facts, validate_safe_external_url
from tests.helpers import register_verified_user, reset_auth_limiters

_active_sf: async_sessionmaker[AsyncSession] | None = None


class _FakeRoadmapLLM(BaseLLMProvider):
    provider_name = "gemini"

    def __init__(self) -> None:
        super().__init__(model="gemini-test", api_key="test-key")

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[Any],
        temperature: float = 0.1,
    ) -> Any:
        assert response_schema is CareerRoadmapLLM
        return CareerRoadmapLLM(
            title="4-Week Backend Engineer Plan",
            duration_weeks=4,
            items=[
                RoadmapItemLLM(
                    week_number=1,
                    category="skill",
                    priority="high",
                    title="Learn Docker fundamentals",
                    description="Containerize a FastAPI app with Postgres.",
                ),
                RoadmapItemLLM(
                    week_number=2,
                    category="project",
                    priority="high",
                    title="Add pytest integration tests",
                    description="Write auth and CRUD tests.",
                ),
            ],
        )


def test_ssrf_guard_blocks_private_and_loopback_urls() -> None:
    assert validate_safe_external_url("https://github.com/alice") == "https://github.com/alice"
    for bad in [
        "http://localhost:8000",
        "http://127.0.0.1/admin",
        "http://169.254.169.254/latest/meta-data",
        "http://10.0.0.5/internal",
        "ftp://example.com/file",
    ]:
        with pytest.raises(AppError):
            validate_safe_external_url(bad)


def test_github_repo_fact_parser_ignores_stars() -> None:
    facts = parse_github_repo_facts(
        {
            "full_name": "alice/fastapi-demo",
            "html_url": "https://github.com/alice/fastapi-demo",
            "language": "Python",
            "topics": ["fastapi", "postgresql"],
            "stargazers_count": 0,
        },
        ["README.md", "pyproject.toml", "tests"],
    )
    assert facts["has_readme"] is True
    assert facts["has_tests"] is True
    assert "pyproject.toml" in facts["dependency_files"]
    assert "star" not in facts["technical_summary"].lower()


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def p3_env(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> AsyncGenerator[httpx.AsyncClient, None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'phase3.db'}"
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

    async def _fake_gh(_username: str) -> list[dict[str, Any]]:
        return [
            parse_github_repo_facts(
                {
                    "full_name": "alice/python-api",
                    "html_url": "https://github.com/alice/python-api",
                    "language": "Python",
                    "topics": ["python", "fastapi"],
                },
                ["README.md", "tests", "pyproject.toml"],
            )
        ]

    monkeypatch.setattr("app.api.v1.skill_proof.fetch_github_public_repos", _fake_gh)
    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_roadmap_provider] = lambda: _FakeRoadmapLLM()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client

    app.dependency_overrides.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _register(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    assert _active_sf is not None
    res = await register_verified_user(
        client, _active_sf, full_name="Alice", email=email, password="StrongPassword123!"
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_skill_proof_github_crosscheck_and_report(p3_env: httpx.AsyncClient) -> None:
    client = p3_env
    headers = await _register(client, "proof@example.com")

    await client.post(
        "/api/v1/profile/skills",
        headers=headers,
        json={"name": "Python", "category": "language"},
    )
    await client.post(
        "/api/v1/profile/skills",
        headers=headers,
        json={"name": "Kubernetes", "category": "cloud"},
    )

    assert (
        await client.post(
            "/api/v1/skill-proof/connect",
            headers=headers,
            json={
                "provider": "github",
                "external_handle": "alice",
                "profile_url": "https://github.com/alice",
            },
        )
    ).status_code == 201

    sync_res = await client.post("/api/v1/skill-proof/sync/github", headers=headers)
    assert sync_res.status_code == 200
    assert sync_res.json()["synced_repos"] == 1

    cc_res = await client.post("/api/v1/skill-proof/cross-check", headers=headers)
    assert cc_res.status_code == 200
    cc = cc_res.json()
    assert cc["supported"] == 1
    assert cc["insufficient_evidence"] == 1

    rep_res = await client.post(
        "/api/v1/skill-proof/reports/generate",
        headers=headers,
        json={"target_role": "Backend Engineer", "is_shared": True},
    )
    assert rep_res.status_code == 201
    rep = rep_res.json()
    assert "Python" in rep["strengths"]
    assert "Kubernetes" in rep["missing_evidence"]
    assert rep["share_slug"] is not None
    assert len(rep["suggested_interview_questions"]) >= 1


async def test_applications_analytics_and_roadmap_progress(p3_env: httpx.AsyncClient) -> None:
    client = p3_env
    headers = await _register(client, "ats@example.com")

    a1 = await client.post(
        "/api/v1/applications",
        headers=headers,
        json={
            "company_name": "Acme",
            "job_role": "Backend SWE",
            "applied_date": "2026-12-01",
            "status": "applied",
        },
    )
    assert a1.status_code == 201
    app_id = a1.json()["id"]

    upd = await client.patch(
        f"/api/v1/applications/{app_id}",
        headers=headers,
        json={"status": "interview"},
    )
    assert upd.status_code == 200
    assert len(upd.json()["events"]) == 2

    analytics = (await client.get("/api/v1/applications/analytics", headers=headers)).json()
    assert analytics["total_applications"] == 1
    assert analytics["interview_rate_percent"] == 100.0

    # Roadmap generation & progress toggle
    rm_res = await client.post(
        "/api/v1/roadmaps/generate",
        headers=headers,
        json={"target_role": "Backend Engineer", "missing_skills": ["Docker"]},
    )
    assert rm_res.status_code == 201
    rm = rm_res.json()
    first_item_id = rm["items"][0]["id"]

    tog = await client.patch(
        f"/api/v1/roadmaps/{rm['id']}/items/{first_item_id}",
        headers=headers,
        json={"is_completed": True},
    )
    assert tog.status_code == 200
    assert tog.json()["progress_percent"] == 50
