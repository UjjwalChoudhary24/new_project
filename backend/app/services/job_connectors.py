"""Official, permitted job discovery connectors (zero scraping circumvention).

Supported public/official APIs:
- Greenhouse Public Job Board API
- Lever Public Postings API
- Ashby Public Job Postings API
- Adzuna Developer API (requires ADZUNA_APP_ID & ADZUNA_APP_KEY in .env)

Restricted platforms (LinkedIn Jobs, Indeed, Naukri, Wellfound, Internshala) are
handled exclusively via candidate-submitted URL + pasted JD (ManualJobConnector).
"""

import html
import re
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import status

from app.core.config import get_settings
from app.core.exceptions import AppError, ServiceNotConfiguredError

_TAG_RE = re.compile(r"<[^>]+>")


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    return " ".join(html.unescape(_TAG_RE.sub(" ", raw)).split())


@dataclass(frozen=True)
class DiscoveredJob:
    external_id: str
    title: str
    company_name: str
    location: str | None
    work_mode: str | None
    salary_text: str | None
    apply_url: str
    raw_description: str


def parse_greenhouse_payload(board_token: str, payload: dict[str, Any]) -> list[DiscoveredJob]:
    items: list[DiscoveredJob] = []
    for job in payload.get("jobs") or []:
        loc = (job.get("location") or {}).get("name")
        items.append(
            DiscoveredJob(
                external_id=str(job.get("id")),
                title=str(job.get("title") or "Untitled Role")[:250],
                company_name=board_token[:200],
                location=str(loc)[:200] if loc else None,
                work_mode="Remote" if loc and "remote" in str(loc).lower() else None,
                salary_text=None,
                apply_url=str(job.get("absolute_url") or ""),
                raw_description=strip_html(job.get("content")),
            )
        )
    return [j for j in items if j.apply_url]


def parse_lever_payload(company_slug: str, payload: list[dict[str, Any]]) -> list[DiscoveredJob]:
    items: list[DiscoveredJob] = []
    for job in payload:
        categories = job.get("categories") or {}
        loc = categories.get("location")
        workplace = job.get("workplaceType")
        items.append(
            DiscoveredJob(
                external_id=str(job.get("id")),
                title=str(job.get("text") or "Untitled Role")[:250],
                company_name=company_slug[:200],
                location=str(loc)[:200] if loc else None,
                work_mode=str(workplace)[:60] if workplace else None,
                salary_text=None,
                apply_url=str(job.get("hostedUrl") or job.get("applyUrl") or ""),
                raw_description=strip_html(job.get("descriptionPlain") or job.get("description")),
            )
        )
    return [j for j in items if j.apply_url]


def parse_ashby_payload(company_slug: str, payload: dict[str, Any]) -> list[DiscoveredJob]:
    items: list[DiscoveredJob] = []
    for job in payload.get("jobs") or []:
        loc = job.get("location")
        is_remote = job.get("isRemote")
        items.append(
            DiscoveredJob(
                external_id=str(job.get("id")),
                title=str(job.get("title") or "Untitled Role")[:250],
                company_name=company_slug[:200],
                location=str(loc)[:200] if loc else None,
                work_mode="Remote" if is_remote else None,
                salary_text=None,
                apply_url=str(job.get("jobUrl") or job.get("applyUrl") or ""),
                raw_description=strip_html(
                    job.get("descriptionPlain") or job.get("descriptionHtml")
                ),
            )
        )
    return [j for j in items if j.apply_url]


async def fetch_jobs_from_source(
    *,
    source_slug: str,
    target_identifier: str,
    query: str | None = None,
) -> list[DiscoveredJob]:
    """Fetch public job listings from an authorized official API endpoint."""
    slug = source_slug.strip().lower()
    ident = target_identifier.strip()
    if not re.fullmatch(r"[A-Za-z0-9._-]+", ident) and slug in {"greenhouse", "lever", "ashby"}:
        raise AppError(
            "Invalid company board identifier. Use only letters, numbers, '-', '_', or '.'.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="invalid_board_identifier",
        )

    async with httpx.AsyncClient(timeout=20.0) as client:
        if slug == "greenhouse":
            url = f"https://boards-api.greenhouse.io/v1/boards/{ident}/jobs?content=true"
            resp = await _safe_get(client, url)
            return parse_greenhouse_payload(ident, resp.json())

        if slug == "lever":
            url = f"https://api.lever.co/v0/postings/{ident}?mode=json"
            resp = await _safe_get(client, url)
            return parse_lever_payload(ident, resp.json())

        if slug == "ashby":
            url = f"https://api.ashbyhq.com/posting-api/job-board/{ident}"
            resp = await _safe_get(client, url)
            return parse_ashby_payload(ident, resp.json())

        if slug == "adzuna":
            settings = get_settings()
            if not settings.adzuna_app_id or not settings.adzuna_app_key:
                raise ServiceNotConfiguredError(
                    "Adzuna API is not configured. Add ADZUNA_APP_ID and ADZUNA_APP_KEY "
                    "to backend/.env."
                )
            params = {
                "app_id": settings.adzuna_app_id.get_secret_value(),
                "app_key": settings.adzuna_app_key.get_secret_value(),
                "what": (query or ident).strip(),
                "results_per_page": 20,
            }
            url = f"https://api.adzuna.com/v1/api/jobs/{settings.adzuna_country}/search/1"
            resp = await _safe_get(client, url, params=params)
            data = resp.json()
            out: list[DiscoveredJob] = []
            for row in data.get("results") or []:
                smin, smax = row.get("salary_min"), row.get("salary_max")
                sal = f"{int(smin)} - {int(smax)}" if smin and smax else None
                out.append(
                    DiscoveredJob(
                        external_id=str(row.get("id")),
                        title=str(row.get("title") or "Untitled Role")[:250],
                        company_name=str(
                            (row.get("company") or {}).get("display_name") or "Unknown"
                        )[:200],
                        location=(
                            str((row.get("location") or {}).get("display_name") or "")[:200]
                            or None
                        ),
                        work_mode=None,
                        salary_text=sal,
                        apply_url=str(row.get("redirect_url") or ""),
                        raw_description=strip_html(row.get("description")),
                    )
                )
            return [j for j in out if j.apply_url]

    raise AppError(
        f"Unsupported job source '{source_slug}'. Use greenhouse, lever, ashby, adzuna, or manual.",
        status_code=status.HTTP_400_BAD_REQUEST,
        code="unsupported_job_source",
    )


async def _safe_get(
    client: httpx.AsyncClient,
    url: str,
    params: dict[str, Any] | None = None,
) -> httpx.Response:
    try:
        resp = await client.get(url, params=params)
    except httpx.HTTPError as exc:
        raise AppError(
            "Unable to reach the official job source API.",
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="job_source_unreachable",
        ) from exc
    if resp.status_code >= 400:
        raise AppError(
            f"Job source API returned status {resp.status_code}. Check the board ID or API key.",
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="job_source_error",
        )
    return resp
