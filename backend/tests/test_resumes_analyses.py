"""Slices 1.6–1.7 tests: Resume Builder, XSS-safe HTML, real PDF export, Analyzer & Dashboard."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import fitz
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
from app.ai.prompts.resume_analysis_v1 import (
    AnalysisRecommendation,
    ResumeAnalysisLLM,
    ResumeSubScores,
)
from app.api.v1.analyses import _get_provider
from app.core.database import Base, get_db
from app.main import create_app
from tests.helpers import register_verified_user, reset_auth_limiters

_active_sf: async_sessionmaker[AsyncSession] | None = None


class _FakeAnalysisLLM(BaseLLMProvider):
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
        assert response_schema is ResumeAnalysisLLM
        return ResumeAnalysisLLM(
            compatibility_score=78,
            sub_scores=ResumeSubScores(
                ats_readability=90,
                keyword_relevance=75,
                technical_skill_match=80,
                education_relevance=85,
                experience_relevance=65,
                project_relevance=75,
            ),
            matching_skills=["Python", "FastAPI"],
            missing_mandatory_skills=["Docker"],
            missing_preferred_skills=["Redis"],
            weak_sections=["Experience bullets lack measurable outcomes"],
            missing_information=["GitHub repository links"],
            recommendations=[
                AnalysisRecommendation(
                    title="Highlight Docker experience",
                    detail="Only add Docker if you have genuinely used it.",
                    priority="high",
                    section="skills",
                )
            ],
        )


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def resume_env(tmp_path: Path) -> AsyncGenerator[httpx.AsyncClient, None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'resumes.db'}"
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
    app.dependency_overrides[_get_provider] = lambda: _FakeAnalysisLLM()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client

    app.dependency_overrides.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _register(client: httpx.AsyncClient, email: str, name: str = "Aarav") -> dict[str, str]:
    assert _active_sf is not None
    res = await register_verified_user(
        client, _active_sf, full_name=name, email=email, password="StrongPassword123!"
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_resume_builder_xss_safe_preview_pdf_analyzer_and_dashboard(
    resume_env: httpx.AsyncClient,
) -> None:
    client = resume_env
    headers_a = await _register(client, "resume_a@example.com", name="Aarav Sharma")
    headers_b = await _register(client, "resume_b@example.com", name="Other User")

    # Populate real profile facts (with an XSS test string in summary)
    await client.patch(
        "/api/v1/profile",
        headers=headers_a,
        json={
            "headline": "Backend Engineer",
            "summary": "Building APIs <script>alert(1)</script> cleanly.",
            "target_roles": ["Backend Engineer"],
        },
    )
    await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "Python", "category": "language"},
    )
    await client.post(
        "/api/v1/profile/skills",
        headers=headers_a,
        json={"name": "FastAPI", "category": "framework"},
    )

    # Create Mode A resume from profile
    create_res = await client.post(
        "/api/v1/resumes",
        headers=headers_a,
        json={
            "title": "Backend SWE",
            "target_role": "Backend Engineer",
            "template_key": "modern_clean",
            "populate_from_profile": True,
        },
    )
    assert create_res.status_code == 201, create_res.text
    resume = create_res.json()
    resume_id = resume["id"]
    version_id = resume["versions"][0]["id"]
    assert "Python" in resume["versions"][0]["content_json"]["skills"]

    # HTML preview must escape <script> tag
    html_res = await client.get(
        f"/api/v1/resumes/{resume_id}/versions/{version_id}/html",
        headers=headers_a,
    )
    assert html_res.status_code == 200
    assert "<script>" not in html_res.text
    assert "&lt;script&gt;" in html_res.text

    # PDF export produces valid text-selectable PDF readable by PyMuPDF
    pdf_res = await client.get(
        f"/api/v1/resumes/{resume_id}/versions/{version_id}/pdf",
        headers=headers_a,
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")

    with fitz.open(stream=pdf_res.content, filetype="pdf") as pdf_doc:
        extracted = "\n".join(page.get_text("text") for page in pdf_doc)
    assert "Aarav Sharma" in extracted
    assert "FastAPI" in extracted

    # Cross-user isolation
    assert (await client.get(f"/api/v1/resumes/{resume_id}", headers=headers_b)).status_code == 404
    assert (
        await client.delete(f"/api/v1/resumes/{resume_id}", headers=headers_b)
    ).status_code == 404

    # Analyze built resume version against JD
    ana_res = await client.post(
        "/api/v1/analyses/resume",
        headers=headers_a,
        json={
            "resume_version_id": version_id,
            "job_title": "Backend Engineer",
            "job_description": "Seeking Python, FastAPI, and Docker backend developer.",
        },
    )
    assert ana_res.status_code == 201, ana_res.text
    analysis = ana_res.json()
    assert analysis["compatibility_score"] == 78
    assert "NOT an employer's internal ATS score" in analysis["score_disclaimer"]
    assert analysis["missing_mandatory_skills"] == ["Docker"]

    # Dashboard summary reflects real DB counts
    dash_res = await client.get("/api/v1/dashboard/summary", headers=headers_a)
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["resumes_count"] == 1
    assert dash["analyses_count"] == 1
    assert dash["skills_count"] == 2
    assert dash["latest_compatibility_estimate"] == 78

    # Delete resume
    assert (
        await client.delete(f"/api/v1/resumes/{resume_id}", headers=headers_a)
    ).status_code == 204
