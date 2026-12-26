"""Cryptographically secure OTP challenge service (HMAC-SHA256 hashed, never plaintext)."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.models.notify import OTPChallenge


def generate_otp_code() -> str:
    """Generate a cryptographically secure 6-digit OTP code."""
    return f"{secrets.randbelow(900000) + 100000:06d}"


def hash_otp(destination: str, purpose: str, code: str) -> str:
    """Compute HMAC-SHA256 hash using server SECRET_KEY (never store plaintext OTP)."""
    secret = get_settings().secret_key.get_secret_value().encode("utf-8")
    msg = f"{destination.strip().lower()}:{purpose}:{code.strip()}".encode()
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()


async def create_otp_challenge(
    db: AsyncSession,
    *,
    channel: str,
    destination: str,
    purpose: str,
    user_id: UUID | None,
    ip_address: str | None,
) -> tuple[OTPChallenge, str]:
    """Enforce resend cooldown, create hashed OTPChallenge, return (challenge, raw_code)."""
    cfg = get_settings()
    clean_dest = destination.strip().lower()
    now = datetime.now(UTC)

    # Resend cooldown check
    latest = (
        await db.execute(
            select(OTPChallenge)
            .where(
                OTPChallenge.destination == clean_dest,
                OTPChallenge.purpose == purpose,
                OTPChallenge.consumed_at.is_(None),
            )
            .order_by(OTPChallenge.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if latest is not None:
        created = (
            latest.created_at if latest.created_at.tzinfo else latest.created_at.replace(tzinfo=UTC)
        )
        elapsed = (now - created).total_seconds()
        if elapsed < cfg.otp_resend_cooldown_seconds:
            wait_s = int(cfg.otp_resend_cooldown_seconds - elapsed) + 1
            raise AppError(
                f"Please wait {wait_s} seconds before requesting another OTP.",
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                code="otp_cooldown",
            )

    raw_code = generate_otp_code()
    challenge = OTPChallenge(
        user_id=user_id,
        channel=channel,
        destination=clean_dest,
        purpose=purpose,
        otp_hash=hash_otp(clean_dest, purpose, raw_code),
        attempts=0,
        expires_at=now + timedelta(minutes=cfg.otp_expire_minutes),
        ip_address=ip_address,
    )
    db.add(challenge)
    await db.flush()
    return challenge, raw_code


async def verify_otp_challenge(
    db: AsyncSession,
    *,
    destination: str,
    purpose: str,
    submitted_code: str,
) -> OTPChallenge:
    """Verify OTP with constant-time compare, attempt limit, expiry & replay prevention."""
    cfg = get_settings()
    clean_dest = destination.strip().lower()
    now = datetime.now(UTC)

    challenge = (
        await db.execute(
            select(OTPChallenge)
            .where(
                OTPChallenge.destination == clean_dest,
                OTPChallenge.purpose == purpose,
                OTPChallenge.consumed_at.is_(None),
            )
            .order_by(OTPChallenge.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if challenge is None:
        raise AppError(
            "Invalid or expired OTP.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="otp_invalid",
        )

    exp = (
        challenge.expires_at
        if challenge.expires_at.tzinfo
        else challenge.expires_at.replace(tzinfo=UTC)
    )
    if exp <= now:
        challenge.consumed_at = now
        await db.commit()
        raise AppError(
            "OTP has expired. Please request a new code.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="otp_expired",
        )

    if challenge.attempts >= cfg.otp_max_attempts:
        challenge.consumed_at = now
        await db.commit()
        raise AppError(
            "Too many failed attempts. Please request a new OTP.",
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code="otp_attempts_exceeded",
        )

    expected_hash = hash_otp(clean_dest, purpose, submitted_code)
    if not hmac.compare_digest(challenge.otp_hash, expected_hash):
        challenge.attempts += 1
        await db.commit()
        raise AppError(
            "Invalid or expired OTP.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="otp_invalid",
        )

    # Mark consumed immediately to prevent replay.
    challenge.consumed_at = now
    await db.flush()
    return challenge
