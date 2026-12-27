"""Tests for HireProof Notify: OTP, contacts, idempotency, marketing consent & admin console."""

from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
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

from app.core.config import Settings
from app.core.database import Base, get_db
from app.core.security import decode_access_token, hash_password
from app.main import create_app
from app.models.notify import EmailDeliveryLog, OTPChallenge, VerifiedContact
from app.models.user import User
from app.services.notify_providers import (
    DeliveryResult,
    normalize_phone_number,
    queue_and_log_email,
)
from tests.helpers import register_verified_user, reset_auth_limiters, verified_now


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def notify_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'notify.db'}"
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


def test_phone_validation_indian_and_e164() -> None:
    assert normalize_phone_number("9876543210") == "+919876543210"
    assert normalize_phone_number("+91 98765-43210") == "+919876543210"
    assert normalize_phone_number("+14155552671") == "+14155552671"
    assert normalize_phone_number("12345") is None
    assert normalize_phone_number("5123456789") is None


def test_resend_api_key_alias_and_seventeen_templates() -> None:
    from app.services.notify_providers import DEFAULT_TEMPLATES

    cfg = Settings(email_provider="resend", resend_api_key=SecretStr("re_live_alias_test"))
    assert cfg.is_email_configured is True
    assert cfg.get_active_email_key() == "re_live_alias_test"
    assert len(DEFAULT_TEMPLATES) == 17


async def test_brevo_smtp_adapter_starttls_and_secret_safety() -> None:
    import smtplib
    from unittest.mock import MagicMock

    from app.services.notify_providers import send_email_via_provider

    # Missing SMTP password -> NOT configured (honest failure)
    unconf = Settings(email_provider="brevo", smtp_username="user@smtp-brevo.com")
    assert unconf.is_email_configured is False
    fail_unconf = await send_email_via_provider(
        to_email="dest@example.com",
        subject="Test",
        html_body="<p>Hi</p>",
        text_body="Hi",
        settings=unconf,
    )
    assert fail_unconf.ok is False and fail_unconf.provider == "brevo"

    # Configured Brevo SMTP uses STARTTLS + login + send_message
    cfg = Settings(
        email_provider="brevo",
        smtp_host="smtp-relay.brevo.com",
        smtp_port=587,
        smtp_username="owner@smtp-brevo.com",
        smtp_password=SecretStr("xsmtpsib-super-secret-never-leak"),
        email_from="ujjwalkumarchoudhary337@gmail.com",
        email_from_name="HireProof AI",
    )
    assert cfg.is_email_configured is True

    mock_server = MagicMock()
    mock_smtp_cls = MagicMock()
    mock_smtp_cls.return_value.__enter__.return_value = mock_server

    with patch("app.services.notify_providers.smtplib.SMTP", mock_smtp_cls):
        ok_res = await send_email_via_provider(
            to_email="recipient@example.com",
            subject="Your HireProof AI code",
            html_body="<p>Code</p>",
            text_body="Code",
            settings=cfg,
        )
    assert ok_res.ok is True and ok_res.provider == "brevo"
    mock_smtp_cls.assert_called_once_with("smtp-relay.brevo.com", 587, timeout=10.0)
    mock_server.starttls.assert_called_once()
    mock_server.login.assert_called_once_with(
        "owner@smtp-brevo.com", "xsmtpsib-super-secret-never-leak"
    )
    mock_server.send_message.assert_called_once()

    # Auth error must NEVER leak SMTP password or username
    mock_server.login.side_effect = smtplib.SMTPAuthenticationError(
        535, b"Bad credentials xsmtpsib-super-secret-never-leak"
    )
    with patch("app.services.notify_providers.smtplib.SMTP", mock_smtp_cls):
        auth_err = await send_email_via_provider(
            to_email="recipient@example.com",
            subject="Test",
            html_body="<p>Code</p>",
            text_body="Code",
            settings=cfg,
        )
    assert auth_err.ok is False
    assert "xsmtpsib-super-secret-never-leak" not in (auth_err.error_summary or "")
    assert "owner@smtp-brevo.com" not in (auth_err.error_summary or "")

    # Sender refused surfaces clear message (e.g. unverified Brevo sender)
    mock_server.login.side_effect = None
    mock_server.send_message.side_effect = smtplib.SMTPSenderRefused(
        550, b"Sender not verified", "ujjwalkumarchoudhary337@gmail.com"
    )
    with patch("app.services.notify_providers.smtplib.SMTP", mock_smtp_cls):
        sender_err = await send_email_via_provider(
            to_email="recipient@example.com",
            subject="Test",
            html_body="<p>Code</p>",
            text_body="Code",
            settings=cfg,
        )
    assert sender_err.ok is False
    assert "EMAIL_FROM" in (sender_err.error_summary or "")


async def test_notify_otp_consent_unsubscribe_idempotency_and_rbac(
    notify_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = notify_env

    # Seed admin + register two candidates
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

    r1 = await register_verified_user(
        client,
        session_factory,
        full_name="Alice",
        email="alice@example.com",
        password="StrongPassword123!",
        account_role="candidate",
    )
    assert r1.status_code == 201
    alice_h = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    alice_id = r1.json()["user"]["id"]

    r2 = await register_verified_user(
        client,
        session_factory,
        full_name="Bob",
        email="bob@example.com",
        password="StrongPassword123!",
        account_role="candidate",
    )
    assert r2.status_code == 201
    bob_h = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    # Unconfigured provider returns honest 503 (never claims OTP was sent)
    unconf_cfg = Settings(email_provider="none", sms_provider="none")
    with patch("app.api.v1.notify.get_settings", return_value=unconf_cfg):
        assert (
            await client.post(
                "/api/v1/notify/auth/email-otp/request", json={"email": "alice@example.com"}
            )
        ).status_code == 503
        assert (
            await client.post(
                "/api/v1/notify/auth/mobile-otp/request", json={"mobile": "9876543210"}
            )
        ).status_code == 503

    # Email OTP flow with mocked provider
    email_cfg = Settings(
        email_provider="resend",
        email_api_key=SecretStr("re_test_secret_never_leak"),
        sms_provider="msg91",
        sms_api_key=SecretStr("sms_test_secret_never_leak"),
        secret_key=SecretStr("x" * 40),
    )
    with (
        patch("app.api.v1.notify.get_settings", return_value=email_cfg),
        patch("app.services.otp_service.get_settings", return_value=email_cfg),
        patch(
            "app.api.v1.notify.send_email_via_provider",
            new=AsyncMock(return_value=DeliveryResult(ok=True, provider="resend")),
        ),
        patch("app.services.otp_service.generate_otp_code", return_value="123456"),
    ):
        req_ok = await client.post(
            "/api/v1/notify/auth/email-otp/request", json={"email": "alice@example.com"}
        )
        assert req_ok.status_code == 200

        # Cooldown blocks immediate resend (429)
        resend = await client.post(
            "/api/v1/notify/auth/email-otp/request", json={"email": "alice@example.com"}
        )
        assert resend.status_code == 429

        # DB stores only HMAC hash, NEVER plaintext OTP
        async with session_factory() as db:
            ch = (
                await db.execute(
                    select(OTPChallenge).where(
                        OTPChallenge.purpose == "login",
                        OTPChallenge.destination == "alice@example.com",
                    )
                )
            ).scalar_one()
            assert ch.otp_hash != "123456"
            assert len(ch.otp_hash) == 64

        # Wrong OTP fails (401)
        bad_v = await client.post(
            "/api/v1/notify/auth/email-otp/verify",
            json={"email": "alice@example.com", "code": "000000"},
        )
        assert bad_v.status_code == 401

        # Correct OTP succeeds and issues JWT with verified DB role
        ok_v = await client.post(
            "/api/v1/notify/auth/email-otp/verify",
            json={"email": "alice@example.com", "code": "123456"},
        )
        assert ok_v.status_code == 200
        assert decode_access_token(ok_v.json()["access_token"])["role"] == "candidate"  # type: ignore[index]

        # Replay fails (401)
        replay = await client.post(
            "/api/v1/notify/auth/email-otp/verify",
            json={"email": "alice@example.com", "code": "123456"},
        )
        assert replay.status_code == 401

    # Duplicate mobile contact linking prevented (never auto-merges!)
    async with session_factory() as db:
        db.add(
            VerifiedContact(
                user_id=(
                    await db.execute(select(User).where(User.email == "alice@example.com"))
                )
                .scalar_one()
                .id,
                contact_type="mobile",
                contact_value="+919876543210",
                verified_at=datetime.now(UTC),
            )
        )
        await db.commit()

    dup_link = await client.post(
        "/api/v1/notify/contacts/request-otp",
        headers=bob_h,
        json={"contact_type": "mobile", "contact_value": "9876543210"},
    )
    assert dup_link.status_code == 409

    # Marketing defaults to False; explicit opt-in & unsubscribe honored immediately
    prefs = (await client.get("/api/v1/notify/preferences", headers=alice_h)).json()
    assert prefs["marketing_promotions"] is False
    assert prefs["marketing_newsletters"] is False
    await client.put(
        "/api/v1/notify/preferences",
        headers=alice_h,
        json={"marketing_promotions": True},
    )
    await client.post(
        "/api/v1/notify/unsubscribe",
        json={"email": "alice@example.com", "reason": "No promos"},
    )
    prefs_after = (await client.get("/api/v1/notify/preferences", headers=alice_h)).json()
    assert prefs_after["marketing_promotions"] is False

    # Idempotency prevents duplicate email logs & suppresses unsubscribed marketing
    async with session_factory() as db:
        with patch(
            "app.services.notify_providers.send_email_via_provider",
            new=AsyncMock(return_value=DeliveryResult(ok=True, provider="resend")),
        ):
            l1 = await queue_and_log_email(
                db,
                idempotency_key="idem-test-1",
                recipient_email="alice@example.com",
                template_key="product_announcement",
                category="marketing",
                subject="Promo",
                heading="Promo",
                body_text="Promo body",
            )
            l2 = await queue_and_log_email(
                db,
                idempotency_key="idem-test-1",
                recipient_email="alice@example.com",
                template_key="product_announcement",
                category="marketing",
                subject="Promo",
                heading="Promo",
                body_text="Promo body",
            )
            await db.commit()
            assert l1.id == l2.id
            assert l1.status == "suppressed"
            cnt = (await db.execute(select(EmailDeliveryLog))).scalars().all()
            assert len([x for x in cnt if x.idempotency_key == "idem-test-1"]) == 1

    # Expired OTP rejected (401)
    async with session_factory() as db:
        from app.services.otp_service import hash_otp

        with patch("app.services.otp_service.get_settings", return_value=email_cfg):
            db.add(
                OTPChallenge(
                    user_id=(
                        await db.execute(select(User).where(User.email == "alice@example.com"))
                    )
                    .scalar_one()
                    .id,
                    channel="email",
                    destination="alice@example.com",
                    purpose="login",
                    otp_hash=hash_otp("alice@example.com", "login", "654321"),
                    attempts=0,
                    expires_at=datetime.now(UTC) - timedelta(minutes=1),
                )
            )
            await db.commit()
    with patch("app.services.otp_service.get_settings", return_value=email_cfg):
        exp = await client.post(
            "/api/v1/notify/auth/email-otp/verify",
            json={"email": "alice@example.com", "code": "654321"},
        )
        assert exp.status_code == 401

    # Admin Email Console RBAC + zero secret leakage
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminStrongPassword!99"},
    )
    admin_h = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    assert (await client.get("/api/v1/notify/admin/overview", headers=alice_h)).status_code == 403
    with patch("app.api.v1.notify.get_settings", return_value=email_cfg):
        ov = await client.get("/api/v1/notify/admin/overview", headers=admin_h)
        assert ov.status_code == 200
        assert "re_test_secret_never_leak" not in ov.text
        assert "sms_test_secret_never_leak" not in ov.text
        assert ov.json()["marketing"]["unsubscribed_emails"] == 1
    assert alice_id is not None
