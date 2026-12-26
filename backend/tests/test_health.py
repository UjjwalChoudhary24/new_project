"""Slice 1.1 backend foundation tests."""

import asyncio
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, SecretStr

from app.ai.llm_client import (
    AnthropicLLMProvider,
    GeminiLLMProvider,
    OpenAILLMProvider,
    get_llm_provider,
    get_llm_provider_summary,
)
from app.core.config import Settings
from app.core.exceptions import ServiceNotConfiguredError


class _DummyOutput(BaseModel):
    message: str


def test_root_endpoint(client: TestClient) -> None:
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert body["app"] == "HireProof AI"
    assert body["health"] == "/api/v1/health"


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["app_name"] == "HireProof AI"
    assert "version" in body


def test_readiness_when_db_is_connected(client: TestClient) -> None:
    with patch(
        "app.api.v1.health.check_database_connection",
        new=AsyncMock(return_value=(True, "connected (postgresql+asyncpg)")),
    ):
        response = client.get("/api/v1/health/ready")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ready"
    assert body["database"]["status"] == "ok"
    assert "postgresql+asyncpg" in body["database"]["detail"]
    assert body["pdf_engine"]["detail"].startswith("playwright")
    # Ensure secret values are never exposed
    assert "api_key" not in response.text.lower()
    assert "password" not in response.text.lower()


def test_readiness_when_db_is_unreachable(client: TestClient) -> None:
    with patch(
        "app.api.v1.health.check_database_connection",
        new=AsyncMock(return_value=(False, "unreachable (ConnectionRefusedError)")),
    ):
        response = client.get("/api/v1/health/ready")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"]["status"] == "unavailable"


def test_cors_allows_configured_frontend_origin(client: TestClient) -> None:
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_llm_provider_factory_is_provider_agnostic() -> None:
    gemini = get_llm_provider(Settings(llm_provider="gemini", llm_model="gemini-2.5-flash"))
    openai = get_llm_provider(Settings(llm_provider="openai", llm_model="gpt-4o-mini"))
    anthropic = get_llm_provider(Settings(llm_provider="anthropic", llm_model="claude-sonnet-4"))

    assert isinstance(gemini, GeminiLLMProvider)
    assert isinstance(openai, OpenAILLMProvider)
    assert isinstance(anthropic, AnthropicLLMProvider)


def test_llm_provider_summary_never_exposes_key() -> None:
    fake_secret = "FAKE_SECRET_DO_NOT_LEAK_12345"
    settings = Settings(llm_provider="gemini", gemini_api_key=SecretStr(fake_secret))
    summary = get_llm_provider_summary(settings)

    assert summary == {
        "provider": "gemini",
        "model": settings.llm_model,
        "configured": True,
    }
    assert fake_secret not in str(summary)


def test_unconfigured_gemini_raises_honest_503_error() -> None:
    provider = GeminiLLMProvider(model="gemini-2.5-flash", api_key=None)
    with pytest.raises(ServiceNotConfiguredError) as exc_info:
        asyncio.run(
            provider.generate_structured(
                system_prompt="sys",
                user_prompt="user",
                response_schema=_DummyOutput,
            )
        )
    assert exc_info.value.status_code == 503
    assert "not configured" in exc_info.value.message.lower()
