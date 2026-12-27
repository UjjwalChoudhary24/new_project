"""Provider-agnostic Email & SMS adapters + branded HTML/plain-text email templates.

IMPORTANT:
- Credentials live strictly in backend env vars (`EMAIL_API_KEY`, `SMS_API_KEY`).
- Never pretend delivery succeeded when provider is unconfigured (`none`) or returns an error.
- Never log API keys or OTP codes.
"""

from __future__ import annotations

import asyncio
import html
import re
import smtplib
import ssl
from dataclasses import dataclass
from datetime import UTC, datetime
from email.message import EmailMessage
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.models.notify import EmailDeliveryLog, EmailUnsubscribeRecord

INDIAN_PHONE_RE = re.compile(r"^[6-9]\d{9}$")
E164_PHONE_RE = re.compile(r"^\+[1-9]\d{7,14}$")


def normalize_phone_number(raw: str) -> str | None:
    """Validate & normalize Indian 10-digit or international E.164 mobile numbers."""
    digits = re.sub(r"[\s\-()]+", "", raw.strip())
    if INDIAN_PHONE_RE.match(digits):
        return f"+91{digits}"
    if E164_PHONE_RE.match(digits):
        return digits
    return None


@dataclass
class DeliveryResult:
    ok: bool
    provider: str
    error_summary: str | None = None
    is_bounce: bool = False


def render_branded_email(
    *,
    subject: str,
    heading: str,
    body_text: str,
    highlight_code: str | None = None,
    action_url: str | None = None,
    action_label: str | None = None,
    unsubscribe_url: str | None = None,
) -> tuple[str, str]:
    """Render responsive HireProof AI HTML email + plain-text fallback."""
    safe_heading = html.escape(heading)
    safe_body = html.escape(body_text).replace("\n", "<br/>")
    code_html = (
        f'<div style="margin:20px 0;padding:16px;border-radius:10px;background:#eef2ff;'
        f'text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#4f46e5;">'
        f"{html.escape(highlight_code)}</div>"
        if highlight_code
        else ""
    )
    cta_html = (
        f'<p style="margin:20px 0;">'
        f'<a href="{html.escape(action_url)}" style="display:inline-block;padding:10px 18px;'
        f'border-radius:8px;background:#4f46e5;color:#ffffff;text-decoration:none;'
        f'font-size:13px;font-weight:600;">{html.escape(action_label or "Open HireProof AI")}</a>'
        f"</p>"
        if action_url
        else ""
    )
    unsub_html = (
        f'<p style="margin-top:20px;font-size:11px;color:#64748b;">'
        f'To stop receiving promotional emails, <a href="{html.escape(unsubscribe_url)}" '
        f'style="color:#4f46e5;">unsubscribe here</a>.</p>'
        if unsubscribe_url
        else ""
    )
    html_out = (
        '<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;'
        'font-family:Inter,Arial,sans-serif;color:#0f172a;">'
        '<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;'
        'border-radius:12px;padding:28px;">'
        '<p style="margin:0 0 12px;font-size:13px;font-weight:700;color:#4f46e5;">HireProof AI</p>'
        f'<h1 style="margin:0 0 12px;font-size:19px;">{safe_heading}</h1>'
        f'<p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">{safe_body}</p>'
        f"{code_html}{cta_html}{unsub_html}"
        '<hr style="margin:24px 0;border:none;border-top:1px solid #e2e8f0;"/>'
        '<p style="margin:0;font-size:11px;color:#64748b;">'
        "Don't Just Build a Resume. Build a Job-Ready Profile.</p></div></body></html>"
    )
    text_out = f"{subject}\n\n{heading}\n\n{body_text}"
    if highlight_code:
        text_out += f"\n\nCode: {highlight_code}"
    if action_url:
        text_out += f"\n\n{action_label or 'Link'}: {action_url}"
    if unsubscribe_url:
        text_out += f"\n\nUnsubscribe: {unsubscribe_url}"
    return html_out, text_out


DEFAULT_TEMPLATES: list[dict[str, str]] = [
    {
        "template_key": "otp_verification",
        "name": "OTP Verification",
        "category": "transactional",
        "subject": "Your HireProof AI verification code",
        "heading": "Verify your sign-in",
        "body": "Use this one-time code to continue. It expires in 5 minutes.",
    },
    {
        "template_key": "welcome",
        "name": "Welcome Email",
        "category": "transactional",
        "subject": "Welcome to HireProof AI",
        "heading": "Build your job-ready profile",
        "body": "Your HireProof AI account is ready. Complete your profile to unlock matches.",
    },
    {
        "template_key": "account_verification",
        "name": "Account Verification",
        "category": "transactional",
        "subject": "Confirm your HireProof AI contact details",
        "heading": "Verify your contact",
        "body": "Confirm your email address to keep your HireProof AI account secure.",
    },
    {
        "template_key": "connection_request",
        "name": "New Connection Request",
        "category": "optional",
        "subject": "New connection request on HireProof Connect",
        "heading": "Someone wants to connect",
        "body": "You received a new professional connection request on HireProof Connect.",
    },
    {
        "template_key": "connection_accepted",
        "name": "Connection Accepted",
        "category": "optional",
        "subject": "Your connection request was accepted",
        "heading": "You have a new connection",
        "body": "Your connection request was accepted. You can now collaborate and message.",
    },
    {
        "template_key": "new_message",
        "name": "New Message Notification",
        "category": "optional",
        "subject": "New direct message on HireProof Connect",
        "heading": "You have a new message",
        "body": "Sign in to HireProof Connect to read and reply securely.",
    },
    {
        "template_key": "job_application_submitted",
        "name": "Job Application Submitted",
        "category": "transactional",
        "subject": "Your job application has been recorded",
        "heading": "Application submitted",
        "body": "Your application is saved in your HireProof AI Application Tracker.",
    },
    {
        "template_key": "application_update",
        "name": "Application Status Updated",
        "category": "transactional",
        "subject": "Update on your job application",
        "heading": "Application status changed",
        "body": "Check your HireProof AI dashboard for the latest application update.",
    },
    {
        "template_key": "interview_invitation",
        "name": "Interview Invitation",
        "category": "transactional",
        "subject": "Interview invitation on HireProof AI",
        "heading": "You received an interview invitation",
        "body": "Open HireProof Connect messages to review details and respond.",
    },
    {
        "template_key": "recruiter_feedback",
        "name": "Recruiter Feedback Received",
        "category": "transactional",
        "subject": "New factual job-related feedback shared with you",
        "heading": "Skill Gap Feedback available",
        "body": "A recruiter shared structured improvement feedback you can add to your roadmap.",
    },
    {
        "template_key": "skill_gap_recommendation",
        "name": "Skill Gap Recommendation",
        "category": "optional",
        "subject": "New skill-gap recommendation from MatchAI",
        "heading": "Close a priority skill gap",
        "body": "Review a new recommended skill action based on your target job requirements.",
    },
    {
        "template_key": "roadmap_recommendation",
        "name": "Career Roadmap Update",
        "category": "optional",
        "subject": "Updated learning milestone for your target role",
        "heading": "Next step in your Career Roadmap",
        "body": "Review new recommended projects and milestones on your roadmap.",
    },
    {
        "template_key": "job_recommendations",
        "name": "New Job Recommendations",
        "category": "optional",
        "subject": "New job matches on HireProof MatchAI",
        "heading": "Roles matching your profile",
        "body": "Open HireProof MatchAI to inspect transparent compatibility breakdowns.",
    },
    {
        "template_key": "company_update",
        "name": "Company Verification Status",
        "category": "optional",
        "subject": "HireProof AI company verification update",
        "heading": "Company profile update",
        "body": "There is an update regarding your company verification status.",
    },
    {
        "template_key": "job_listing_status",
        "name": "Job Listing Status",
        "category": "optional",
        "subject": "Job listing status update on HireProof AI",
        "heading": "Job posting status changed",
        "body": "Review your recruiter dashboard for moderation or approval details.",
    },
    {
        "template_key": "security_alert",
        "name": "Security Alerts",
        "category": "transactional",
        "subject": "Security notice for your HireProof AI account",
        "heading": "Account security update",
        "body": "A security-sensitive change occurred on your account. Review your settings.",
    },
    {
        "template_key": "product_announcement",
        "name": "Product Announcements",
        "category": "marketing",
        "subject": "What's new at HireProof AI",
        "heading": "New features & career tips",
        "body": "Explore the latest HireProof AI tools to strengthen your job readiness.",
    },
]


def _send_smtp_sync(
    *,
    host: str,
    port: int,
    username: str,
    password: str,
    use_tls: bool,
    from_name: str,
    from_email: str,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    reply_to: str | None,
) -> None:
    """Blocking SMTP send executed in a worker thread with strict TLS certificate validation."""
    msg = EmailMessage()
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = to_email
    msg["Subject"] = subject
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    tls_context = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=10.0, context=tls_context) as server:
            server.ehlo()
            server.login(username, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=10.0) as server:
            server.ehlo()
            if use_tls:
                server.starttls(context=tls_context)
                server.ehlo()
            server.login(username, password)
            server.send_message(msg)


async def _send_via_smtp(
    *,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    cfg: Settings,
) -> DeliveryResult:
    """Deliver email via Brevo / generic SMTP with bounded retries and zero secret leakage."""
    username = (cfg.smtp_username or "").strip()
    password = cfg.get_smtp_password() or ""
    if not (cfg.smtp_host.strip() and username and password):
        return DeliveryResult(
            ok=False,
            provider=cfg.email_provider,
            error_summary="SMTP credentials are not configured.",
        )

    for attempt in range(3):
        try:
            await asyncio.to_thread(
                _send_smtp_sync,
                host=cfg.smtp_host.strip(),
                port=cfg.smtp_port,
                username=username,
                password=password,
                use_tls=cfg.smtp_use_tls,
                from_name=cfg.email_from_name,
                from_email=cfg.email_from,
                to_email=to_email,
                subject=subject,
                html_body=html_body,
                text_body=text_body,
                reply_to=cfg.email_reply_to,
            )
            return DeliveryResult(ok=True, provider=cfg.email_provider)
        except smtplib.SMTPAuthenticationError as exc:
            raw_err = (
                exc.smtp_error.decode("utf-8", errors="ignore").lower()
                if isinstance(exc.smtp_error, (bytes, bytearray))
                else str(exc.smtp_error or "").lower()
            )
            if "ip" in raw_err or "authoris" in raw_err or "authoriz" in raw_err:
                detail = f"Brevo rejected outbound IP (code {exc.smtp_code}). Check Authorised IPs."
            elif "not activated" in raw_err or "enable" in raw_err or "suspend" in raw_err:
                detail = (
                    f"Brevo SMTP account not activated (code {exc.smtp_code}). "
                    "Check Brevo dashboard."
                )
            elif "authentication failed" in raw_err or "5.7.8" in raw_err:
                detail = (
                    f"SMTP auth rejected (code {exc.smtp_code}). "
                    "Verify exact SMTP_USERNAME and xsmtpsib- SMTP_PASSWORD."
                )
            else:
                detail = f"SMTP authentication failed (code {exc.smtp_code})."
            return DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary=detail,
            )
        except smtplib.SMTPSenderRefused as exc:
            return DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary=f"SMTP sender refused (code {exc.smtp_code}). Verify EMAIL_FROM.",
            )
        except smtplib.SMTPRecipientsRefused:
            return DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary="Recipient address refused by SMTP server.",
                is_bounce=True,
            )
        except (smtplib.SMTPException, OSError, TimeoutError):
            if attempt < 2:
                await asyncio.sleep(0.4 * (attempt + 1))
                continue
            return DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary="Network or SMTP error reaching email server.",
            )

    return DeliveryResult(ok=False, provider=cfg.email_provider, error_summary="Delivery failed.")


async def send_email_via_provider(
    *,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    settings: Settings | None = None,
) -> DeliveryResult:
    """Deliver an email using the configured provider adapter (with transient retry)."""
    cfg = settings or get_settings()
    if not cfg.is_email_configured:
        return DeliveryResult(
            ok=False,
            provider=cfg.email_provider,
            error_summary=(
                "Email provider is not configured. Set EMAIL_PROVIDER and credentials in .env."
            ),
        )

    if cfg.email_provider in {"brevo", "smtp"}:
        return await _send_via_smtp(
            to_email=to_email,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            cfg=cfg,
        )

    api_key = cfg.get_active_email_key() or ""
    sender = f"{cfg.email_from_name} <{cfg.email_from}>"

    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                if cfg.email_provider == "resend":
                    payload: dict[str, Any] = {
                        "from": sender,
                        "to": [to_email],
                        "subject": subject,
                        "html": html_body,
                        "text": text_body,
                    }
                    if cfg.email_reply_to:
                        payload["reply_to"] = cfg.email_reply_to
                    resp = await client.post(
                        "https://api.resend.com/emails",
                        headers={"Authorization": f"Bearer {api_key}"},
                        json=payload,
                    )
                elif cfg.email_provider == "sendgrid":
                    resp = await client.post(
                        "https://api.sendgrid.com/v3/mail/send",
                        headers={"Authorization": f"Bearer {api_key}"},
                        json={
                            "personalizations": [{"to": [{"email": to_email}]}],
                            "from": {"email": cfg.email_from, "name": cfg.email_from_name},
                            "subject": subject,
                            "content": [
                                {"type": "text/plain", "value": text_body},
                                {"type": "text/html", "value": html_body},
                            ],
                        },
                    )
                else:
                    return DeliveryResult(
                        ok=False,
                        provider=cfg.email_provider,
                        error_summary="SMTP adapter requires direct mail server config.",
                    )

            if 200 <= resp.status_code < 300:
                return DeliveryResult(ok=True, provider=cfg.email_provider)
            if resp.status_code in {429, 500, 502, 503, 504} and attempt < 2:
                await asyncio.sleep(0.4 * (attempt + 1))
                continue
            if resp.status_code in {400, 422} and "bounce" in resp.text.lower():
                return DeliveryResult(
                    ok=False,
                    provider=cfg.email_provider,
                    error_summary=f"Recipient address bounced (HTTP {resp.status_code}).",
                    is_bounce=True,
                )
            return DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary=f"Provider returned HTTP {resp.status_code}.",
            )
        except httpx.HTTPError:
            if attempt < 2:
                await asyncio.sleep(0.4 * (attempt + 1))
                continue
            return DeliveryResult(
                ok=False,
                provider=cfg.email_provider,
                error_summary="Network error reaching email provider.",
            )

    return DeliveryResult(ok=False, provider=cfg.email_provider, error_summary="Delivery failed.")


async def send_sms_otp_via_provider(
    *,
    phone_e164: str,
    code: str,
    settings: Settings | None = None,
) -> DeliveryResult:
    """Deliver SMS OTP through configured provider (never claims success if unconfigured)."""
    cfg = settings or get_settings()
    if not cfg.is_sms_configured:
        return DeliveryResult(
            ok=False,
            provider=cfg.sms_provider,
            error_summary=(
                "SMS provider is not configured. Set SMS_PROVIDER and SMS_API_KEY in .env."
            ),
        )
    # Real MSG91 / Twilio HTTP requests execute only when credentials are configured.
    api_key = cfg.sms_api_key.get_secret_value().strip() if cfg.sms_api_key else ""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if cfg.sms_provider == "msg91":
                resp = await client.post(
                    "https://control.msg91.com/api/v5/otp",
                    headers={"authkey": api_key},
                    json={"mobile": phone_e164.lstrip("+"), "otp": code},
                )
            else:
                return DeliveryResult(
                    ok=False,
                    provider=cfg.sms_provider,
                    error_summary="Configure Twilio Account SID/token in SMS adapter to enable.",
                )
        if 200 <= resp.status_code < 300:
            return DeliveryResult(ok=True, provider=cfg.sms_provider)
        return DeliveryResult(
            ok=False,
            provider=cfg.sms_provider,
            error_summary=f"SMS provider returned HTTP {resp.status_code}.",
        )
    except httpx.HTTPError:
        return DeliveryResult(
            ok=False,
            provider=cfg.sms_provider,
            error_summary="Network error reaching SMS provider.",
        )


async def queue_and_log_email(
    db: AsyncSession,
    *,
    idempotency_key: str,
    recipient_email: str,
    template_key: str,
    category: str,
    subject: str,
    heading: str,
    body_text: str,
    user_id: Any | None = None,
    highlight_code: str | None = None,
    unsubscribe_url: str | None = None,
) -> EmailDeliveryLog:
    """Idempotently send & record an email delivery (honoring global unsubscribe for marketing)."""
    existing = (
        await db.execute(
            select(EmailDeliveryLog).where(EmailDeliveryLog.idempotency_key == idempotency_key)
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    clean_email = recipient_email.strip().lower()
    cfg = get_settings()

    if category == "marketing":
        suppressed = (
            await db.execute(
                select(EmailUnsubscribeRecord.id).where(
                    EmailUnsubscribeRecord.email == clean_email
                )
            )
        ).scalar_one_or_none()
        if suppressed is not None:
            log = EmailDeliveryLog(
                idempotency_key=idempotency_key,
                user_id=user_id,
                recipient_email=clean_email,
                template_key=template_key,
                category=category,
                provider=cfg.email_provider,
                status="suppressed",
                attempts=0,
                error_summary="Recipient unsubscribed from marketing emails.",
            )
            db.add(log)
            await db.flush()
            return log

    html_body, text_body = render_branded_email(
        subject=subject,
        heading=heading,
        body_text=body_text,
        highlight_code=highlight_code,
        unsubscribe_url=unsubscribe_url,
    )
    res = await send_email_via_provider(
        to_email=clean_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        settings=cfg,
    )
    log = EmailDeliveryLog(
        idempotency_key=idempotency_key,
        user_id=user_id,
        recipient_email=clean_email,
        template_key=template_key,
        category=category,
        provider=res.provider,
        status="sent" if res.ok else "failed",
        attempts=1,
        error_summary=res.error_summary,
        sent_at=datetime.now(UTC) if res.ok else None,
    )
    db.add(log)
    await db.flush()
    return log
