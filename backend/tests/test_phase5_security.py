"""Phase 5 production readiness & security hardening tests."""

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.rate_limit import SlidingWindowRateLimiter


def test_security_headers_attached_to_responses(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert response.headers.get("x-frame-options") == "DENY"
    assert response.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "camera=()" in (response.headers.get("permissions-policy") or "")


def test_hsts_enabled_only_in_production(
    monkeypatch: pytest.MonkeyPatch,
    client: TestClient,
) -> None:
    prod_settings = Settings(
        environment="production",
        secret_key=SecretStr("a_very_strong_random_production_secret_key_123456"),
    )
    monkeypatch.setattr("app.core.security_headers.get_settings", lambda: prod_settings)
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert "max-age=" in (response.headers.get("strict-transport-security") or "")


def test_production_rejects_weak_secret_key() -> None:
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            secret_key=SecretStr("dev-only-change-before-production"),
        )
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            secret_key=SecretStr("short"),
        )


def test_database_url_normalizes_cloud_postgres_schemes() -> None:
    s1 = Settings(database_url="postgres://user:pass@host:5432/db")
    s2 = Settings(database_url="postgresql://user:pass@host:5432/db")
    assert s1.database_url.startswith("postgresql+asyncpg://")
    assert s2.database_url.startswith("postgresql+asyncpg://")


def test_rate_limiter_blocks_excessive_requests() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("ip:1")
    limiter.check("ip:1")
    with pytest.raises(AppError) as exc_info:
        limiter.check("ip:1")
    assert exc_info.value.status_code == 429
    # Independent client key still allowed
    limiter.check("ip:2")
