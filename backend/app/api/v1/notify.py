"""HireProof Notify REST APIs: Email/Mobile OTP auth, contact linking, prefs & admin console."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin
from app.api.v1.auth import _issue_session_tokens
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.rate_limit import SlidingWindowRateLimiter
from app.models.admin import AdminAuditLog
from app.models.notify import (
    EmailCampaign,
    EmailDeliveryLog,
    EmailTemplate,
    EmailUnsubscribeRecord,
    MarketingConsent,
    NotificationPreference,
    VerifiedContact,
)
from app.models.user import User
from app.schemas.auth import TokenResponse
from app.services.campaign_worker import process_due_campaigns
from app.services.notify_dispatcher import retry_failed_deliveries
from app.services.notify_providers import (
    DEFAULT_TEMPLATES,
    normalize_phone_number,
    render_branded_email,
    send_email_via_provider,
    send_sms_otp_via_provider,
)
from app.services.otp_service import create_otp_challenge, verify_otp_challenge

router = APIRouter(prefix="/notify", tags=["HireProof Notify"])

otp_ip_limiter = SlidingWindowRateLimiter(max_requests=15, window_seconds=300)
otp_dest_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=300)


# --- Schemas ---
class EmailOTPRequest(BaseModel):
    email: EmailStr


class EmailOTPVerifyRequest(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)


class MobileOTPRequest(BaseModel):
    mobile: str = Field(min_length=8, max_length=20)


class MobileOTPVerifyRequest(BaseModel):
    mobile: str = Field(min_length=8, max_length=20)
    code: str = Field(min_length=6, max_length=6)


class ContactLinkOTPRequest(BaseModel):
    contact_type: Literal["email", "mobile"]
    contact_value: str = Field(min_length=5, max_length=255)


class ContactVerifyRequest(BaseModel):
    contact_type: Literal["email", "mobile"]
    contact_value: str = Field(min_length=5, max_length=255)
    code: str = Field(min_length=6, max_length=6)


class NotificationPrefsUpdateRequest(BaseModel):
    security_alerts: bool | None = None
    account_verification: bool | None = None
    application_updates: bool | None = None
    interview_updates: bool | None = None
    job_recommendations: bool | None = None
    company_updates: bool | None = None
    connection_activity: bool | None = None
    weekly_digest: bool | None = None
    career_suggestions: bool | None = None
    marketing_product_news: bool | None = None
    marketing_promotions: bool | None = None
    marketing_newsletters: bool | None = None


class UnsubscribeRequest(BaseModel):
    email: EmailStr
    reason: str | None = Field(default=None, max_length=255)


class CampaignCreateRequest(BaseModel):
    name: str = Field(min_length=3, max_length=160)
    subject: str = Field(min_length=3, max_length=200)
    body_text: str = Field(min_length=10, max_length=5000)
    category: Literal["marketing", "announcement"] = "marketing"
    scheduled_at: datetime | None = None


class CampaignStatusRequest(BaseModel):
    status: Literal["draft", "scheduled", "active", "paused", "completed", "cancelled"]


class TemplateUpdateRequest(BaseModel):
    subject: str = Field(min_length=3, max_length=200)
    html_body: str = Field(min_length=10)
    text_body: str = Field(min_length=5)
    is_active: bool = True


async def _get_or_create_prefs(db: AsyncSession, user_id: UUID) -> NotificationPreference:
    prefs = (
        await db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )
    ).scalar_one_or_none()
    if prefs is None:
        prefs = NotificationPreference(user_id=user_id)
        db.add(prefs)
        await db.flush()
    return prefs


# --- Module 1: Email OTP Authentication ---
@router.post("/auth/email-otp/request")
async def request_email_otp(
    payload: EmailOTPRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    clean_email = str(payload.email).strip().lower()
    client_ip = request.client.host if request.client else "unknown"
    otp_ip_limiter.check(f"email_otp_ip:{client_ip}")
    otp_dest_limiter.check(f"email_otp_dest:{clean_email}")

    cfg = get_settings()
    if not cfg.is_email_configured:
        raise AppError(
            "Email OTP delivery is unavailable: email provider is not configured on this server.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="email_provider_not_configured",
        )

    user = (
        await db.execute(select(User).where(User.email == clean_email))
    ).scalar_one_or_none()

    # Anti-enumeration: only send real email if active user exists, always return generic msg.
    if user is not None and user.is_active:
        _, raw_code = await create_otp_challenge(
            db,
            channel="email",
            destination=clean_email,
            purpose="login",
            user_id=user.id,
            ip_address=client_ip,
        )
        html_body, text_body = render_branded_email(
            subject="Your HireProof AI login code",
            heading="One-Time Sign-In Code",
            body_text=(
                f"Enter this code to sign in. It expires in {cfg.otp_expire_minutes} minutes. "
                "If you did not request this, ignore this message."
            ),
            highlight_code=raw_code,
        )
        res = await send_email_via_provider(
            to_email=clean_email,
            subject="Your HireProof AI login code",
            html_body=html_body,
            text_body=text_body,
            settings=cfg,
        )
        db.add(
            EmailDeliveryLog(
                idempotency_key=f"otp:{clean_email}:{secrets.token_hex(8)}",
                user_id=user.id,
                recipient_email=clean_email,
                template_key="otp_verification",
                category="transactional",
                provider=res.provider,
                status="sent" if res.ok else "failed",
                attempts=1,
                error_summary=res.error_summary,
                sent_at=datetime.now(UTC) if res.ok else None,
            )
        )
        await db.commit()
        if not res.ok:
            raise AppError(
                "Unable to deliver OTP email right now. Please try again shortly.",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="email_delivery_failed",
            )

    return {"message": "If an eligible account exists for this email, a login code has been sent."}


@router.post("/auth/email-otp/verify", response_model=TokenResponse)
async def verify_email_otp(
    payload: EmailOTPVerifyRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    clean_email = str(payload.email).strip().lower()
    challenge = await verify_otp_challenge(
        db,
        destination=clean_email,
        purpose="login",
        submitted_code=payload.code,
    )
    user = await db.get(User, challenge.user_id) if challenge.user_id else None
    if user is None or not user.is_active:
        raise AppError(
            "Invalid or expired OTP.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="otp_invalid",
        )
    if user.email_verified_at is None:
        user.email_verified_at = datetime.now(UTC)
    return await _issue_session_tokens(db=db, user=user, request=request, response=response)


# --- Module 2: Mobile OTP Authentication ---
@router.post("/auth/mobile-otp/request")
async def request_mobile_otp(
    payload: MobileOTPRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    normalized = normalize_phone_number(payload.mobile)
    if normalized is None:
        raise AppError(
            "Enter a valid Indian 10-digit mobile number or international E.164 number.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        )
    client_ip = request.client.host if request.client else "unknown"
    otp_ip_limiter.check(f"sms_otp_ip:{client_ip}")
    otp_dest_limiter.check(f"sms_otp_dest:{normalized}")

    cfg = get_settings()
    if not cfg.is_sms_configured:
        raise AppError(
            "Mobile OTP delivery is unavailable: SMS provider is not configured on this server.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="sms_provider_not_configured",
        )

    contact = (
        await db.execute(
            select(VerifiedContact).where(
                VerifiedContact.contact_type == "mobile",
                VerifiedContact.contact_value == normalized,
            )
        )
    ).scalar_one_or_none()
    if contact is not None:
        user = await db.get(User, contact.user_id)
        if user is not None and user.is_active:
            _, raw_code = await create_otp_challenge(
                db,
                channel="mobile",
                destination=normalized,
                purpose="login",
                user_id=user.id,
                ip_address=client_ip,
            )
            res = await send_sms_otp_via_provider(
                phone_e164=normalized, code=raw_code, settings=cfg
            )
            await db.commit()
            if not res.ok:
                raise AppError(
                    "Unable to deliver SMS OTP right now.",
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    code="sms_delivery_failed",
                )

    return {"message": "If an eligible account is linked to this number, an OTP has been sent."}


@router.post("/auth/mobile-otp/verify", response_model=TokenResponse)
async def verify_mobile_otp(
    payload: MobileOTPVerifyRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    normalized = normalize_phone_number(payload.mobile)
    if normalized is None:
        raise AppError(
            "Invalid mobile number.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        )
    challenge = await verify_otp_challenge(
        db,
        destination=normalized,
        purpose="login",
        submitted_code=payload.code,
    )
    user = await db.get(User, challenge.user_id) if challenge.user_id else None
    if user is None or not user.is_active:
        raise AppError("Invalid or expired OTP.", status_code=status.HTTP_401_UNAUTHORIZED)
    return await _issue_session_tokens(db=db, user=user, request=request, response=response)


# --- Module 3: Account Verification & Contact Linking ---
@router.get("/contacts")
async def list_verified_contacts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(VerifiedContact).where(VerifiedContact.user_id == current_user.id)
        )
    ).scalars().all()
    return [
        {
            "id": str(c.id),
            "contact_type": c.contact_type,
            "contact_value": c.contact_value,
            "is_primary": c.is_primary,
            "verified_at": c.verified_at.isoformat(),
        }
        for c in rows
    ]


@router.post("/contacts/request-otp")
async def request_contact_link_otp(
    payload: ContactLinkOTPRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    clean_val = (
        normalize_phone_number(payload.contact_value)
        if payload.contact_type == "mobile"
        else payload.contact_value.strip().lower()
    )
    if not clean_val:
        raise AppError("Invalid contact format.", status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)

    # Prevent duplicate verified identity across accounts (NEVER auto-merge!)
    existing = (
        await db.execute(
            select(VerifiedContact).where(VerifiedContact.contact_value == clean_val)
        )
    ).scalar_one_or_none()
    if existing is not None and existing.user_id != current_user.id:
        raise AppError(
            "This contact identity is already linked to another account.",
            status_code=status.HTTP_409_CONFLICT,
            code="duplicate_contact_identity",
        )

    cfg = get_settings()
    purpose = "link_email" if payload.contact_type == "email" else "link_mobile"
    if payload.contact_type == "email" and not cfg.is_email_configured:
        raise AppError(
            "Email provider is not configured on this server.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    if payload.contact_type == "mobile" and not cfg.is_sms_configured:
        raise AppError(
            "SMS provider is not configured on this server.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    _, raw_code = await create_otp_challenge(
        db,
        channel=payload.contact_type,
        destination=clean_val,
        purpose=purpose,
        user_id=current_user.id,
        ip_address=request.client.host if request.client else None,
    )
    if payload.contact_type == "email":
        html_body, text_body = render_branded_email(
            subject="Verify your email address",
            heading="Confirm your email",
            body_text="Enter this code to link and verify this email on your account.",
            highlight_code=raw_code,
        )
        res = await send_email_via_provider(
            to_email=clean_val,
            subject="Verify your email address",
            html_body=html_body,
            text_body=text_body,
            settings=cfg,
        )
    else:
        res = await send_sms_otp_via_provider(phone_e164=clean_val, code=raw_code, settings=cfg)
    await db.commit()
    if not res.ok:
        raise AppError(
            "Provider failed to deliver verification code.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    return {"message": "Verification code sent."}


@router.post("/contacts/verify")
async def verify_contact_link(
    payload: ContactVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    clean_val = (
        normalize_phone_number(payload.contact_value)
        if payload.contact_type == "mobile"
        else payload.contact_value.strip().lower()
    )
    if not clean_val:
        raise AppError("Invalid contact format.", status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)

    purpose = "link_email" if payload.contact_type == "email" else "link_mobile"
    await verify_otp_challenge(
        db,
        destination=clean_val,
        purpose=purpose,
        submitted_code=payload.code,
    )
    existing = (
        await db.execute(
            select(VerifiedContact).where(VerifiedContact.contact_value == clean_val)
        )
    ).scalar_one_or_none()
    if existing is not None and existing.user_id != current_user.id:
        raise AppError(
            "This contact identity is already linked to another account.",
            status_code=status.HTTP_409_CONFLICT,
        )
    now = datetime.now(UTC)
    if existing is None:
        db.add(
            VerifiedContact(
                user_id=current_user.id,
                contact_type=payload.contact_type,
                contact_value=clean_val,
                is_primary=False,
                verified_at=now,
            )
        )
    else:
        existing.verified_at = now
    if payload.contact_type == "email" and clean_val == current_user.email:
        current_user.email_verified_at = now
    await db.commit()
    return {"status": "verified", "contact_value": clean_val}


# --- Module 7 & 8: Notification Preferences & Explicit Marketing Consent ---
@router.get("/preferences")
async def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    p = await _get_or_create_prefs(db, current_user.id)
    await db.commit()
    return {
        "security_alerts": p.security_alerts,
        "account_verification": p.account_verification,
        "application_updates": p.application_updates,
        "interview_updates": p.interview_updates,
        "job_recommendations": p.job_recommendations,
        "company_updates": p.company_updates,
        "connection_activity": p.connection_activity,
        "weekly_digest": p.weekly_digest,
        "career_suggestions": p.career_suggestions,
        "marketing_product_news": p.marketing_product_news,
        "marketing_promotions": p.marketing_promotions,
        "marketing_newsletters": p.marketing_newsletters,
    }


@router.put("/preferences")
async def update_notification_preferences(
    payload: NotificationPrefsUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    p = await _get_or_create_prefs(db, current_user.id)
    updates = payload.model_dump(exclude_none=True)
    marketing_keys = {"marketing_product_news", "marketing_promotions", "marketing_newsletters"}
    touched_marketing = any(k in updates for k in marketing_keys)

    for k, v in updates.items():
        setattr(p, k, v)

    if touched_marketing:
        opted_in = bool(
            p.marketing_product_news or p.marketing_promotions or p.marketing_newsletters
        )
        db.add(
            MarketingConsent(
                user_id=current_user.id,
                email=current_user.email,
                consented=opted_in,
                source="notification_settings",
                ip_address=request.client.host if request.client else None,
            )
        )
    await db.commit()
    return {"status": "updated"}


@router.post("/unsubscribe")
async def unsubscribe_marketing(
    payload: UnsubscribeRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    clean_email = str(payload.email).strip().lower()
    now = datetime.now(UTC)
    existing = (
        await db.execute(
            select(EmailUnsubscribeRecord).where(EmailUnsubscribeRecord.email == clean_email)
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(
            EmailUnsubscribeRecord(
                email=clean_email,
                token_hash=hashlib.sha256(clean_email.encode("utf-8")).hexdigest(),
                reason=payload.reason,
                unsubscribed_at=now,
            )
        )
    # Immediately disable marketing flags for matching account if present.
    user = (await db.execute(select(User).where(User.email == clean_email))).scalar_one_or_none()
    if user is not None:
        prefs = await _get_or_create_prefs(db, user.id)
        prefs.marketing_product_news = False
        prefs.marketing_promotions = False
        prefs.marketing_newsletters = False
        db.add(
            MarketingConsent(
                user_id=user.id,
                email=clean_email,
                consented=False,
                source="unsubscribe_endpoint",
            )
        )
    await db.commit()
    return {"status": "unsubscribed"}


# --- Module 9: Admin Email & Notifications Console (Zero API Keys Exposed) ---
@router.get("/admin/overview")
async def admin_notify_overview(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    cfg = get_settings()

    async def _cnt(model: type, *filters: Any) -> int:
        stmt = select(func.count()).select_from(model)
        if filters:
            stmt = stmt.where(*filters)
        return int((await db.execute(stmt)).scalar_one() or 0)

    failed_rows = (
        await db.execute(
            select(EmailDeliveryLog)
            .where(EmailDeliveryLog.status == "failed")
            .order_by(EmailDeliveryLog.created_at.desc())
            .limit(10)
        )
    ).scalars().all()

    return {
        "email_provider": {
            "provider": cfg.email_provider,
            "configured": cfg.is_email_configured,
            "from_address": cfg.email_from,
            "from_name": cfg.email_from_name,
        },
        "sms_provider": {
            "provider": cfg.sms_provider,
            "configured": cfg.is_sms_configured,
        },
        "delivery_stats": {
            "sent": await _cnt(EmailDeliveryLog, EmailDeliveryLog.status == "sent"),
            "failed": await _cnt(EmailDeliveryLog, EmailDeliveryLog.status == "failed"),
            "suppressed": await _cnt(EmailDeliveryLog, EmailDeliveryLog.status == "suppressed"),
            "bounced": await _cnt(EmailDeliveryLog, EmailDeliveryLog.status == "bounced"),
        },
        "marketing": {
            "opt_in_records": await _cnt(MarketingConsent, MarketingConsent.consented.is_(True)),
            "unsubscribed_emails": await _cnt(EmailUnsubscribeRecord),
            "campaigns_total": await _cnt(EmailCampaign),
        },
        "recent_failures": [
            {
                "id": str(f.id),
                "template_key": f.template_key,
                "provider": f.provider,
                "error_summary": f.error_summary,
                "created_at": f.created_at.isoformat(),
            }
            for f in failed_rows
        ],
    }


@router.get("/admin/templates")
async def admin_list_templates(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (await db.execute(select(EmailTemplate))).scalars().all()
    if not rows:
        for t in DEFAULT_TEMPLATES:
            html_body, text_body = render_branded_email(
                subject=t["subject"], heading=t["heading"], body_text=t["body"]
            )
            db.add(
                EmailTemplate(
                    template_key=t["template_key"],
                    name=t["name"],
                    category=t["category"],
                    subject=t["subject"],
                    html_body=html_body,
                    text_body=text_body,
                )
            )
        await db.commit()
        rows = (await db.execute(select(EmailTemplate))).scalars().all()
    return [
        {
            "template_key": t.template_key,
            "name": t.name,
            "category": t.category,
            "subject": t.subject,
            "is_active": t.is_active,
        }
        for t in rows
    ]


@router.put("/admin/templates/{template_key}")
async def admin_update_template(
    template_key: str,
    payload: TemplateUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    tpl = (
        await db.execute(select(EmailTemplate).where(EmailTemplate.template_key == template_key))
    ).scalar_one_or_none()
    if tpl is None:
        raise AppError("Template not found.", status_code=status.HTTP_404_NOT_FOUND)
    tpl.subject = payload.subject
    tpl.html_body = payload.html_body
    tpl.text_body = payload.text_body
    tpl.is_active = payload.is_active
    db.add(
        AdminAuditLog(
            actor_user_id=admin_user.id,
            action="email_template_updated",
            target_type="email_template",
            target_id=template_key,
            summary=f"Updated email template '{template_key}'",
        )
    )
    await db.commit()
    return {"template_key": template_key, "status": "updated"}


@router.get("/admin/campaigns")
async def admin_list_campaigns(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.execute(select(EmailCampaign).order_by(EmailCampaign.created_at.desc()))
    ).scalars().all()
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "subject": c.subject,
            "category": c.category,
            "status": c.status,
            "sent_count": c.sent_count,
            "scheduled_at": c.scheduled_at.isoformat() if c.scheduled_at else None,
            "last_run_at": c.last_run_at.isoformat() if c.last_run_at else None,
            "completed_at": c.completed_at.isoformat() if c.completed_at else None,
            "cancelled_at": c.cancelled_at.isoformat() if c.cancelled_at else None,
        }
        for c in rows
    ]


@router.post("/admin/campaigns", status_code=status.HTTP_201_CREATED)
async def admin_create_campaign(
    payload: CampaignCreateRequest,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    html_body, text_body = render_branded_email(
        subject=payload.subject, heading=payload.name, body_text=payload.body_text
    )
    camp = EmailCampaign(
        name=payload.name.strip(),
        subject=payload.subject.strip(),
        body_html=html_body,
        body_text=text_body,
        category=payload.category,
        status="scheduled" if payload.scheduled_at else "draft",
        scheduled_at=payload.scheduled_at,
    )
    db.add(camp)
    await db.flush()
    db.add(
        AdminAuditLog(
            actor_user_id=admin_user.id,
            action="email_campaign_created",
            target_type="email_campaign",
            target_id=str(camp.id),
            summary=f"Created email campaign '{camp.name}' ({camp.category})",
        )
    )
    await db.commit()
    return {"id": str(camp.id), "status": camp.status}


@router.patch("/admin/campaigns/{campaign_id}")
async def admin_update_campaign(
    campaign_id: UUID,
    payload: CampaignStatusRequest,
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    camp = await db.get(EmailCampaign, campaign_id)
    if camp is None:
        raise AppError("Campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
    if camp.status == "cancelled" and payload.status != "cancelled":
        raise AppError(
            "Cancelled campaigns cannot be resumed or reactivated.",
            status_code=status.HTTP_409_CONFLICT,
            code="campaign_cancelled",
        )
    camp.status = payload.status
    if payload.status == "cancelled":
        camp.cancelled_at = datetime.now(UTC)
    db.add(
        AdminAuditLog(
            actor_user_id=admin_user.id,
            action="email_campaign_status_updated",
            target_type="email_campaign",
            target_id=str(camp.id),
            summary=f"Updated campaign '{camp.name}' status={payload.status}",
        )
    )
    await db.commit()
    return {"id": str(camp.id), "status": camp.status}


@router.post("/admin/campaigns/process")
async def admin_process_due_campaigns(
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    stats = await process_due_campaigns(db)
    db.add(
        AdminAuditLog(
            actor_user_id=admin_user.id,
            action="email_campaign_worker_triggered",
            target_type="email_campaign_worker",
            target_id="manual",
            summary=(
                f"Campaign worker ran: processed={stats['campaigns_processed']} "
                f"sent={stats['sent']} failed={stats['failed']}"
            ),
        )
    )
    await db.commit()
    return stats


@router.post("/admin/deliveries/retry")
async def admin_retry_failed_deliveries(
    admin_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    stats = await retry_failed_deliveries(db)
    db.add(
        AdminAuditLog(
            actor_user_id=admin_user.id,
            action="email_deliveries_retried",
            target_type="email_delivery_log",
            target_id="batch",
            summary=(
                f"Retried failed deliveries: retried={stats['retried']} "
                f"sent={stats['sent']} failed={stats['failed']}"
            ),
        )
    )
    await db.commit()
    return stats
