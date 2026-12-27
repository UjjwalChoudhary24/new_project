"""Application settings loaded from environment variables (.env).

All sensitive values (API keys, secrets, DB passwords) live strictly in the
backend environment and are never returned to clients or logged.
"""

from functools import lru_cache
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application metadata
    app_name: str = "HireProof AI"
    app_version: str = "0.1.0"
    environment: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # CORS — comma-separated origins in .env
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # PostgreSQL 16 database URL (SQLAlchemy 2.0 Async via asyncpg)
    database_url: str = (
        "postgresql+asyncpg://hireproof:hireproof_dev_password@localhost:5432/hireproof_ai"
    )
    db_echo: bool = False
    db_pool_size: int = 5
    db_max_overflow: int = 10
    db_connect_timeout_seconds: int = 3

    # Security & Auth (activated in Slice 1.3)
    secret_key: SecretStr = SecretStr("dev-only-change-before-production")
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    auth_cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    # API Docs lock (HTTP Basic Auth for /docs, /redoc, /openapi.json — fails closed when unset)
    docs_auth_enabled: bool = True
    docs_username: str = "admin"
    docs_password: SecretStr | None = None

    # Private document storage
    storage_backend: Literal["local", "s3"] = "local"
    local_storage_path: str = "./storage"
    max_upload_size_mb: int = 5

    # Provider-agnostic LLM configuration
    llm_provider: Literal["gemini", "openai", "anthropic"] = "gemini"
    llm_model: str = "gemini-3.5-flash-lite"
    gemini_api_key: SecretStr | None = None
    openai_api_key: SecretStr | None = None
    anthropic_api_key: SecretStr | None = None

    # PDF engine
    pdf_engine: Literal["playwright"] = "playwright"

    # Official Job Discovery API keys (optional — Phase 2)
    adzuna_app_id: SecretStr | None = None
    adzuna_app_key: SecretStr | None = None
    adzuna_country: str = "in"

    # HireProof Notify: Email & SMS OTP provider configuration (optional until configured)
    email_provider: Literal["none", "resend", "sendgrid", "smtp", "brevo"] = "none"
    email_api_key: SecretStr | None = None
    resend_api_key: SecretStr | None = None
    email_from: str = "no-reply@hireproof.ai"
    email_from_name: str = "HireProof AI"
    email_reply_to: str | None = None
    # Brevo / generic SMTP configuration (credentials strictly in env vars)
    smtp_host: str = "smtp-relay.brevo.com"
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_use_tls: bool = True

    sms_provider: Literal["none", "msg91", "twilio"] = "none"
    sms_api_key: SecretStr | None = None
    sms_sender_id: str | None = None

    otp_expire_minutes: int = 5
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 60

    # HireProof Notify background delivery & scheduled campaign worker
    app_public_url: str = "http://localhost:5173"
    email_campaign_worker_enabled: bool = True
    email_campaign_interval_seconds: int = 60
    email_rate_limit_per_second: int = 5
    email_max_retries: int = 3

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("DATABASE_URL must not be empty.")
        # Normalize cloud-provider Postgres URLs (e.g. Neon/Render/Heroku) for asyncpg.
        if cleaned.startswith("postgres://"):
            cleaned = "postgresql+asyncpg://" + cleaned[len("postgres://") :]
        elif cleaned.startswith("postgresql://"):
            cleaned = "postgresql+asyncpg://" + cleaned[len("postgresql://") :]

        # asyncpg does not accept libpq params like `sslmode` or `channel_binding`.
        if cleaned.startswith("postgresql+asyncpg://"):
            parts = urlsplit(cleaned)
            if parts.query:
                params = parse_qsl(parts.query, keep_blank_values=True)
                ssl_mode: str | None = None
                filtered: list[tuple[str, str]] = []
                for k, v in params:
                    lk = k.lower()
                    if lk == "sslmode":
                        ssl_mode = v.lower()
                    elif lk == "channel_binding":
                        continue
                    else:
                        filtered.append((k, v))
                if ssl_mode in {"require", "verify-ca", "verify-full"} and not any(
                    k.lower() == "ssl" for k, _ in filtered
                ):
                    filtered.append(("ssl", "require"))
                cleaned = urlunsplit(
                    (parts.scheme, parts.netloc, parts.path, urlencode(filtered), parts.fragment)
                )
        return cleaned

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.environment == "production":
            key_val = self.secret_key.get_secret_value().strip()
            weak_values = {
                "dev-only-change-before-production",
                "CHANGE_ME_GENERATE_A_STRONG_RANDOM_SECRET_KEY",
            }
            if key_val in weak_values or len(key_val) < 32:
                raise ValueError(
                    "Production requires a strong random SECRET_KEY (at least 32 characters)."
                )
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def database_driver_label(self) -> str:
        """Safe driver label without host, user, database name, or password."""
        scheme = self.database_url.split("://", 1)[0]
        return scheme if "://" in self.database_url else "unknown"

    @property
    def is_llm_configured(self) -> bool:
        """Returns True only if the active LLM provider has a non-empty API key."""
        key_map: dict[str, SecretStr | None] = {
            "gemini": self.gemini_api_key,
            "openai": self.openai_api_key,
            "anthropic": self.anthropic_api_key,
        }
        secret = key_map.get(self.llm_provider)
        return bool(secret and secret.get_secret_value().strip())

    def get_active_email_key(self) -> str | None:
        """Internal helper for backend email adapters only — never log or serialize."""
        if self.email_provider == "resend" and self.resend_api_key:
            val = self.resend_api_key.get_secret_value().strip()
            if val:
                return val
        if self.email_api_key:
            val = self.email_api_key.get_secret_value().strip()
            if val:
                return val
        return None

    def get_smtp_password(self) -> str | None:
        """Internal helper for backend SMTP adapters only — never log or serialize."""
        if not self.smtp_password:
            return None
        val = self.smtp_password.get_secret_value().strip()
        return val or None

    @property
    def is_smtp_configured(self) -> bool:
        return bool(
            self.smtp_host.strip()
            and self.smtp_port > 0
            and (self.smtp_username or "").strip()
            and self.get_smtp_password()
        )

    @property
    def is_email_configured(self) -> bool:
        if self.email_provider in {"brevo", "smtp"}:
            return self.is_smtp_configured
        return bool(self.email_provider != "none" and self.get_active_email_key())

    @property
    def is_sms_configured(self) -> bool:
        return bool(
            self.sms_provider != "none"
            and self.sms_api_key
            and self.sms_api_key.get_secret_value().strip()
        )

    def get_active_llm_key(self) -> str | None:
        """Internal helper for backend AI adapters only — never log or serialize."""
        key_map: dict[str, SecretStr | None] = {
            "gemini": self.gemini_api_key,
            "openai": self.openai_api_key,
            "anthropic": self.anthropic_api_key,
        }
        secret = key_map.get(self.llm_provider)
        if not secret:
            return None
        value = secret.get_secret_value().strip()
        return value or None


@lru_cache
def get_settings() -> Settings:
    """Cached settings instance shared across the app lifecycle."""
    return Settings()
