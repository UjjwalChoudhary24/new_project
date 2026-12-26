"""Slice 1.5 tests for Gemini adapter, deterministic skill matching, and Job Guidance API."""

import json
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import httpx
import pytest
from pydantic import BaseModel
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.ai.llm_client import BaseLLMProvider, GeminiLLMProvider
from app.ai.nlp_utils import canonicalize_skill, match_skills_against_profile
from app.ai.output_schemas import (
    ActionSuggestion,
    JobGapAnalysisLLM,
    ParsedJobRequirements,
    RecommendedCertification,
    RecommendedProject,
    RequirementItem,
)
from app.api.v1.jobs import _get_provider
from app.core.database import Base, get_db
from app.main import create_app
from tests.helpers import register_verified_user, reset_auth_limiters

_active_sf: async_sessionmaker[AsyncSession] | None = None


class _SimpleSchema(BaseModel):
    answer: str


class _FakeLLMProvider(BaseLLMProvider):
    provider_name = "gemini"

    def __init__(self) -> None:
        super().__init__(model="gemini-test", api_key="test-key-never-called")

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[Any],
        temperature: float = 0.1,
    ) -> Any:
        if response_schema is ParsedJobRequirements:
            return ParsedJobRequirements(
                role_summary="Backend Engineer building Python REST APIs with PostgreSQL.",
                mandatory_skills=[
                    RequirementItem(name="Python", reason="Core backend language"),
                    RequirementItem(name="PostgreSQL", reason="Primary database"),
                    RequirementItem(name="Docker", reason="Containerized deployments"),
                ],
                preferred_skills=[
                    RequirementItem(name="Redis", reason="Caching layer"),
                    RequirementItem(name="JavaScript", reason="Basic frontend debugging"),
                ],
                tools_and_technologies=["FastAPI", "Git", "Docker"],
                education_qualifications=["B.Tech/B.E. in CS or equivalent"],
                experience_requirements=["0-2 years backend API experience"],
                responsibilities=["Design and maintain async REST APIs"],
                important_keywords=["FastAPI", "PostgreSQL", "Docker", "REST APIs"],
                relevant_project_types=["Production REST API with tests"],
                relevant_certifications=["AWS Cloud Practitioner"],
            )
        if response_schema is JobGapAnalysisLLM:
            return JobGapAnalysisLLM(
                readiness_summary="Strong Python & Postgres base; add Docker containerization.",
                skills_to_improve=["PostgreSQL indexing", "API testing"],
                experience_gaps=["No deployed containerized production service listed"],
                recommended_projects=[
                    RecommendedProject(
                        title="Dockerized FastAPI + Postgres Service",
                        description="Containerize a REST API with Alembic migrations.",
                        skills_covered=["Docker", "PostgreSQL"],
                        priority="high",
                    )
                ],
                recommended_certifications=[
                    RecommendedCertification(
                        name="AWS Certified Cloud Practitioner",
                        issuer="AWS",
                        reason="Optional baseline cloud credential.",
                        is_optional=True,
                    )
                ],
                action_items=[
                    ActionSuggestion(
                        title="Learn Docker Compose",
                        detail="Containerize your backend and database locally.",
                        priority="high",
                        is_mandatory=True,
                    )
                ],
            )
        raise AssertionError(f"Unexpected schema: {response_schema}")


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def test_skill_alias_normalization_and_matching() -> None:
    assert canonicalize_skill("  Postgres ") == "postgresql"
    assert canonicalize_skill("JS") == "javascript"

    result = match_skills_against_profile(
        profile_skill_names=["Python", "Postgres", "JS"],
        mandatory_required=["Python", "PostgreSQL", "Docker"],
        preferred_required=["JavaScript", "Redis"],
    )
    assert result["possessed_skills"] == ["Python", "PostgreSQL", "JavaScript"]
    assert result["missing_mandatory_skills"] == ["Docker"]
    assert result["missing_preferred_skills"] == ["Redis"]


async def test_gemini_provider_uses_header_key_and_retries_invalid_json(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_requests: list[tuple[str, dict[str, str]]] = []
    call_count = 0

    async def fake_post(self: httpx.AsyncClient, url: str, headers: dict, json: dict) -> Any:
        nonlocal call_count
        call_count += 1
        captured_requests.append((url, headers))
        if call_count == 1:
            text_out = "not valid json"
        else:
            text_out = '```json\n{"answer": "ok"}\n```'
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": text_out}]}}]},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    provider = GeminiLLMProvider(model="gemini-2.5-flash", api_key="SUPER_SECRET_KEY")
    parsed = await provider.generate_structured(
        system_prompt="Return JSON",
        user_prompt="Hello",
        response_schema=_SimpleSchema,
    )
    assert parsed.answer == "ok"
    assert call_count == 2
    for url, headers in captured_requests:
        # API key must live in header, NEVER in query string URL
        assert "SUPER_SECRET_KEY" not in url
        assert headers["x-goog-api-key"] == "SUPER_SECRET_KEY"


@pytest.fixture
async def jobs_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, Any], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'jobs.db'}"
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
    app.dependency_overrides[_get_provider] = lambda: _FakeLLMProvider()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client, app

    app.dependency_overrides.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _register(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    assert _active_sf is not None
    res = await register_verified_user(
        client, _active_sf, full_name="Candidate", email=email, password="StrongPassword123!"
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_job_analyze_rerun_isolation_and_delete(jobs_env: Any) -> None:
    client, _ = jobs_env
    headers_a = await _register(client, "job_a@example.com")
    headers_b = await _register(client, "job_b@example.com")

    # Add Python & Postgres (alias!) to Candidate A's profile
    await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "Python", "category": "language"},
    )
    await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "Postgres", "category": "database"},
    )

    # Analyze a pasted JD
    create_res = await client.post(
        "/api/v1/jobs/analyze",
        headers=headers_a,
        json={
            "title": "Backend Engineer",
            "company_name": "Acme Tech",
            "industry": "SaaS",
            "experience_level": "fresher",
            "raw_description": "Seeking Python, PostgreSQL, Docker experience. Redis preferred.",
        },
    )
    assert create_res.status_code == 201, create_res.text
    job = create_res.json()
    job_id = job["id"]

    assert job["source_type"] == "pasted_jd"
    assert len(job["guidance_reports"]) == 1
    first_report = job["guidance_reports"][0]
    assert first_report["possessed_skills"] == ["Python", "PostgreSQL"]
    assert first_report["missing_mandatory_skills"] == ["Docker"]
    assert first_report["missing_preferred_skills"] == ["Redis", "JavaScript"]

    # Add Docker to profile and re-run guidance -> missing mandatory drops to []
    await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "Docker", "category": "tool"},
    )
    rerun_res = await client.post(f"/api/v1/jobs/{job_id}/guidance", headers=headers_a)
    assert rerun_res.status_code == 201
    second_report = rerun_res.json()
    assert second_report["missing_mandatory_skills"] == []
    assert second_report["profile_snapshot_hash"] != first_report["profile_snapshot_hash"]

    # Cross-user isolation
    assert (await client.get(f"/api/v1/jobs/{job_id}", headers=headers_b)).status_code == 404
    assert (await client.delete(f"/api/v1/jobs/{job_id}", headers=headers_b)).status_code == 404

    # List & Delete
    list_res = await client.get("/api/v1/jobs", headers=headers_a)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    del_res = await client.delete(f"/api/v1/jobs/{job_id}", headers=headers_a)
    assert del_res.status_code == 204
    assert (await client.get(f"/api/v1/jobs/{job_id}", headers=headers_a)).status_code == 404


async def test_unconfigured_llm_returns_honest_503_without_fake_data(jobs_env: Any) -> None:
    client, app = jobs_env
    app.dependency_overrides[_get_provider] = lambda: GeminiLLMProvider(
        model="gemini-2.5-flash",
        api_key=None,
    )
    headers = await _register(client, "nokey@example.com")
    res = await client.post(
        "/api/v1/jobs/analyze",
        headers=headers,
        json={"title": "Data Scientist"},
    )
    assert res.status_code == 503
    assert "not configured" in json.dumps(res.json()).lower()
    # Ensure no fake target job was saved
    list_res = await client.get("/api/v1/jobs", headers=headers)
    assert list_res.json() == []
