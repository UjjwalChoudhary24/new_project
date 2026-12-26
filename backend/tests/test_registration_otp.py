"""Mandatory email OTP verification during registration — security & compatibility tests."""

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
from app.core.security import create_access_token, hash_password
from app.main import create_app
from app.models.notify import EmailDeliveryLog, OTPChallenge, VerifiedContact
from app.models.user import User
from app.services.notify_providers import DeliveryResult
from tests.helpers import reset_auth_limiters, seed_registration_otp


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def reg_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    reset_auth_limiters()
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'reg_otp.db'}"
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
    reset_auth_limiters()


def _configured_email_settings() -> Settings:
    return Settings(
        email_provider="resend",
        resend_api_key=SecretStr("re_test_key_only"),
        email_from="no-reply@hireproof.ai",
    )


async def test_register_requires_otp_and_unconfigured_email_fails_honestly(
    reg_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, _ = reg_env

    # Calling legacy /auth/register without OTP must be rejected (zero bypass).
    no_otp = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Bypass Attempt",
            "email": "bypass@example.com",
            "password": "StrongPassword123!",
            "account_role": "candidate",
        },
    )
    assert no_otp.status_code == 400
    assert no_otp.json()["error"]["code"] == "email_verification_required"

    # Unconfigured email provider must honestly return 503 even across repeated attempts
    # (never burning email quota into a confusing 429 or bypassing verification).
    with patch("app.api.v1.auth.get_settings", return_value=Settings(email_provider="none")):
        for _ in range(6):
            res = await client.post(
                "/api/v1/auth/register/otp/request",
                json={"email": "newuser@example.com"},
            )
            assert res.status_code == 503
            assert res.json()["error"]["code"] == "email_provider_not_configured"


async def test_successful_candidate_and_recruiter_otp_registration_and_secret_hygiene(
    reg_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = reg_env
    captured_codes: list[str] = []

    async def _fake_send(**kwargs: Any) -> DeliveryResult:
        # Extract 6-digit code from email text body for test verification only.
        import re

        m = re.search(r"Code:\s*(\d{6})", kwargs["text_body"])
        assert m is not None
        captured_codes.append(m.group(1))
        return DeliveryResult(ok=True, provider="resend")

    with (
        patch("app.api.v1.auth.get_settings", return_value=_configured_email_settings()),
        patch("app.api.v1.auth.send_email_via_provider", side_effect=_fake_send),
    ):
        req_res = await client.post(
            "/api/v1/auth/register/otp/request",
            json={"email": "Candidate@Example.com"},
        )
    assert req_res.status_code == 200, req_res.text
    assert len(captured_codes) == 1
    raw_otp = captured_codes[0]

    # Raw OTP must NEVER appear in API response or DB tables.
    assert raw_otp not in req_res.text
    async with session_factory() as db:
        challenge = (
            await db.execute(
                select(OTPChallenge).where(OTPChallenge.destination == "candidate@example.com")
            )
        ).scalar_one()
        assert challenge.otp_hash != raw_otp
        assert len(challenge.otp_hash) == 64
        log = (
            await db.execute(
                select(EmailDeliveryLog).where(
                    EmailDeliveryLog.recipient_email == "candidate@example.com"
                )
            )
        ).scalar_one()
        assert raw_otp not in (log.error_summary or "")

    # Complete verified candidate signup.
    verify_res = await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": "Verified Candidate",
            "email": "Candidate@Example.com",
            "password": "StrongPassword123!",
            "account_role": "candidate",
            "otp_code": raw_otp,
        },
    )
    assert verify_res.status_code == 201, verify_res.text
    data = verify_res.json()
    assert data["user"]["email"] == "candidate@example.com"
    assert data["user"]["account_role"] == "candidate"
    assert data["user"]["email_verified_at"] is not None
    assert raw_otp not in verify_res.text

    # VerifiedContact created atomically.
    async with session_factory() as db:
        vc = (
            await db.execute(
                select(VerifiedContact).where(
                    VerifiedContact.contact_value == "candidate@example.com"
                )
            )
        ).scalar_one()
        assert vc.is_primary is True

    # OTP replay (reuse) must fail.
    replay = await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": "Replay User",
            "email": "other-replay@example.com",
            "password": "StrongPassword123!",
            "account_role": "candidate",
            "otp_code": raw_otp,
        },
    )
    assert replay.status_code == 401

    # Duplicate email rejected on both request & verify (case-insensitive).
    with patch("app.api.v1.auth.get_settings", return_value=_configured_email_settings()):
        dup_req = await client.post(
            "/api/v1/auth/register/otp/request",
            json={"email": "CANDIDATE@example.com"},
        )
    assert dup_req.status_code == 409
    assert dup_req.json()["error"]["code"] == "email_already_exists"

    # Verified password login still works.
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "candidate@example.com", "password": "StrongPassword123!"},
    )
    assert login_res.status_code == 200

    # Recruiter OTP registration works too.
    rec_otp = await seed_registration_otp(session_factory, "recruiter@example.com")
    rec_res = await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": "Verified Recruiter",
            "email": "recruiter@example.com",
            "password": "StrongPassword123!",
            "account_role": "recruiter",
            "otp_code": rec_otp,
        },
    )
    assert rec_res.status_code == 201
    assert rec_res.json()["user"]["account_role"] == "recruiter"
    assert rec_res.json()["user"]["email_verified_at"] is not None

    # Public admin registration MUST stay blocked (422).
    admin_esc = await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": "Fake Admin",
            "email": "fakeadmin@example.com",
            "password": "StrongPassword123!",
            "account_role": "admin",
            "otp_code": "123456",
        },
    )
    assert admin_esc.status_code == 422


async def test_wrong_expired_max_attempts_and_resend_cooldown(
    reg_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = reg_env

    # Resend cooldown enforced (60s).
    mock_send = AsyncMock(return_value=DeliveryResult(ok=True, provider="resend"))
    with (
        patch("app.api.v1.auth.get_settings", return_value=_configured_email_settings()),
        patch("app.api.v1.auth.send_email_via_provider", mock_send),
    ):
        first = await client.post(
            "/api/v1/auth/register/otp/request",
            json={"email": "cool@example.com"},
        )
        assert first.status_code == 200
        second = await client.post(
            "/api/v1/auth/register/otp/request",
            json={"email": "cool@example.com"},
        )
        assert second.status_code == 429
        assert second.json()["error"]["code"] == "otp_cooldown"

    # Max 5 failed verification attempts locks out the OTP.
    for _ in range(5):
        bad = await client.post(
            "/api/v1/auth/register/otp/verify",
            json={
                "full_name": "Cooldown User",
                "email": "cool@example.com",
                "password": "StrongPassword123!",
                "account_role": "candidate",
                "otp_code": "000000",
            },
        )
        assert bad.status_code == 401

    locked = await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": "Cooldown User",
            "email": "cool@example.com",
            "password": "StrongPassword123!",
            "account_role": "candidate",
            "otp_code": "000000",
        },
    )
    assert locked.status_code == 429
    assert locked.json()["error"]["code"] == "otp_attempts_exceeded"

    # Expired OTP rejected.
    raw_exp = await seed_registration_otp(session_factory, "expired@example.com")
    async with session_factory() as db:
        ch = (
            await db.execute(
                select(OTPChallenge).where(OTPChallenge.destination == "expired@example.com")
            )
        ).scalar_one()
        ch.expires_at = datetime.now(UTC) - timedelta(seconds=10)
        await db.commit()

    exp_res = await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": "Expired User",
            "email": "expired@example.com",
            "password": "StrongPassword123!",
            "account_role": "candidate",
            "otp_code": raw_exp,
        },
    )
    assert exp_res.status_code == 401
    assert exp_res.json()["error"]["code"] == "otp_expired"

    # Zero unusable/pending User accounts were created across failed, locked, or expired OTPs.
    async with session_factory() as db:
        users = (await db.execute(select(User))).scalars().all()
        assert users == []

    # Provider delivery failure invalidates challenge cleanly so user can retry afterward.
    with (
        patch("app.api.v1.auth.get_settings", return_value=_configured_email_settings()),
        patch(
            "app.api.v1.auth.send_email_via_provider",
            new=AsyncMock(
                return_value=DeliveryResult(
                    ok=False, provider="resend", error_summary="Provider HTTP 503"
                )
            ),
        ),
    ):
        fail_send = await client.post(
            "/api/v1/auth/register/otp/request",
            json={"email": "retry@example.com"},
        )
        assert fail_send.status_code == 503
        assert fail_send.json()["error"]["code"] == "email_delivery_failed"
    async with session_factory() as db:
        ch_retry = (
            await db.execute(
                select(OTPChallenge).where(OTPChallenge.destination == "retry@example.com")
            )
        ).scalar_one()
        assert ch_retry.consumed_at is not None


async def test_unverified_users_blocked_from_login_and_all_dashboards(
    reg_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = reg_env

    # Directly seed unverified candidate, recruiter, and admin users (simulating unverified rows).
    ids: dict[str, Any] = {}
    async with session_factory() as db:
        for role in ("candidate", "recruiter", "admin"):
            u = User(
                email=f"unverified-{role}@example.com",
                full_name=f"Unverified {role}",
                password_hash=hash_password("StrongPassword123!"),
                account_role=role,
                is_active=True,
                email_verified_at=None,
            )
            db.add(u)
            await db.flush()
            ids[role] = u.id
        await db.commit()

    for role, endpoint in (
        ("candidate", "/api/v1/profile"),
        ("recruiter", "/api/v1/recruiter/candidates"),
        ("admin", "/api/v1/admin/overview"),
    ):
        # Password login blocked with 403 email_not_verified.
        login_res = await client.post(
            "/api/v1/auth/login",
            json={"email": f"unverified-{role}@example.com", "password": "StrongPassword123!"},
        )
        assert login_res.status_code == 403
        assert login_res.json()["error"]["code"] == "email_not_verified"

        # Even a valid signed JWT cannot access protected role dashboards while unverified.
        tok, _ = create_access_token(user_id=ids[role], role=role)
        dash_res = await client.get(endpoint, headers={"Authorization": f"Bearer {tok}"})
        assert dash_res.status_code == 403
        assert dash_res.json()["error"]["code"] == "email_not_verified"
