"""Authentication endpoints: OTP-verified register, login, refresh rotation, logout, me, delete."""

import secrets
from datetime import UTC, datetime

from firebase_admin import auth as firebase_auth
from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.firebase import verify_firebase_id_token
from app.core.rate_limit import SlidingWindowRateLimiter, auth_rate_limiter
from app.core.security import (
    REFRESH_COOKIE_NAME,
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.models.document import UploadedDocument
from app.models.notify import EmailDeliveryLog, VerifiedContact
from app.models.user import CandidateProfile, RefreshToken, User
from app.schemas.auth import (
    FirebaseRegisterRequest,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    RegisterVerifyRequest,
    RegistrationOTPRequest,
    RegistrationOTPResponse,
    TokenResponse,
    UserResponse,
)
from app.services.notify_providers import render_branded_email, send_email_via_provider
from app.services.otp_service import create_otp_challenge, verify_otp_challenge
from app.services.profile_service import get_or_create_profile
from app.services.storage_service import get_storage_backend

router = APIRouter(prefix="/auth", tags=["Authentication"])

register_otp_ip_limiter = SlidingWindowRateLimiter(max_requests=15, window_seconds=300)
register_otp_email_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=300)
register_verify_ip_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=300)
register_verify_email_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=300)


def _cookie_security_attrs() -> tuple[bool, str]:
    settings = get_settings()
    samesite = settings.auth_cookie_samesite
    # Browsers require Secure=True whenever SameSite=None (cross-origin deployments).
    secure = settings.environment in {"staging", "production"} or samesite == "none"
    return secure, samesite


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    secure, samesite = _cookie_security_attrs()
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=secure,
        samesite=samesite,
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path=f"{settings.api_v1_prefix}/auth",
    )


def _clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    secure, samesite = _cookie_security_attrs()
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=f"{settings.api_v1_prefix}/auth",
        httponly=True,
        secure=secure,
        samesite=samesite,
    )


async def _issue_session_tokens(
    *,
    db: AsyncSession,
    user: User,
    request: Request,
    response: Response,
) -> TokenResponse:
    raw_refresh, refresh_hash, expires_at = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=expires_at,
            user_agent=(request.headers.get("user-agent") or "")[:300] or None,
        )
    )
    await db.commit()

    access_token, expires_in = create_access_token(user_id=user.id, role=user.account_role)
    _set_refresh_cookie(response, raw_refresh)
    return TokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


async def _complete_verified_registration(
    *,
    payload: RegisterVerifyRequest,
    request: Request,
    response: Response,
    db: AsyncSession,
) -> TokenResponse:
    client_ip = request.client.host if request.client else "unknown"
    register_verify_ip_limiter.check(f"reg_verify_ip:{client_ip}")
    register_verify_email_limiter.check(f"reg_verify_email:{payload.email}")

    existing_user = (
        await db.execute(select(User.id).where(User.email == payload.email))
    ).scalar_one_or_none()
    if existing_user is not None:
        raise AppError(
            "An account with this email already exists. Please sign in instead.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        )

    existing_contact = (
        await db.execute(
            select(VerifiedContact.id).where(
                VerifiedContact.contact_type == "email",
                VerifiedContact.contact_value == payload.email,
            )
        )
    ).scalar_one_or_none()
    if existing_contact is not None:
        raise AppError(
            "This email address is already verified on another account.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        )

    # Atomically verify & consume the 6-digit OTP challenge (single-use, max 5 attempts).
    await verify_otp_challenge(
        db,
        destination=payload.email,
        purpose="verify_email",
        submitted_code=payload.otp_code,
    )

    now = datetime.now(UTC)
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        account_role=payload.account_role,
        email_verified_at=now,
    )
    try:
        db.add(user)
        await db.flush()

        if payload.account_role == "candidate":
            db.add(CandidateProfile(user_id=user.id, completion_score=0, target_roles=[]))
        db.add(
            VerifiedContact(
                user_id=user.id,
                contact_type="email",
                contact_value=payload.email,
                is_primary=True,
                verified_at=now,
            )
        )
        raw_refresh, refresh_hash, expires_at = generate_refresh_token()
        db.add(
            RefreshToken(
                user_id=user.id,
                token_hash=refresh_hash,
                expires_at=expires_at,
                user_agent=(request.headers.get("user-agent") or "")[:300] or None,
            )
        )
        await db.commit()
        await db.refresh(user)
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(
            "An account with this email already exists. Please sign in instead.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        ) from exc

    access_token, expires_in = create_access_token(user_id=user.id, role=user.account_role)
    _set_refresh_cookie(response, raw_refresh)
    return TokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/register/otp/request",
    response_model=RegistrationOTPResponse,
    summary="Send a 6-digit email verification OTP for new account signup",
)
async def request_registration_otp(
    payload: RegistrationOTPRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> RegistrationOTPResponse:
    cfg = get_settings()
    if not cfg.is_email_configured:
        raise AppError(
            "Email verification is currently unavailable because the email delivery service "
            "(Resend) is not configured on this server. Please contact the administrator.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="email_provider_not_configured",
        )

    client_ip = request.client.host if request.client else "unknown"
    register_otp_ip_limiter.check(f"reg_otp_ip:{client_ip}")
    register_otp_email_limiter.check(f"reg_otp_email:{payload.email}")

    existing_user = (
        await db.execute(select(User.id).where(User.email == payload.email))
    ).scalar_one_or_none()
    if existing_user is not None:
        raise AppError(
            "An account with this email already exists. Please sign in instead.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        )

    existing_contact = (
        await db.execute(
            select(VerifiedContact.id).where(
                VerifiedContact.contact_type == "email",
                VerifiedContact.contact_value == payload.email,
            )
        )
    ).scalar_one_or_none()
    if existing_contact is not None:
        raise AppError(
            "This email address is already registered and verified.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        )

    challenge, raw_code = await create_otp_challenge(
        db,
        channel="email",
        destination=payload.email,
        purpose="verify_email",
        user_id=None,
        ip_address=client_ip,
    )

    html_body, text_body = render_branded_email(
        subject="Verify your email for HireProof AI",
        heading="Confirm your email address",
        body_text=(
            f"Enter this 6-digit verification code to complete your HireProof AI registration. "
            f"It expires in {cfg.otp_expire_minutes} minutes. If you did not start signing up, "
            "you can safely ignore this email."
        ),
        highlight_code=raw_code,
    )
    delivery = await send_email_via_provider(
        to_email=payload.email,
        subject="Verify your email for HireProof AI",
        html_body=html_body,
        text_body=text_body,
        settings=cfg,
    )
    now = datetime.now(UTC)
    db.add(
        EmailDeliveryLog(
            idempotency_key=f"reg_otp:{payload.email}:{secrets.token_hex(8)}",
            user_id=None,
            recipient_email=payload.email,
            template_key="account_verification",
            category="transactional",
            provider=delivery.provider,
            status="sent" if delivery.ok else "failed",
            attempts=1,
            error_summary=delivery.error_summary,
            sent_at=now if delivery.ok else None,
        )
    )
    if not delivery.ok:
        # Invalidate unsent challenge so the user can retry cleanly once provider recovers.
        challenge.consumed_at = now
        await db.commit()
        raise AppError(
            "Unable to deliver verification email right now. Please try again shortly.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="email_delivery_failed",
        )

    await db.commit()
    return RegistrationOTPResponse(
        message=f"A 6-digit verification code was sent to {payload.email}.",
        expires_in_seconds=cfg.otp_expire_minutes * 60,
        resend_cooldown_seconds=cfg.otp_resend_cooldown_seconds,
    )


@router.post(
    "/register/otp/verify",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Verify registration OTP and complete verified account creation",
)
async def verify_registration_otp(
    payload: RegisterVerifyRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    return await _complete_verified_registration(
        payload=payload, request=request, response=response, db=db
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new verified HireProof AI account (OTP required)",
)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    if not payload.otp_code or not payload.otp_code.strip():
        raise AppError(
            "Email verification OTP is required before creating an account.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="email_verification_required",
        )
    verified_payload = RegisterVerifyRequest(
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        account_role=payload.account_role,
        otp_code=payload.otp_code,
    )
    return await _complete_verified_registration(
        payload=verified_payload, request=request, response=response, db=db
    )


@router.post(
    "/register/firebase",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register using Firebase verified email",
)
async def register_with_firebase(
    payload: FirebaseRegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    client_ip = request.client.host if request.client else "unknown"

    register_verify_ip_limiter.check(f"firebase_reg_ip:{client_ip}")
    register_verify_email_limiter.check(
        f"firebase_reg_email:{payload.email}"
    )

    try:
        decoded_token = verify_firebase_id_token(
            payload.firebase_id_token
        )
    except (
        firebase_auth.InvalidIdTokenError,
        firebase_auth.RevokedIdTokenError,
    ) as exc:
        raise AppError(
            "Firebase verification is invalid or expired. Please verify your email again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="firebase_token_invalid",
        ) from exc

    firebase_email = str(
        decoded_token.get("email", "")
    ).strip().lower()

    if decoded_token.get("email_verified") is not True:
        raise AppError(
            "Please verify your email address before creating an account.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="email_not_verified",
        )

    if firebase_email != payload.email:
        raise AppError(
            "Firebase verified email does not match the registration email.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="firebase_email_mismatch",
        )

    existing_user = (
        await db.execute(
            select(User.id).where(User.email == payload.email)
        )
    ).scalar_one_or_none()

    if existing_user is not None:
        raise AppError(
            "An account with this email already exists. Please sign in instead.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        )

    existing_contact = (
        await db.execute(
            select(VerifiedContact.id).where(
                VerifiedContact.contact_type == "email",
                VerifiedContact.contact_value == payload.email,
            )
        )
    ).scalar_one_or_none()

    if existing_contact is not None:
        raise AppError(
            "This email address is already verified on another account.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        )

    now = datetime.now(UTC)

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        account_role=payload.account_role,
        email_verified_at=now,
    )

    try:
        db.add(user)
        await db.flush()

        if payload.account_role == "candidate":
            db.add(
                CandidateProfile(
                    user_id=user.id,
                    completion_score=0,
                    target_roles=[],
                )
            )

        db.add(
            VerifiedContact(
                user_id=user.id,
                contact_type="email",
                contact_value=payload.email,
                is_primary=True,
                verified_at=now,
            )
        )

        raw_refresh, refresh_hash, expires_at = generate_refresh_token()

        db.add(
            RefreshToken(
                user_id=user.id,
                token_hash=refresh_hash,
                expires_at=expires_at,
                user_agent=(
                    request.headers.get("user-agent") or ""
                )[:300] or None,
            )
        )

        await db.commit()
        await db.refresh(user)

    except IntegrityError as exc:
        await db.rollback()
        raise AppError(
            "An account with this email already exists. Please sign in instead.",
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_exists",
        ) from exc

    access_token, expires_in = create_access_token(
        user_id=user.id,
        role=user.account_role,
    )

    _set_refresh_cookie(response, raw_refresh)

    return TokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse, summary="Sign in with email & password")
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"login:{client_ip}")
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()

    if user is None or not verify_password(payload.password, user.password_hash):
        raise AppError(
            "Invalid email or password.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_credentials",
        )
    if not user.is_active:
        raise AppError(
            "This account is inactive.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="account_inactive",
        )
    if user.email_verified_at is None:
        raise AppError(
            "Please verify your email address before signing in.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="email_not_verified",
        )

    return await _issue_session_tokens(db=db, user=user, request=request, response=response)


@router.post("/refresh", response_model=TokenResponse, summary="Rotate refresh token")
async def refresh_session(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    raw_cookie = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_cookie:
        raise AppError(
            "Refresh session missing. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="refresh_missing",
        )

    token_hash = hash_refresh_token(raw_cookie)
    result = await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    stored_token = result.scalar_one_or_none()
    now = datetime.now(UTC)

    # SQLite returns naive datetimes; normalize to UTC for safe comparison.
    expires_at = stored_token.expires_at if stored_token else None
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)

    if (
        stored_token is None
        or stored_token.revoked_at is not None
        or expires_at is None
        or expires_at <= now
    ):
        _clear_refresh_cookie(response)
        raise AppError(
            "Session expired or revoked. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="refresh_invalid",
        )

    user_result = await db.execute(select(User).where(User.id == stored_token.user_id))
    user = user_result.scalar_one_or_none()
    if user is None or not user.is_active:
        _clear_refresh_cookie(response)
        raise AppError(
            "Account not found or inactive.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_token",
        )
    if user.email_verified_at is None:
        _clear_refresh_cookie(response)
        raise AppError(
            "Please verify your email address before continuing.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="email_not_verified",
        )

    # Rotate: revoke the used refresh token and issue a fresh pair.
    stored_token.revoked_at = now
    return await _issue_session_tokens(db=db, user=user, request=request, response=response)


@router.post("/logout", response_model=MessageResponse, summary="Revoke session & sign out")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    raw_cookie = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_cookie:
        token_hash = hash_refresh_token(raw_cookie)
        result = await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        stored_token = result.scalar_one_or_none()
        if stored_token and stored_token.revoked_at is None:
            stored_token.revoked_at = datetime.now(UTC)
            await db.commit()

    _clear_refresh_cookie(response)
    return MessageResponse(message="Signed out successfully.")


@router.get("/me", response_model=UserResponse, summary="Get current authenticated user")
async def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.get("/export", summary="Export user's personal profile data as JSON")
async def export_my_data(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    profile = await get_or_create_profile(db, current_user.id)
    return {
        "user": UserResponse.model_validate(current_user).model_dump(mode="json"),
        "profile": {
            "headline": profile.headline,
            "summary": profile.summary,
            "experience_level": profile.experience_level,
            "target_roles": profile.target_roles,
            "completion_score": profile.completion_score,
            "skills": [s.name for s in profile.skills],
            "educations": [
                {"institution": e.institution, "degree": e.degree}
                for e in profile.educations
            ],
            "experiences": [
                {"company": x.company, "role_title": x.role_title, "type": x.experience_type}
                for x in profile.experiences
            ],
            "projects": [{"title": p.title, "tech_stack": p.tech_stack} for p in profile.projects],
            "certifications": [
                {"name": c.name, "issuer": c.issuer, "status": c.verification_status}
                for c in profile.certifications
            ],
        },
    }


@router.delete(
    "/me",
    response_model=MessageResponse,
    summary="Permanently delete account and all personal profile data",
)
async def delete_me(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    # Collect private file keys before cascade deletion removes DB metadata.
    docs_result = await db.execute(
        select(UploadedDocument.storage_key).where(UploadedDocument.user_id == current_user.id)
    )
    storage_keys = list(docs_result.scalars().all())

    await db.delete(current_user)
    await db.commit()

    storage = get_storage_backend()
    for key in storage_keys:
        storage.delete(key)

    _clear_refresh_cookie(response)
    return MessageResponse(message="Account and associated data permanently deleted.")
