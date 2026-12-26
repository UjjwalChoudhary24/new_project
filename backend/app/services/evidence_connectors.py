"""Official public evidence connectors (GitHub, Hugging Face) + SSRF-safe URL validator."""

import ipaddress
import re
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import status

from app.core.exceptions import AppError

DEPENDENCY_FILENAMES = {
    "requirements.txt",
    "pyproject.toml",
    "package.json",
    "go.mod",
    "cargo.toml",
    "pom.xml",
    "dockerfile",
}


def validate_safe_external_url(raw_url: str) -> str:
    """Block non-HTTP(S) schemes and loopback/private/link-local hosts (SSRF protection)."""
    url = raw_url.strip()
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise AppError(
            "URL must use http:// or https:// with a valid hostname.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="unsafe_url",
        )
    host = parsed.hostname.lower()
    if host in {"localhost", "metadata.google.internal"} or host.endswith(".local"):
        raise AppError(
            "Private or local addresses are not allowed.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="unsafe_url",
        )
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise AppError(
                "Private IP addresses are not allowed.",
                status_code=status.HTTP_400_BAD_REQUEST,
                code="unsafe_url",
            )
    except ValueError:
        pass
    return url


def parse_github_repo_facts(
    repo: dict[str, Any],
    root_entries: list[str] | None = None,
) -> dict[str, Any]:
    """Extract factual repo signals (README, tests, deps, languages) without star/commit bias."""
    entries = {e.lower() for e in (root_entries or [])}
    has_readme = any(e.startswith("readme") for e in entries)
    has_tests = any(e in {"test", "tests", "__tests__", "spec"} or "test" in e for e in entries)
    dep_files = sorted(e for e in entries if e in DEPENDENCY_FILENAMES)
    primary = repo.get("language")
    langs = [str(primary)] if primary else []
    topics = [str(t) for t in (repo.get("topics") or [])]

    parts = []
    if primary:
        parts.append(f"Primary language: {primary}.")
    if has_readme:
        parts.append("Includes README documentation.")
    if has_tests:
        parts.append("Contains a test directory/files.")
    if dep_files:
        parts.append(f"Dependency manifests: {', '.join(dep_files)}.")
    summary = " ".join(parts) or "Public repository indexed (limited root metadata available)."

    return {
        "repo_full_name": str(repo.get("full_name") or repo.get("name") or "unknown")[:255],
        "repo_url": str(repo.get("html_url") or ""),
        "description": str(repo.get("description") or "") or None,
        "primary_language": str(primary)[:80] if primary else None,
        "languages": langs,
        "topics": topics,
        "has_readme": has_readme,
        "has_tests": has_tests,
        "dependency_files": dep_files,
        "technical_summary": summary,
    }


async def fetch_github_public_repos(username: str, limit: int = 10) -> list[dict[str, Any]]:
    """Fetch public GitHub repositories via the official REST API (no private access)."""
    clean_user = username.strip().lstrip("@")
    if not re.fullmatch(r"[A-Za-z0-9-]+", clean_user):
        raise AppError("Invalid GitHub username.", status_code=status.HTTP_400_BAD_REQUEST)

    headers = {"Accept": "application/vnd.github+json", "User-Agent": "HireProofAI/0.1"}
    async with httpx.AsyncClient(timeout=15.0, headers=headers) as client:
        resp = await client.get(
            f"https://api.github.com/users/{clean_user}/repos",
            params={"per_page": min(limit, 20), "sort": "updated", "type": "owner"},
        )
        if resp.status_code == 404:
            raise AppError("GitHub user not found.", status_code=status.HTTP_404_NOT_FOUND)
        if resp.status_code >= 400:
            raise AppError(
                f"GitHub API returned status {resp.status_code}. Try again later.",
                status_code=status.HTTP_502_BAD_GATEWAY,
            )
        repos = resp.json()
        analyzed: list[dict[str, Any]] = []
        for repo in repos[:limit]:
            if repo.get("fork"):
                continue
            full_name = repo.get("full_name")
            root_names: list[str] = []
            if full_name:
                c_resp = await client.get(f"https://api.github.com/repos/{full_name}/contents")
                if c_resp.status_code == 200 and isinstance(c_resp.json(), list):
                    root_names = [str(item.get("name", "")) for item in c_resp.json()]
            analyzed.append(parse_github_repo_facts(repo, root_names))
        return analyzed


async def fetch_huggingface_public_models(username: str, limit: int = 10) -> list[dict[str, Any]]:
    """Fetch public models from the official Hugging Face Hub API."""
    clean_user = username.strip().lstrip("@")
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            "https://huggingface.co/api/models",
            params={"author": clean_user, "limit": limit},
        )
        if resp.status_code >= 400:
            raise AppError(
                f"Hugging Face API returned status {resp.status_code}.",
                status_code=status.HTTP_502_BAD_GATEWAY,
            )
        out: list[dict[str, Any]] = []
        for m in resp.json():
            model_id = str(m.get("id") or "")
            if not model_id:
                continue
            out.append(
                {
                    "repo_full_name": model_id[:255],
                    "repo_url": f"https://huggingface.co/{model_id}",
                    "description": str(m.get("pipeline_tag") or "") or None,
                    "primary_language": "Python",
                    "languages": ["Python"],
                    "topics": [str(t) for t in (m.get("tags") or [])[:10]],
                    "has_readme": True,
                    "has_tests": False,
                    "dependency_files": [],
                    "technical_summary": (
                        f"Public Hugging Face model ({m.get('pipeline_tag') or 'general ML'})."
                    ),
                }
            )
        return out
