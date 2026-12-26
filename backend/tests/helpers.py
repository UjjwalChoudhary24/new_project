"""Shared test helpers for OTP-verified registration and rate-limiter isolation."""

from datetime import UTC, datetime

import httpx
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.api.v1.auth import (
    register_otp_email_limiter,
    register_otp_ip_limiter,
    register_verify_email_limiter,
    register_verify_ip_limiter,
)
from app.core.rate_limit import auth_rate_limiter
from app.services.otp_service import create_otp_challenge


def reset_auth_limiters() -> None:
    auth_rate_limiter.reset()
    register_otp_ip_limiter.reset()
    register_otp_email_limiter.reset()
    register_verify_ip_limiter.reset()
    register_verify_email_limiter.reset()


async def seed_registration_otp(
    session_factory: async_sessionmaker[AsyncSession],
    email: str,
) -> str:
    """Create a real hashed verify_email OTP challenge in the test DB and return raw code."""
    async with session_factory() as db:
        _, raw_code = await create_otp_challenge(
            db,
            channel="email",
            destination=email.strip().lower(),
            purpose="verify_email",
            user_id=None,
            ip_address="127.0.0.1",
        )
        await db.commit()
        return raw_code


async def register_verified_user(
    client: httpx.AsyncClient,
    session_factory: async_sessionmaker[AsyncSession],
    *,
    email: str,
    full_name: str = "Test User",
    password: str = "StrongPassword123!",
    account_role: str = "candidate",
) -> httpx.Response:
    """Complete the real OTP-verified signup flow through the production endpoint."""
    raw_code = await seed_registration_otp(session_factory, email)
    return await client.post(
        "/api/v1/auth/register/otp/verify",
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "account_role": account_role,
            "otp_code": raw_code,
        },
    )


def verified_now() -> datetime:
    return datetime.now(UTC)
