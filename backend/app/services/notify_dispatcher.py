"""Reliable background email dispatcher for HireProof Notify application events.

Design invariants:
- Transactional/activity events remain strictly separate from marketing campaigns.
- Email provider failures NEVER raise into or roll back application transactions.
- Delivery is idempotent via `EmailDeliveryLog.idempotency_key`.
- Retries use bounded attempts (`settings.email_max_retries`) and controlled backoff.
- Unconfigured providers (`EMAIL_PROVIDER=none`) record `failed` — NEVER `sent`.
- Zero secrets, API keys, OTPs, or confidential recruiter notes are placed in emails.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings, get_settings
from app.core.database import get_async_session_factory
from app.models.notify import (
    EmailDeliveryLog,
    EmailUnsubscribeRecord,
    NotificationPreference,
)
from app.models.phase4 import RecruiterProfile
from app.models.user import User
from app.services.notify_providers import (
    DeliveryResult,
    render_branded_email,
    send_email_via_provider,
)

logger = logging.getLogger("hireproof.notify.dispatcher")

SendEmailFn = Callable[..., Awaitable[DeliveryResult]]

# Map event preference fields strictly to non-marketing toggles.
NON_MARKETING_PREF_FIELDS = {
    "security_alerts",
    "account_verification",
    "application_updates",
    "interview_updates",
    "job_recommendations",
    "company_updates",
    "connection_activity",
    "weekly_digest",
    "career_suggestions",
}


async def _is_pref_enabled(
    db: AsyncSession, *, user_id: UUID, preference_field: str | None
) -> bool:
    if not preference_field or preference_field not in NON_MARKETING_PREF_FIELDS:
        return True
    prefs = (
        await db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )
    ).scalar_one_or_none()
    if prefs is None:
        return True
    return bool(getattr(prefs, preference_field, True))


async def _has_bounced(db: AsyncSession, email: str) -> bool:
    row = (
        await db.execute(
            select(EmailDeliveryLog.id)
            .where(
                EmailDeliveryLog.recipient_email == email,
                EmailDeliveryLog.status == "bounced",
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    return row is not None


async def dispatch_event_email(
    db: AsyncSession,
    *,
    idempotency_key: str,
    user_id: UUID,
    template_key: str,
    category: str,
    subject: str,
    heading: str,
    body_text: str,
    action_path: str | None = None,
    action_label: str | None = None,
    preference_field: str | None = None,
    settings: Settings | None = None,
    send_fn: SendEmailFn | None = None,
    sleep_fn: Callable[[float], Awaitable[None]] = asyncio.sleep,
) -> EmailDeliveryLog | None:
    """Idempotently deliver a single transactional/optional event email with retries.

    Enforces separation: `category` must never be `'marketing'` on this path.
    """
    if category == "marketing":
        raise ValueError("Use campaign_worker for marketing emails.")

    cfg = settings or get_settings()
    existing = (
        await db.execute(
            select(EmailDeliveryLog).where(EmailDeliveryLog.idempotency_key == idempotency_key)
        )
    ).scalar_one_or_none()
    if existing is not None and existing.status in {"sent", "suppressed", "bounced"}:
        return existing
    if existing is not None and existing.attempts >= cfg.email_max_retries:
        return existing

    user = await db.get(User, user_id)
    if user is None or not user.is_active:
        return None
    clean_email = user.email.strip().lower()

    if existing is None:
        log = EmailDeliveryLog(
            idempotency_key=idempotency_key,
            user_id=user.id,
            recipient_email=clean_email,
            template_key=template_key,
            category=category,
            provider=cfg.email_provider,
            status="queued",
            attempts=0,
        )
        db.add(log)
        await db.flush()
    else:
        log = existing
        log.provider = cfg.email_provider

    # Check user's non-marketing notification preference (unsubscribing from marketing
    # does NOT suppress essential transactional or opted-in activity notifications).
    if not await _is_pref_enabled(db, user_id=user.id, preference_field=preference_field):
        log.status = "suppressed"
        log.error_summary = f"Disabled by user preference '{preference_field}'."
        await db.flush()
        return log

    if await _has_bounced(db, clean_email):
        log.status = "bounced"
        log.error_summary = "Skipped: recipient address previously bounced."
        await db.flush()
        return log

    # Do not waste retries or claim success when email provider is unconfigured.
    if not cfg.is_email_configured:
        log.status = "failed"
        log.attempts = max(log.attempts, 1)
        log.provider = cfg.email_provider
        log.error_summary = (
            "Email provider is not configured. Set EMAIL_PROVIDER and credentials in .env."
        )
        await db.flush()
        return log

    action_url = (
        f"{cfg.app_public_url.rstrip('/')}/{action_path.lstrip('/')}" if action_path else None
    )
    html_body, text_body = render_branded_email(
        subject=subject,
        heading=heading,
        body_text=body_text,
        action_url=action_url,
        action_label=action_label,
    )

    sender = send_fn or send_email_via_provider
    remaining = max(cfg.email_max_retries - log.attempts, 1)
    for idx in range(remaining):
        log.attempts += 1
        try:
            res = await sender(
                to_email=clean_email,
                subject=subject,
                html_body=html_body,
                text_body=text_body,
                settings=cfg,
            )
        except Exception as exc:
            logger.warning(
                "Event email attempt %s failed for template=%s (%s)",
                log.attempts,
                template_key,
                type(exc).__name__,
            )
            res = DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary=f"Unexpected delivery error ({type(exc).__name__}).",
            )

        log.provider = res.provider
        if res.ok:
            log.status = "sent"
            log.error_summary = None
            log.sent_at = datetime.now(UTC)
            await db.flush()
            return log

        if res.is_bounce:
            log.status = "bounced"
            log.error_summary = res.error_summary
            await db.flush()
            return log

        log.status = "failed"
        log.error_summary = res.error_summary
        if idx + 1 < remaining:
            await sleep_fn(0.25 * (2**idx))

    await db.flush()
    return log


async def _run_in_isolated_session(
    coro_fn: Callable[[AsyncSession], Awaitable[Any]],
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    """Execute background email work in its own DB session — never breaks caller."""
    factory = session_factory or get_async_session_factory()
    try:
        async with factory() as db:
            await coro_fn(db)
            await db.commit()
    except Exception as exc:
        logger.warning("Background email dispatch failed safely (%s)", type(exc).__name__)


def enqueue_event_email(
    background_tasks: BackgroundTasks,
    *,
    idempotency_key: str,
    user_id: UUID,
    template_key: str,
    category: str,
    subject: str,
    heading: str,
    body_text: str,
    action_path: str | None = None,
    action_label: str | None = None,
    preference_field: str | None = None,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    """Schedule a non-blocking post-commit event email task."""

    async def _task(db: AsyncSession) -> None:
        await dispatch_event_email(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            template_key=template_key,
            category=category,
            subject=subject,
            heading=heading,
            body_text=body_text,
            action_path=action_path,
            action_label=action_label,
            preference_field=preference_field,
        )

    background_tasks.add_task(_run_in_isolated_session, _task, session_factory)


# --- Domain Event Helpers (7 Core Automated Notification Events) ---
def enqueue_application_submitted(
    background_tasks: BackgroundTasks,
    *,
    user_id: UUID,
    application_id: UUID,
    company_name: str,
    job_role: str,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"app_submitted:{application_id}",
        user_id=user_id,
        template_key="job_application_submitted",
        category="transactional",
        subject=f"Application recorded: {job_role} at {company_name}",
        heading="Application submitted",
        body_text=(
            f"Your application for {job_role} at {company_name} has been recorded "
            "in your HireProof AI Application Tracker."
        ),
        action_path="/candidate/applications",
        action_label="View Applications",
        preference_field="application_updates",
        session_factory=session_factory,
    )


def enqueue_application_status_changed(
    background_tasks: BackgroundTasks,
    *,
    user_id: UUID,
    application_id: UUID,
    event_tag: str,
    company_name: str,
    job_role: str,
    old_status: str,
    new_status: str,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"app_status:{application_id}:{old_status}:{new_status}:{event_tag}",
        user_id=user_id,
        template_key="application_update",
        category="transactional",
        subject=f"Application update: {job_role} at {company_name}",
        heading="Application status changed",
        body_text=(
            f"Your application for {job_role} at {company_name} moved from "
            f"'{old_status}' to '{new_status}'."
        ),
        action_path="/candidate/applications",
        action_label="Track Application",
        preference_field="application_updates",
        session_factory=session_factory,
    )


def enqueue_interview_invitation(
    background_tasks: BackgroundTasks,
    *,
    candidate_user_id: UUID,
    reference_id: str,
    sender_name: str,
    job_title: str | None = None,
    action_path: str = "/connect/messages",
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    role_text = f" for {job_title}" if job_title else ""
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"interview_invite:{reference_id}",
        user_id=candidate_user_id,
        template_key="interview_invitation",
        category="transactional",
        subject=f"Interview invitation{role_text} from {sender_name}",
        heading="You received an interview invitation",
        body_text=(
            f"{sender_name} invited you to an interview{role_text} on HireProof AI. "
            "Sign in to review the details and respond."
        ),
        action_path=action_path,
        action_label="View Invitation",
        preference_field="interview_updates",
        session_factory=session_factory,
    )


def enqueue_recruiter_feedback_shared(
    background_tasks: BackgroundTasks,
    *,
    candidate_user_id: UUID,
    feedback_id: UUID,
    job_title: str,
    target_requirement: str,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    # NEVER include confidential internal notes or private assessments in email bodies.
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"recruiter_feedback:{feedback_id}",
        user_id=candidate_user_id,
        template_key="recruiter_feedback",
        category="transactional",
        subject=f"New Skill Gap Feedback for {job_title}",
        heading="Structured feedback shared with you",
        body_text=(
            f"A recruiter shared job-related feedback regarding '{target_requirement}' "
            f"for {job_title}. Sign in to review and optionally add it to your roadmap."
        ),
        action_path="/candidate/matchai",
        action_label="Review Feedback",
        preference_field="application_updates",
        session_factory=session_factory,
    )


def enqueue_connection_request(
    background_tasks: BackgroundTasks,
    *,
    receiver_user_id: UUID,
    request_id: UUID,
    sender_name: str,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"conn_request:{request_id}",
        user_id=receiver_user_id,
        template_key="connection_request",
        category="optional",
        subject=f"{sender_name} sent you a connection request",
        heading="New connection request",
        body_text=(
            f"{sender_name} would like to connect with you on HireProof Connect."
        ),
        action_path="/connect/requests",
        action_label="View Request",
        preference_field="connection_activity",
        session_factory=session_factory,
    )


def enqueue_connection_accepted(
    background_tasks: BackgroundTasks,
    *,
    sender_user_id: UUID,
    request_id: UUID,
    accepter_name: str,
    accepter_id: UUID,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"conn_accepted:{request_id}",
        user_id=sender_user_id,
        template_key="connection_accepted",
        category="optional",
        subject=f"{accepter_name} accepted your connection request",
        heading="You have a new connection",
        body_text=(
            f"{accepter_name} accepted your request on HireProof Connect. "
            "You can now collaborate and send direct messages."
        ),
        action_path=f"/connect/profile/{accepter_id}",
        action_label="View Profile",
        preference_field="connection_activity",
        session_factory=session_factory,
    )


def enqueue_roadmap_updated(
    background_tasks: BackgroundTasks,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    update_tag: str,
    target_role: str,
    summary: str,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    enqueue_event_email(
        background_tasks,
        idempotency_key=f"roadmap_update:{roadmap_id}:{update_tag}",
        user_id=user_id,
        template_key="roadmap_recommendation",
        category="optional",
        subject=f"Career Roadmap update: {target_role}",
        heading="Your Career Roadmap was updated",
        body_text=summary,
        action_path="/candidate/roadmap",
        action_label="Open Roadmap",
        preference_field="career_suggestions",
        session_factory=session_factory,
    )


def enqueue_company_verification_updated(
    background_tasks: BackgroundTasks,
    *,
    company_id: UUID,
    company_name: str,
    is_verified: bool,
    event_tag: str,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> None:
    status_label = "verified" if is_verified else "unverified / pending review"

    async def _task(db: AsyncSession) -> None:
        recruiters = (
            await db.execute(
                select(RecruiterProfile.user_id).where(RecruiterProfile.company_id == company_id)
            )
        ).scalars().all()
        for uid in recruiters:
            await dispatch_event_email(
                db,
                idempotency_key=f"company_verify:{company_id}:{is_verified}:{event_tag}:{uid}",
                user_id=uid,
                template_key="company_update",
                category="optional",
                subject=f"Company verification status updated: {company_name}",
                heading=f"{company_name} is now {status_label}",
                body_text=(
                    f"A platform administrator updated the verification status of {company_name} "
                    f"to '{status_label}'."
                ),
                action_path="/recruiter/dashboard",
                action_label="Open Recruiter Dashboard",
                preference_field="company_updates",
            )

    background_tasks.add_task(_run_in_isolated_session, _task, session_factory)


async def retry_failed_deliveries(
    db: AsyncSession,
    *,
    limit: int = 50,
    settings: Settings | None = None,
    send_fn: SendEmailFn | None = None,
    sleep_fn: Callable[[float], Awaitable[None]] = asyncio.sleep,
) -> dict[str, Any]:
    """Retry eligible non-marketing failed deliveries under max_retries."""
    cfg = settings or get_settings()
    if not cfg.is_email_configured:
        return {
            "skipped_reason": "email_provider_not_configured",
            "retried": 0,
            "sent": 0,
            "failed": 0,
        }

    rows = (
        await db.execute(
            select(EmailDeliveryLog)
            .where(
                EmailDeliveryLog.category != "marketing",
                EmailDeliveryLog.status == "failed",
                EmailDeliveryLog.attempts < cfg.email_max_retries,
                EmailDeliveryLog.user_id.is_not(None),
            )
            .order_by(EmailDeliveryLog.created_at.asc())
            .limit(limit)
        )
    ).scalars().all()

    retried = 0
    sent = 0
    failed = 0
    for row in rows:
        if row.user_id is None:
            continue
        # Never retry suppressed or unsubscribed marketing rows (double-guard).
        if row.category == "marketing":
            continue
        suppressed = (
            await db.execute(
                select(EmailUnsubscribeRecord.id).where(
                    EmailUnsubscribeRecord.email == row.recipient_email
                )
            )
        ).scalar_one_or_none()
        if suppressed is not None and row.category == "marketing":
            continue
        res = await dispatch_event_email(
            db,
            idempotency_key=row.idempotency_key,
            user_id=row.user_id,
            template_key=row.template_key,
            category=row.category,
            subject=f"HireProof AI notification ({row.template_key.replace('_', ' ')})",
            heading="HireProof AI notification",
            body_text="Please sign in to HireProof AI to view the latest update on your account.",
            settings=cfg,
            send_fn=send_fn,
            sleep_fn=sleep_fn,
        )
        retried += 1
        if res and res.status == "sent":
            sent += 1
        else:
            failed += 1

    await db.commit()
    return {"retried": retried, "sent": sent, "failed": failed}
