"""Scheduled promotional campaign worker for HireProof Notify.

Strict guarantees:
- Only processes `active` campaigns or `scheduled` campaigns whose `scheduled_at <= now`.
- Never sends to `draft`, `paused`, `completed`, or `cancelled` campaigns.
- Re-checks campaign status before EVERY send so pause/cancellation takes effect immediately.
- Targets ONLY active users with explicit `MarketingConsent(consented=True)` AND matching
  `NotificationPreference` marketing opt-in enabled.
- Strictly excludes globally unsubscribed emails and previously bounced addresses.
- Prevents duplicate campaign sends via `campaign:{campaign_id}:{user_id}` idempotency key.
- Paces sends to respect `settings.email_rate_limit_per_second`.
- No-ops honestly when `EMAIL_PROVIDER=none` / unconfigured (keeps Resend disabled).
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote
from uuid import UUID

from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_async_session_factory
from app.models.notify import (
    EmailCampaign,
    EmailDeliveryLog,
    EmailUnsubscribeRecord,
    MarketingConsent,
    NotificationPreference,
)
from app.models.user import User
from app.services.notify_providers import (
    DeliveryResult,
    render_branded_email,
    send_email_via_provider,
)

logger = logging.getLogger("hireproof.notify.campaign_worker")

SendEmailFn = Callable[..., Awaitable[DeliveryResult]]

_worker_task: asyncio.Task[None] | None = None


def _ensure_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


async def _has_explicit_marketing_consent(
    db: AsyncSession, *, user_id: UUID, category: str
) -> bool:
    prefs = (
        await db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )
    ).scalar_one_or_none()
    if prefs is None:
        return False
    if category == "announcement":
        pref_ok = bool(prefs.marketing_product_news or prefs.marketing_promotions)
    else:
        pref_ok = bool(prefs.marketing_promotions or prefs.marketing_newsletters)
    if not pref_ok:
        return False

    latest_consent = (
        await db.execute(
            select(MarketingConsent)
            .where(MarketingConsent.user_id == user_id)
            .order_by(desc(MarketingConsent.created_at))
            .limit(1)
        )
    ).scalar_one_or_none()
    return bool(latest_consent is not None and latest_consent.consented)


async def process_due_campaigns(
    db: AsyncSession,
    *,
    now: datetime | None = None,
    settings: Settings | None = None,
    send_fn: SendEmailFn | None = None,
    sleep_fn: Callable[[float], Awaitable[None]] = asyncio.sleep,
) -> dict[str, Any]:
    """Process all due active/scheduled campaigns once with strict consent & rate limiting."""
    cfg = settings or get_settings()
    current_time = _ensure_utc(now or datetime.now(UTC))

    if not cfg.is_email_configured:
        return {
            "skipped_reason": "email_provider_not_configured",
            "campaigns_processed": 0,
            "sent": 0,
            "failed": 0,
            "suppressed": 0,
            "skipped_duplicates": 0,
            "halted_by_status_change": 0,
        }

    due_campaigns = (
        await db.execute(
            select(EmailCampaign)
            .where(
                or_(
                    EmailCampaign.status == "active",
                    EmailCampaign.status == "scheduled",
                )
            )
            .order_by(EmailCampaign.created_at.asc())
        )
    ).scalars().all()

    unsubscribed_emails = set(
        (await db.execute(select(EmailUnsubscribeRecord.email))).scalars().all()
    )
    bounced_emails = set(
        (
            await db.execute(
                select(EmailDeliveryLog.recipient_email).where(
                    EmailDeliveryLog.status == "bounced"
                )
            )
        ).scalars().all()
    )
    active_users = (
        await db.execute(select(User).where(User.is_active.is_(True)).order_by(User.created_at))
    ).scalars().all()

    sender = send_fn or send_email_via_provider
    pace_seconds = 1.0 / max(cfg.email_rate_limit_per_second, 1)

    stats = {
        "campaigns_processed": 0,
        "sent": 0,
        "failed": 0,
        "suppressed": 0,
        "skipped_duplicates": 0,
        "halted_by_status_change": 0,
    }
    first_send = True

    for campaign in due_campaigns:
        if campaign.status == "scheduled":
            if campaign.scheduled_at is None or _ensure_utc(campaign.scheduled_at) > current_time:
                continue
            campaign.status = "active"

        campaign.last_run_at = current_time
        await db.commit()
        stats["campaigns_processed"] += 1

        halted = False
        for user in active_users:
            # Re-read status live so mid-run Pause or Cancel stops immediately.
            live_status = (
                await db.execute(
                    select(EmailCampaign.status).where(EmailCampaign.id == campaign.id)
                )
            ).scalar_one_or_none()
            if live_status != "active":
                halted = True
                stats["halted_by_status_change"] += 1
                break

            clean_email = user.email.strip().lower()
            idem_key = f"campaign:{campaign.id}:{user.id}"

            already = (
                await db.execute(
                    select(EmailDeliveryLog).where(EmailDeliveryLog.idempotency_key == idem_key)
                )
            ).scalar_one_or_none()
            if already is not None and already.status in {"sent", "suppressed", "bounced"}:
                stats["skipped_duplicates"] += 1
                continue

            if clean_email in unsubscribed_emails:
                stats["suppressed"] += 1
                continue

            if clean_email in bounced_emails:
                stats["suppressed"] += 1
                continue

            if not await _has_explicit_marketing_consent(
                db, user_id=user.id, category=campaign.category
            ):
                stats["suppressed"] += 1
                continue

            # Provider rate-limit pacing between actual outbound requests.
            if not first_send and pace_seconds > 0:
                await sleep_fn(pace_seconds)
            first_send = False

            unsub_url = (
                f"{cfg.app_public_url.rstrip('/')}/settings/notifications"
                f"?unsubscribe={quote(clean_email)}"
            )
            html_body, text_body = render_branded_email(
                subject=campaign.subject,
                heading=campaign.name,
                body_text=campaign.body_text or campaign.subject,
                action_url=cfg.app_public_url,
                action_label="Open HireProof AI",
                unsubscribe_url=unsub_url,
            )

            log = already or EmailDeliveryLog(
                idempotency_key=idem_key,
                user_id=user.id,
                recipient_email=clean_email,
                template_key=campaign.template_key or "product_announcement",
                category="marketing",
                provider=cfg.email_provider,
                status="queued",
                attempts=0,
            )
            if already is None:
                db.add(log)
                await db.flush()

            log.attempts += 1
            try:
                res = await sender(
                    to_email=clean_email,
                    subject=campaign.subject,
                    html_body=html_body,
                    text_body=text_body,
                    settings=cfg,
                )
            except Exception as exc:
                res = DeliveryResult(
                    ok=False,
                    provider=cfg.email_provider,
                    error_summary=f"Campaign send error ({type(exc).__name__}).",
                )

            log.provider = res.provider
            if res.ok:
                log.status = "sent"
                log.sent_at = datetime.now(UTC)
                log.error_summary = None
                campaign.sent_count += 1
                stats["sent"] += 1
            elif res.is_bounce:
                log.status = "bounced"
                log.error_summary = res.error_summary
                bounced_emails.add(clean_email)
                stats["failed"] += 1
            else:
                log.status = "failed"
                log.error_summary = res.error_summary
                stats["failed"] += 1
            await db.commit()

        if not halted:
            campaign_ref = await db.get(EmailCampaign, campaign.id)
            if campaign_ref is not None and campaign_ref.status == "active":
                campaign_ref.status = "completed"
                campaign_ref.completed_at = datetime.now(UTC)
                await db.commit()

    return stats


async def _campaign_loop() -> None:
    cfg = get_settings()
    interval = max(cfg.email_campaign_interval_seconds, 10)
    while True:
        try:
            current_cfg = get_settings()
            if current_cfg.is_email_configured:
                async with get_async_session_factory()() as db:
                    await process_due_campaigns(db, settings=current_cfg)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Campaign worker tick error (%s)", type(exc).__name__)
        await asyncio.sleep(interval)


def start_campaign_worker_loop() -> None:
    global _worker_task
    cfg = get_settings()
    if cfg.environment == "test" or not cfg.email_campaign_worker_enabled:
        return
    if _worker_task is None or _worker_task.done():
        _worker_task = asyncio.create_task(_campaign_loop(), name="hireproof-campaign-worker")


async def stop_campaign_worker_loop() -> None:
    global _worker_task
    if _worker_task is not None and not _worker_task.done():
        _worker_task.cancel()
        try:
            await _worker_task
        except asyncio.CancelledError:
            pass
    _worker_task = None
