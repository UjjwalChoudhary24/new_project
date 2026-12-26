"""Provider-agnostic LLM client interface.

Default provider: Gemini (`LLM_PROVIDER=gemini`) using official REST API over async httpx.
Ready for future OpenAI (`openai`) and Anthropic (`anthropic`) adapters without
changing domain services. Never fabricates AI output when unconfigured.
"""

import asyncio
from abc import ABC, abstractmethod
from typing import Any, TypeVar

import httpx
from fastapi import status
from pydantic import BaseModel, ValidationError

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError, ServiceNotConfiguredError

T = TypeVar("T", bound=BaseModel)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].startswith("```"):
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned


class BaseLLMProvider(ABC):
    """Contract every LLM provider adapter must implement."""

    provider_name: str

    def __init__(self, *, model: str, api_key: str | None) -> None:
        self.model = model
        self._api_key = api_key

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key and self._api_key.strip())

    def _require_configured(self) -> None:
        if not self.is_configured:
            raise ServiceNotConfiguredError(
                f"AI provider '{self.provider_name}' is not configured. "
                "Add its API key to backend/.env before calling AI features."
            )

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[T],
        temperature: float = 0.1,
    ) -> T:
        """Return a Pydantic-validated structured output from the active LLM."""


class GeminiLLMProvider(BaseLLMProvider):
    """Google Gemini REST API adapter with Pydantic-validated JSON output & 1 retry."""

    provider_name = "gemini"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[T],
        temperature: float = 0.1,
    ) -> T:
        self._require_configured()
        schema_json = response_schema.model_json_schema()
        url = f"{GEMINI_API_BASE}/{self.model}:generateContent"
        # Pass API key strictly via header — never in URL query params.
        headers = {
            "x-goog-api-key": self._api_key or "",
            "Content-Type": "application/json",
        }

        last_error: str | None = None
        async with httpx.AsyncClient(timeout=45.0) as client:
            for attempt in range(2):
                prompt_text = user_prompt
                if attempt == 1 and last_error:
                    prompt_text = (
                        f"{user_prompt}\n\n"
                        f"Your previous output failed JSON schema validation ({last_error}). "
                        "Return ONLY valid JSON matching the required schema."
                    )

                body: dict[str, Any] = {
                    "system_instruction": {
                        "parts": [
                            {
                                "text": (
                                    f"{system_prompt}\n\nRequired JSON Schema:\n{schema_json}"
                                )
                            }
                        ]
                    },
                    "contents": [{"role": "user", "parts": [{"text": prompt_text}]}],
                    "generationConfig": {
                        "temperature": temperature,
                        "responseMimeType": "application/json",
                    },
                }

                resp: httpx.Response | None = None
                for net_attempt in range(3):
                    try:
                        resp = await client.post(url, headers=headers, json=body)
                    except httpx.HTTPError as exc:
                        if net_attempt == 2:
                            raise AppError(
                                "Failed to reach Gemini API. Please try again later.",
                                status_code=status.HTTP_502_BAD_GATEWAY,
                                code="ai_upstream_error",
                            ) from exc
                        await asyncio.sleep(1.5 * (net_attempt + 1))
                        continue
                    if resp.status_code in {429, 503, 504} and net_attempt < 2:
                        await asyncio.sleep(2.0 * (net_attempt + 1))
                        continue
                    break

                assert resp is not None
                if resp.status_code >= 400:
                    raise AppError(
                        f"Gemini API rejected the request (status {resp.status_code}). "
                        "Verify your GEMINI_API_KEY and model name.",
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        code="ai_upstream_error",
                    )

                payload = resp.json()
                raw_text = self._extract_text(payload)
                if not raw_text:
                    last_error = "Empty response content"
                    continue

                try:
                    return response_schema.model_validate_json(_strip_json_fences(raw_text))
                except ValidationError as exc:
                    last_error = f"{len(exc.errors())} schema validation errors"

        raise AppError(
            "AI returned an invalid structured response. Please retry.",
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="ai_invalid_output",
        )

    @staticmethod
    def _extract_text(payload: dict[str, Any]) -> str | None:
        candidates = payload.get("candidates") or []
        if not candidates:
            return None
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text_parts = [
            str(p.get("text", ""))
            for p in parts
            if isinstance(p, dict) and p.get("text")
        ]
        return "\n".join(text_parts).strip() or None


class OpenAILLMProvider(BaseLLMProvider):
    """Future OpenAI adapter placeholder."""

    provider_name = "openai"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[T],
        temperature: float = 0.1,
    ) -> T:
        self._require_configured()
        raise NotImplementedError("OpenAI adapter is not yet enabled.")


class AnthropicLLMProvider(BaseLLMProvider):
    """Future Anthropic adapter placeholder."""

    provider_name = "anthropic"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[T],
        temperature: float = 0.1,
    ) -> T:
        self._require_configured()
        raise NotImplementedError("Anthropic adapter is not yet enabled.")


_PROVIDER_REGISTRY: dict[str, type[BaseLLMProvider]] = {
    "gemini": GeminiLLMProvider,
    "openai": OpenAILLMProvider,
    "anthropic": AnthropicLLMProvider,
}


def get_llm_provider(settings: Settings | None = None) -> BaseLLMProvider:
    """Factory returning the configured LLM provider adapter."""
    active_settings = settings or get_settings()
    provider_cls = _PROVIDER_REGISTRY.get(active_settings.llm_provider)
    if provider_cls is None:
        raise ValueError(f"Unsupported LLM provider: {active_settings.llm_provider}")
    return provider_cls(
        model=active_settings.llm_model,
        api_key=active_settings.get_active_llm_key(),
    )


def get_llm_provider_summary(settings: Settings | None = None) -> dict[str, Any]:
    """Safe, secret-free summary for health checks and system status views."""
    active_settings = settings or get_settings()
    return {
        "provider": active_settings.llm_provider,
        "model": active_settings.llm_model,
        "configured": active_settings.is_llm_configured,
    }
