"""Phase 2 tests: anti-fabrication guardrails, Mode B customize, Job Discovery & Rejections."""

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

from app.ai.guardrails import validate_bullet_rewrite, verify_rejection_quotes
from app.ai.llm_client import BaseLLMProvider
from app.ai.prompts.rejection_email_v1 import (
    ConfirmedReasonItem,
    PossibleReasonItem,
    RejectionEmailLLM,
)
from app.ai.prompts.resume_customize_v1 import BulletRewriteItem, ResumeCustomizationLLM
from app.api.v1.rejections import _get_provider as get_rejection_provider
from app.api.v1.resumes import _get_customize_provider
from app.core.database import Base, get_db
from app.main import create_app
from app.services.job_connectors import (
    parse_ashby_payload,
    parse_greenhouse_payload,
    parse_lever_payload,
)
from tests.helpers import register_verified_user, reset_auth_limiters

_active_sf: async_sessionmaker[AsyncSession] | None = None


class _FakePhase2LLM(BaseLLMProvider):
    provider_name = "gemini"

    def __init__(self, *, mode: str = "verified") -> None:
        super().__init__(model="gemini-test", api_key="test-key")
        self.mode = mode

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[Any],
        temperature: float = 0.1,
    ) -> Any:
        if response_schema is ResumeCustomizationLLM:
            return ResumeCustomizationLLM(
                rewrites=[
                    BulletRewriteItem(
                        source_bullet_id="b1",
                        suggested_text=(
                            "Built scalable FastAPI endpoints improving throughput by 40%"
                        ),
                        reason="Stronger action verb (introduces new metric to trigger warning)",
                    ),
                    BulletRewriteItem(
                        source_bullet_id="non_existent_id",
                        suggested_text="Should be discarded by guardrail!",
                        reason="Hallucinated source ID",
                    ),
                ]
            )
        if response_schema is RejectionEmailLLM:
            if self.mode == "generic":
                return RejectionEmailLLM(
                    confirmed_reasons=[],
                    possible_reasons=[],
                    recommendations=["Keep applying with tailored resumes."],
                )
            return RejectionEmailLLM(
                confirmed_reasons=[
                    ConfirmedReasonItem(
                        reason="Insufficient production Kubernetes experience",
                        exact_quote="lacked hands-on Kubernetes experience",
                    ),
                    ConfirmedReasonItem(
                        reason="Hallucinated salary mismatch",
                        exact_quote="this quote does not exist anywhere in the email",
                    ),
                ],
                possible_reasons=[
                    PossibleReasonItem(
                        reason="Stronger competition for senior scope",
                        rationale="Role may have attracted more senior applicants.",
                    )
                ],
                recommendations=["Add a deployed Kubernetes project if targeting this role."],
            )
        raise AssertionError(f"Unexpected schema: {response_schema}")


def test_anti_fabrication_bullet_guardrail_flags_new_metrics() -> None:
    diff = validate_bullet_rewrite(
        source_bullet_id="b1",
        original_text="Built FastAPI endpoints for user profiles.",
        suggested_text="Built FastAPI endpoints serving 10000 users and cutting latency by 45%.",
        reason="Improved clarity",
    )
    assert len(diff["fabrication_warnings"]) == 1
    assert "45%" in diff["fabrication_warnings"][0]
    assert "10000" in diff["fabrication_warnings"][0]


def test_quote_verifier_keeps_real_quotes_and_downgrades_fake_quotes() -> None:
    email = "Thank you for applying. Unfortunately you lacked hands-on Kubernetes experience."
    det_status, confirmed, possible, note = verify_rejection_quotes(
        raw_email_text=email,
        candidate_confirmed=[
            {"reason": "Missing K8s", "exact_quote": "lacked hands-on Kubernetes experience"},
            {"reason": "Fake reason", "exact_quote": "not actually in email text"},
        ],
        existing_possible=[],
    )
    assert det_status == "confirmed_reasons_found"
    assert len(confirmed) == 1
    assert confirmed[0]["reason"] == "Missing K8s"
    assert len(possible) == 1
    assert possible[0]["source"] == "ai_hypothesis_downgraded"
    assert "downgraded" in note.lower()


def test_official_job_board_parsers() -> None:
    gh = parse_greenhouse_payload(
        "acme",
        {
            "jobs": [
                {
                    "id": 101,
                    "title": "Backend Engineer",
                    "location": {"name": "Remote - India"},
                    "absolute_url": "https://boards.greenhouse.io/acme/jobs/101",
                    "content": "<p>Python &amp; PostgreSQL</p>",
                }
            ]
        },
    )
    assert gh[0].work_mode == "Remote"
    assert "Python & PostgreSQL" in gh[0].raw_description

    lv = parse_lever_payload(
        "acme",
        [
            {
                "id": "abc",
                "text": "ML Intern",
                "categories": {"location": "Bengaluru"},
                "workplaceType": "hybrid",
                "hostedUrl": "https://jobs.lever.co/acme/abc",
                "descriptionPlain": "PyTorch and Python",
            }
        ],
    )
    assert lv[0].title == "ML Intern"

    ab = parse_ashby_payload(
        "acme",
        {
            "jobs": [
                {
                    "id": "xyz",
                    "title": "Fullstack Engineer",
                    "location": "Remote",
                    "isRemote": True,
                    "jobUrl": "https://jobs.ashbyhq.com/acme/xyz",
                    "descriptionPlain": "React and TypeScript",
                }
            ]
        },
    )
    assert ab[0].work_mode == "Remote"


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def p2_env(tmp_path: Path) -> AsyncGenerator[tuple[httpx.AsyncClient, Any], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'phase2.db'}"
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
    app.dependency_overrides[_get_customize_provider] = lambda: _FakePhase2LLM()
    app.dependency_overrides[get_rejection_provider] = lambda: _FakePhase2LLM()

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


async def test_mode_b_customize_and_apply_diff_drops_unknown_source_id(p2_env: Any) -> None:
    client, _ = p2_env
    headers = await _register(client, "modeb@example.com")

    await client.post(
        "/api/v1/profile/experiences",
        headers=headers,
        json={
            "experience_type": "internship",
            "company": "Acme",
            "role_title": "Intern",
            "bullets": [{"id": "b1", "text": "Built FastAPI endpoints."}],
        },
    )
    r_res = await client.post(
        "/api/v1/resumes",
        headers=headers,
        json={"title": "My Resume", "populate_from_profile": True},
    )
    resume_id = r_res.json()["id"]

    cust_res = await client.post(
        f"/api/v1/resumes/{resume_id}/customize",
        headers=headers,
        json={
            "target_role": "Backend Engineer",
            "job_description": "Seeking FastAPI developer with scalable API experience.",
        },
    )
    assert cust_res.status_code == 201, cust_res.text
    v2 = cust_res.json()
    assert v2["version_number"] == 2
    # Hallucinated 'non_existent_id' must be discarded
    assert len(v2["customization_diff"]) == 1
    diff = v2["customization_diff"][0]
    assert diff["source_bullet_id"] == "b1"
    assert len(diff["fabrication_warnings"]) == 1

    # Accepting the suggestion updates the bullet cleanly
    apply_res = await client.post(
        f"/api/v1/resumes/{resume_id}/versions/{v2['id']}/apply-diff",
        headers=headers,
        json={"decisions": {"b1": "accept"}},
    )
    assert apply_res.status_code == 200
    applied = apply_res.json()
    assert applied["customization_diff"][0]["status"] == "accepted"
    assert "40%" in applied["content_json"]["experiences"][0]["bullets"][0]["text"]


async def test_job_discovery_manual_bookmark_match_and_sources(p2_env: Any) -> None:
    client, _ = p2_env
    headers = await _register(client, "disc@example.com")

    sources_res = await client.get("/api/v1/discovery/sources")
    assert sources_res.status_code == 200
    slugs = {s["slug"] for s in sources_res.json()}
    assert {"greenhouse", "lever", "ashby", "adzuna", "manual"}.issubset(slugs)

    await client.post(
        "/api/v1/profile/skills",
        headers=headers,
        json={"name": "Python", "category": "language"},
    )

    manual_res = await client.post(
        "/api/v1/discovery/manual",
        headers=headers,
        json={
            "platform_label": "LinkedIn",
            "title": "Python Backend Developer",
            "company_name": "TechCorp",
            "apply_url": "https://www.linkedin.com/jobs/view/123456",
            "raw_description": "Must know Python, FastAPI, PostgreSQL, and Docker.",
        },
    )
    assert manual_res.status_code == 201, manual_res.text
    job_id = manual_res.json()["id"]

    # Bookmark & match
    assert (
        await client.post(f"/api/v1/discovery/jobs/{job_id}/save", headers=headers)
    ).status_code == 201

    list_res = await client.get("/api/v1/discovery/jobs?q=Python", headers=headers)
    assert list_res.status_code == 200
    assert list_res.json()[0]["is_saved"] is True

    match_res = await client.post(f"/api/v1/discovery/jobs/{job_id}/match", headers=headers)
    assert match_res.status_code == 200
    assert "python" in match_res.json()["matching_skills"]
    assert "docker" in match_res.json()["missing_mandatory_skills"]


async def test_rejection_email_analysis_verified_vs_generic(p2_env: Any) -> None:
    client, app = p2_env
    headers = await _register(client, "rej@example.com")

    res = await client.post(
        "/api/v1/rejections/analyze-email",
        headers=headers,
        json={
            "company_name": "CloudCo",
            "job_role": "Platform Engineer",
            "raw_email_text": (
                "Hi, thank you for interviewing. We are unable to proceed because "
                "you lacked hands-on Kubernetes experience."
            ),
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["determination_status"] == "confirmed_reasons_found"
    assert len(body["confirmed_reasons"]) == 1
    assert any(p["source"] == "ai_hypothesis_downgraded" for p in body["possible_reasons"])

    # Generic template email -> insufficient_evidence
    app.dependency_overrides[get_rejection_provider] = lambda: _FakePhase2LLM(mode="generic")
    gen_res = await client.post(
        "/api/v1/rejections/analyze-email",
        headers=headers,
        json={
            "company_name": "BigCo",
            "raw_email_text": (
                "Thank you for your interest. We decided to move forward with other candidates."
            ),
        },
    )
    assert gen_res.status_code == 201
    assert gen_res.json()["determination_status"] == "insufficient_evidence"
