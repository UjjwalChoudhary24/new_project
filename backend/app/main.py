"""FastAPI application entry point for HireProof AI."""

import secrets
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.database import dispose_async_engine
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.security_headers import SecurityHeadersMiddleware
from app.services.campaign_worker import (
    start_campaign_worker_loop,
    stop_campaign_worker_loop,
)

_docs_basic_auth = HTTPBasic(auto_error=False)


def _require_docs_auth(
    credentials: HTTPBasicCredentials | None = Depends(_docs_basic_auth),
) -> None:
    """Protect /docs, /redoc, and /openapi.json with HTTP Basic Auth (fails closed)."""
    settings = get_settings()
    if not settings.docs_auth_enabled:
        return

    configured_password = (
        settings.docs_password.get_secret_value().strip() if settings.docs_password else ""
    )
    if not configured_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "API documentation is locked. Configure DOCS_PASSWORD in .env "
                "using scripts/set_docs_password.ps1."
            ),
        )

    username_ok = bool(credentials) and secrets.compare_digest(
        credentials.username.encode("utf-8"),
        settings.docs_username.encode("utf-8"),
    )
    password_ok = bool(credentials) and secrets.compare_digest(
        credentials.password.encode("utf-8"),
        configured_password.encode("utf-8"),
    )
    if not (username_ok and password_ok):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API docs credentials.",
            headers={"WWW-Authenticate": 'Basic realm="HireProof AI API Docs"'},
        )


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    settings = get_settings()
    configure_logging(debug=settings.debug)
    start_campaign_worker_loop()
    yield
    await stop_campaign_worker_loop()
    await dispose_async_engine()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Don't Just Build a Resume. Build a Job-Ready Profile.",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.add_middleware(SecurityHeadersMiddleware)
    register_exception_handlers(app)
    app.include_router(api_v1_router, prefix=settings.api_v1_prefix)

    @app.get("/openapi.json", include_in_schema=False, dependencies=[Depends(_require_docs_auth)])
    def protected_openapi() -> JSONResponse:
        return JSONResponse(app.openapi())

    @app.get("/docs", include_in_schema=False, dependencies=[Depends(_require_docs_auth)])
    def protected_swagger_ui() -> HTMLResponse:
        return get_swagger_ui_html(
            openapi_url="/openapi.json",
            title=f"{settings.app_name} - Swagger UI",
        )

    @app.get("/redoc", include_in_schema=False, dependencies=[Depends(_require_docs_auth)])
    def protected_redoc() -> HTMLResponse:
        return get_redoc_html(
            openapi_url="/openapi.json",
            title=f"{settings.app_name} - ReDoc",
        )

    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {
            "app": settings.app_name,
            "tagline": "Don't Just Build a Resume. Build a Job-Ready Profile.",
            "docs": "/docs",
            "health": f"{settings.api_v1_prefix}/health",
        }

    return app


app = create_app()
