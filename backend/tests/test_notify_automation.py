"""Tests for HireProof Notify event automation, retry queue, and campaign worker."""

from collections.abc import AsyncGenerator
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.ai.llm_client import BaseLLMProvider
from app.ai.prompts.roadmap_v1 import CareerRoadmapLLM, RoadmapItemLLM
from app.api.v1.roadmap import _get_provider
from app.core.config import Settings
from app.core.database import Base, dispose_async_engine, get_db
from app.core.security import hash_password
from app.main import create_app
from app.models.notify import (
    EmailCampaign,
    EmailDeliveryLog,
    EmailUnsubscribeRecord,
    MarketingConsent,
    NotificationPreference,
)
from app.models.phase3 import CandidateIntelligenceReport
from app.models.phase4 import CompanyProfile, RecruiterAccessGrant, RecruiterJobPosting
from app.models.user import User
from app.services.campaign_worker import process_due_campaigns
from app.services.notify_dispatcher import dispatch_event_email, retry_failed_deliveries
from app.services.notify_providers import DeliveryResult
from app.services.profile_service import get_or_create_profile


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


class _FakeRoadmapLLM(BaseLLMProvider):
    provider_name = "mock"

    def __init__(self) -> None:
        super().__init__(model="mock-roadmap", api_key="mock-key")

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[Any],
        temperature: float = 0.2,
    ) -> Any:
        return CareerRoadmapLLM(
            title="Backend Mastery Plan",
            duration_weeks=4,
            items=[
                RoadmapItemLLM(
                    week_number=1,
                    category="skill",
                    priority="high",
                    title="Master FastAPI",
                    description="Build async REST endpoints.",
                ),
                RoadmapItemLLM(
                    week_number=2,
                    category="project",
                    priority="high",
                    title="Build Portfolio API",
                    description="Deploy with PostgreSQL.",
                ),
            ],
        )


def _configured_email_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
        "email_provider": "resend",
        "resend_api_key": SecretStr("re_mock_key_never_logged"),
        "email_from": "no-reply@example.com",
        "email_from_name": "HireProof AI",
        "email_max_retries": 3,
        "email_rate_limit_per_second": 5,
        "email_campaign_worker_enabled": False,
        "secret_key": SecretStr("s" * 40),
    }
    defaults.update(overrides)
    return Settings(**defaults)


@pytest.fixture
async def auto_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'notify_auto.db'}"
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
    app.dependency_overrides[_get_provider] = lambda: _FakeRoadmapLLM()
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
) -> tuple[dict[str, str], str]:
    async with session_factory() as db:
        user = User(
            email=email,
            full_name=name,
            password_hash=hash_password("StrongPassword123!"),
            account_role=role,
            is_active=True,
            email_verified_at=datetime.now(UTC),
        )
        db.add(user)
        await db.commit()
    res = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]["id"]


async def test_all_seven_events_dispatch_emails_and_preserve_confidentiality(
    auto_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = auto_env
    cfg = _configured_email_settings()
    sent_payloads: list[dict[str, Any]] = []

    async def _mock_send(**kwargs: Any) -> DeliveryResult:
        sent_payloads.append(kwargs)
        return DeliveryResult(ok=True, provider="resend")

    # Seed admin user
    async with session_factory() as db:
        db.add(
            User(
                email="admin@example.com",
                full_name="Platform Admin",
                password_hash=hash_password("AdminStrongPassword!99"),
                account_role="admin",
                is_active=True,
                email_verified_at=datetime.now(UTC),
            )
        )
        await db.commit()

    cand_h, cand_id = await _register(
        client, session_factory, email="cand@example.com", name="Asha Candidate", role="candidate"
    )
    rec_h, rec_id = await _register(
        client, session_factory, email="rec@example.com", name="Ravi Recruiter", role="recruiter"
    )
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminStrongPassword!99"},
    )
    assert admin_login.status_code == 200
    admin_h = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Setup recruiter company + job posting + active candidate consent grant
    rec_prof = await client.post(
        "/api/v1/recruiter/profile",
        headers=rec_h,
        json={"company_name": "HireCorp", "industry": "Software"},
    )
    assert rec_prof.status_code == 201
    async with session_factory() as db:
        comp = (await db.execute(select(CompanyProfile))).scalar_one()
        cand_user = (
            await db.execute(select(User).where(User.email == "cand@example.com"))
        ).scalar_one()
        rec_user = (
            await db.execute(select(User).where(User.email == "rec@example.com"))
        ).scalar_one()
        posting = RecruiterJobPosting(
            recruiter_user_id=rec_user.id,
            company_id=comp.id,
            title="Python Engineer",
            description="FastAPI + PostgreSQL",
            mandatory_skills=["Python"],
            preferred_skills=["FastAPI"],
        )
        cand_profile = await get_or_create_profile(db, cand_user.id)
        report = CandidateIntelligenceReport(
            user_id=cand_user.id,
            profile_id=cand_profile.id,
            target_role="Python Engineer",
            summary="Structured test intelligence report.",
            provenance_note="Test provenance.",
        )
        db.add_all([posting, report])
        await db.flush()
        db.add(
            RecruiterAccessGrant(
                candidate_user_id=cand_user.id,
                recruiter_user_id=rec_user.id,
                report_id=report.id,
                allowed_sections=["summary"],
                expires_at=datetime.now(UTC) + timedelta(days=7),
            )
        )
        await db.commit()
        comp_id = str(comp.id)
        posting_id = str(posting.id)

    with (
        patch(
            "app.services.notify_dispatcher.get_async_session_factory",
            return_value=session_factory,
        ),
        patch("app.services.notify_dispatcher.get_settings", return_value=cfg),
        patch("app.services.notify_dispatcher.send_email_via_provider", side_effect=_mock_send),
    ):
        # 1. Application submitted
        app_res = await client.post(
            "/api/v1/applications",
            headers=cand_h,
            json={
                "company_name": "HireCorp",
                "job_role": "Python Engineer",
                "applied_date": str(date.today()),
                "status": "applied",
            },
        )
        assert app_res.status_code == 201
        app_id = app_res.json()["id"]

        # 2. Application status changed
        upd = await client.patch(
            f"/api/v1/applications/{app_id}",
            headers=cand_h,
            json={"status": "interview"},
        )
        assert upd.status_code == 200

        # 3. Connection request + accept + interview invitation via Connect message
        creq = await client.post(
            "/api/v1/connect/connections/requests",
            headers=rec_h,
            json={"receiver_id": cand_id, "note": "Let's connect"},
        )
        assert creq.status_code == 201
        req_id = creq.json()["id"]
        cacc = await client.post(
            f"/api/v1/connect/connections/requests/{req_id}/accept",
            headers=cand_h,
        )
        assert cacc.status_code == 200
        inv = await client.post(
            "/api/v1/connect/messages",
            headers=rec_h,
            json={
                "recipient_id": cand_id,
                "message_type": "interview_invitation",
                "body": "Join us Tuesday at 10 AM.",
            },
        )
        assert inv.status_code == 201

        # 4. Interview invitation via MatchAI + Recruiter Feedback (shared vs private)
        matches = await client.get(
            f"/api/v1/matchai/recruiter/jobs/{posting_id}/candidates",
            headers=rec_h,
        )
        assert matches.status_code == 200
        match_id = matches.json()[0]["match_id"]
        m_act = await client.post(
            f"/api/v1/matchai/recruiter/matches/{match_id}/action",
            headers=rec_h,
            json={"invitation_status": "invited_to_interview"},
        )
        assert m_act.status_code == 200

        fb_shared = await client.post(
            "/api/v1/matchai/recruiter/feedback",
            headers=rec_h,
            json={
                "recruiter_job_id": posting_id,
                "candidate_user_id": cand_id,
                "target_requirement": "FastAPI",
                "category": "insufficient_project_evidence",
                "explanation": "Add one deployed FastAPI project demonstrating REST APIs.",
                "confidential_internal_note": "SUPER_SECRET_INTERNAL_NOTE_NEVER_EMAIL",
                "shared_with_candidate": True,
            },
        )
        assert fb_shared.status_code == 201
        fb_private = await client.post(
            "/api/v1/matchai/recruiter/feedback",
            headers=rec_h,
            json={
                "recruiter_job_id": posting_id,
                "candidate_user_id": cand_id,
                "target_requirement": "SQL",
                "category": "experience_gap",
                "explanation": "Internal observation only, not shared with candidate.",
                "shared_with_candidate": False,
            },
        )
        assert fb_private.status_code == 201

        # 5. Roadmap created + 50% / 100% milestone updates
        rm = await client.post(
            "/api/v1/roadmaps/generate",
            headers=cand_h,
            json={"target_role": "Backend Engineer", "missing_skills": ["FastAPI"]},
        )
        assert rm.status_code == 201
        rm_id = rm.json()["id"]
        item0_id = rm.json()["items"][0]["id"]
        t1 = await client.patch(
            f"/api/v1/roadmaps/{rm_id}/items/{item0_id}",
            headers=cand_h,
            json={"is_completed": True},
        )
        assert t1.status_code == 200

        # 6. Company verification updated
        ver = await client.patch(
            f"/api/v1/admin/companies/{comp_id}/verify",
            headers=admin_h,
            json={"is_verified": True},
        )
        assert ver.status_code == 200

    async with session_factory() as db:
        logs = (await db.execute(select(EmailDeliveryLog))).scalars().all()
        templates = {x.template_key for x in logs}
        assert {
            "job_application_submitted",
            "application_update",
            "connection_request",
            "connection_accepted",
            "interview_invitation",
            "recruiter_feedback",
            "roadmap_recommendation",
            "company_update",
        }.issubset(templates)
        assert all(x.status == "sent" for x in logs)
        # Private feedback (shared=False) must NOT have generated a second feedback email
        assert len([x for x in logs if x.template_key == "recruiter_feedback"]) == 1
        # Confidential note must NEVER appear in any outbound email payload
        for p in sent_payloads:
            assert "SUPER_SECRET_INTERNAL_NOTE_NEVER_EMAIL" not in p["html_body"]
            assert "SUPER_SECRET_INTERNAL_NOTE_NEVER_EMAIL" not in p["text_body"]
        # Both Connect & MatchAI interview invites recorded
        assert len([x for x in logs if x.template_key == "interview_invitation"]) == 2
        # Company verification emailed the recruiter
        co_logs = [x for x in logs if x.template_key == "company_update"]
        assert len(co_logs) == 1 and co_logs[0].recipient_email == "rec@example.com"


async def test_provider_failure_never_breaks_app_transactions_and_retries(
    auto_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = auto_env
    cfg = _configured_email_settings(email_max_retries=2)

    cand_h, cand_id = await _register(
        client,
        session_factory,
        email="failcand@example.com",
        name="Fail Candidate",
        role="candidate",
    )

    with (
        patch(
            "app.services.notify_dispatcher.get_async_session_factory",
            return_value=session_factory,
        ),
        patch("app.services.notify_dispatcher.get_settings", return_value=cfg),
        patch(
            "app.services.notify_dispatcher.send_email_via_provider",
            new=AsyncMock(side_effect=RuntimeError("Resend outage")),
        ),
        patch("app.services.notify_dispatcher.asyncio.sleep", new=AsyncMock()),
    ):
        app_res = await client.post(
            "/api/v1/applications",
            headers=cand_h,
            json={
                "company_name": "Acme",
                "job_role": "SDE",
                "applied_date": str(date.today()),
                "status": "applied",
            },
        )
        # Application transaction succeeds despite provider crash!
        assert app_res.status_code == 201

    async with session_factory() as db:
        log = (await db.execute(select(EmailDeliveryLog))).scalar_one()
        assert log.status == "failed"
        assert log.attempts == 2
        assert "Unexpected delivery error" in (log.error_summary or "")

        # Verify marketing unsubscribe does NOT suppress transactional emails
        db.add(
            EmailUnsubscribeRecord(
                email="failcand@example.com",
                token_hash="a" * 64,
                unsubscribed_at=datetime.now(UTC),
            )
        )
        await db.commit()

        # Separation invariant: marketing category rejected on event dispatcher
        with pytest.raises(ValueError):
            await dispatch_event_email(
                db,
                idempotency_key="bad-mkt",
                user_id=log.user_id,  # type: ignore[arg-type]
                template_key="product_announcement",
                category="marketing",
                subject="Promo",
                heading="Promo",
                body_text="Promo",
                settings=cfg,
            )

        # Retry succeeds when provider recovers (even though user unsubscribed from marketing)
        cfg_more = _configured_email_settings(email_max_retries=3)
        stats = await retry_failed_deliveries(
            db,
            settings=cfg_more,
            send_fn=AsyncMock(return_value=DeliveryResult(ok=True, provider="resend")),
            sleep_fn=AsyncMock(),
        )
        assert stats["retried"] == 1
        assert stats["sent"] == 1
        refreshed = (await db.execute(select(EmailDeliveryLog))).scalar_one()
        assert refreshed.status == "sent"
        assert refreshed.attempts == 3

        # Unconfigured provider records `failed` honestly — NEVER `sent`
        unconf = Settings(email_provider="none")
        res_unconf = await dispatch_event_email(
            db,
            idempotency_key="unconf-key",
            user_id=log.user_id,  # type: ignore[arg-type]
            template_key="application_update",
            category="transactional",
            subject="Update",
            heading="Update",
            body_text="Update body",
            settings=unconf,
        )
        assert res_unconf is not None and res_unconf.status == "failed"
        assert cand_id is not None


async def test_campaign_worker_consent_suppression_duplicates_ratelimit_and_cancel(
    auto_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = auto_env

    # Admin + 4 users covering consent matrix
    async with session_factory() as db:
        db.add(
            User(
                email="admin@example.com",
                full_name="Owner Admin",
                password_hash=hash_password("AdminStrongPassword!99"),
                account_role="admin",
                is_active=True,
                email_verified_at=datetime.now(UTC),
            )
        )
        await db.commit()

    _, u_opted_in = await _register(
        client, session_factory, email="optin@example.com", name="Opted In", role="candidate"
    )
    _, u_no_consent = await _register(
        client, session_factory, email="noconsent@example.com", name="No Consent", role="candidate"
    )
    _, u_unsub = await _register(
        client, session_factory, email="unsub@example.com", name="Unsubbed", role="candidate"
    )
    _, u_bounced = await _register(
        client, session_factory, email="bounced@example.com", name="Bounced", role="candidate"
    )

    async with session_factory() as db:
        import uuid

        for uid_str, email, promo_flag, consent_val in [
            (u_opted_in, "optin@example.com", True, True),
            (u_no_consent, "noconsent@example.com", False, False),
            (u_unsub, "unsub@example.com", True, True),
            (u_bounced, "bounced@example.com", True, True),
        ]:
            uid = uuid.UUID(uid_str)
            db.add(NotificationPreference(user_id=uid, marketing_promotions=promo_flag))
            db.add(MarketingConsent(user_id=uid, email=email, consented=consent_val))

        db.add(
            EmailUnsubscribeRecord(
                email="unsub@example.com",
                token_hash="b" * 64,
                unsubscribed_at=datetime.now(UTC),
            )
        )
        db.add(
            EmailDeliveryLog(
                idempotency_key="prior-bounce",
                recipient_email="bounced@example.com",
                template_key="product_announcement",
                category="marketing",
                provider="resend",
                status="bounced",
                attempts=1,
            )
        )
        now = datetime.now(UTC)
        c_due = EmailCampaign(
            name="Due Launch Promo",
            subject="What is new in HireProof AI",
            body_text="Check out our latest career intelligence tools.",
            category="marketing",
            status="scheduled",
            scheduled_at=now - timedelta(minutes=5),
        )
        c_future = EmailCampaign(
            name="Future Promo",
            subject="Later",
            body_text="Scheduled for tomorrow.",
            category="marketing",
            status="scheduled",
            scheduled_at=now + timedelta(days=1),
        )
        c_paused = EmailCampaign(
            name="Paused Promo",
            subject="Paused",
            body_text="Should not send.",
            category="marketing",
            status="paused",
        )
        c_cancelled = EmailCampaign(
            name="Cancelled Promo",
            subject="Cancelled",
            body_text="Should never send.",
            category="marketing",
            status="cancelled",
            cancelled_at=now,
        )
        db.add_all([c_due, c_future, c_paused, c_cancelled])
        await db.commit()
        c_due_id = c_due.id
        c_cancelled_id = str(c_cancelled.id)

        # 1. Unconfigured provider skips honestly (never sends or corrupts status)
        unconf_stats = await process_due_campaigns(db, settings=Settings(email_provider="none"))
        assert unconf_stats["skipped_reason"] == "email_provider_not_configured"
        assert unconf_stats["sent"] == 0

        # 2. Configured mock send targets ONLY optin@example.com and completes due campaign
        cfg = _configured_email_settings(email_rate_limit_per_second=4)
        delivered_to: list[str] = []
        captured_bodies: list[dict[str, Any]] = []
        sleeps: list[float] = []

        async def _send_mock(**kwargs: Any) -> DeliveryResult:
            delivered_to.append(kwargs["to_email"])
            captured_bodies.append(kwargs)
            return DeliveryResult(ok=True, provider="resend")

        async def _sleep_mock(delay: float) -> None:
            sleeps.append(delay)

        stats = await process_due_campaigns(
            db, now=now, settings=cfg, send_fn=_send_mock, sleep_fn=_sleep_mock
        )
        assert stats["campaigns_processed"] == 1
        assert stats["sent"] == 1
        assert delivered_to == ["optin@example.com"]
        assert "unsubscribe=" in captured_bodies[0]["html_body"].lower()
        assert "unsubscribe:" in captured_bodies[0]["text_body"].lower()
        refreshed_due = await db.get(EmailCampaign, c_due_id)
        assert refreshed_due is not None and refreshed_due.status == "completed"
        assert refreshed_due.sent_count == 1

        # 3. Duplicate prevention: re-activating & re-running skips already-sent recipient
        refreshed_due.status = "active"
        await db.commit()
        stats2 = await process_due_campaigns(
            db, now=now, settings=cfg, send_fn=_send_mock, sleep_fn=_sleep_mock
        )
        assert stats2["sent"] == 0
        assert stats2["skipped_duplicates"] == 1

        # 4. Rate-limit pacing executes between sends when multiple recipients are opted in
        _, u2_id_str = await _register(
            client, session_factory, email="optin2@example.com", name="Opted In 2", role="candidate"
        )
        u2_id = uuid.UUID(u2_id_str)
        db.add(NotificationPreference(user_id=u2_id, marketing_promotions=True))
        db.add(MarketingConsent(user_id=u2_id, email="optin2@example.com", consented=True))
        c_pace = EmailCampaign(
            name="Paced Promo",
            subject="Paced",
            body_text="Checking rate limit pacing.",
            category="marketing",
            status="active",
        )
        db.add(c_pace)
        await db.commit()
        await process_due_campaigns(
            db, now=now, settings=cfg, send_fn=_send_mock, sleep_fn=_sleep_mock
        )
        assert len(sleeps) >= 1 and sleeps[0] == pytest.approx(0.25)

        # 5. Mid-run pause halts delivery before the next recipient
        c_halt = EmailCampaign(
            name="Halt Mid Run",
            subject="Stop Halfway",
            body_text="Testing pause mid-flight.",
            category="marketing",
            status="active",
        )
        db.add(c_halt)
        await db.commit()
        halt_sent: list[str] = []

        async def _send_then_pause(**kwargs: Any) -> DeliveryResult:
            halt_sent.append(kwargs["to_email"])
            c_ref = await db.get(EmailCampaign, c_halt.id)
            assert c_ref is not None
            c_ref.status = "paused"
            await db.commit()
            return DeliveryResult(ok=True, provider="resend")

        halt_stats = await process_due_campaigns(
            db, now=now, settings=cfg, send_fn=_send_then_pause, sleep_fn=_sleep_mock
        )
        assert len(halt_sent) == 1
        assert halt_stats["halted_by_status_change"] == 1

    # 5. Cancelled campaign cannot be resumed via Admin API; non-admin gets 403
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminStrongPassword!99"},
    )
    admin_h = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    cand_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "optin@example.com", "password": "StrongPassword123!"},
    )
    cand_h = {"Authorization": f"Bearer {cand_login.json()['access_token']}"}

    assert (
        await client.post("/api/v1/notify/admin/campaigns/process", headers=cand_h)
    ).status_code == 403
    assert (
        await client.post("/api/v1/notify/admin/deliveries/retry", headers=cand_h)
    ).status_code == 403
    res_resume = await client.patch(
        f"/api/v1/notify/admin/campaigns/{c_cancelled_id}",
        headers=admin_h,
        json={"status": "active"},
    )
    assert res_resume.status_code == 409
