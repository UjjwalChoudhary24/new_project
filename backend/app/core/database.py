"""SQLAlchemy 2.0 async engine, session management, and readiness checks."""

from collections.abc import AsyncGenerator
from functools import lru_cache
from typing import Any

from sqlalchemy import event, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy 2.0 ORM models."""


def _enable_sqlite_foreign_keys(engine: AsyncEngine) -> None:
    """Ensure SQLite enforces ON DELETE CASCADE during automated tests."""

    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@lru_cache
def get_async_engine() -> AsyncEngine:
    """Create and cache the process-wide SQLAlchemy async engine."""
    settings = get_settings()
    url = settings.database_url
    engine_kwargs: dict[str, Any] = {
        "echo": settings.db_echo,
        "pool_pre_ping": True,
    }
    connect_args: dict[str, Any] = {}

    if url.startswith("postgresql+asyncpg"):
        connect_args["timeout"] = settings.db_connect_timeout_seconds
        engine_kwargs["pool_size"] = settings.db_pool_size
        engine_kwargs["max_overflow"] = settings.db_max_overflow
        # Serverless cloud hosts (Neon/Vercel) benefit from prepared statement cache off on pooler.
        if "-pooler" in url or "neon.tech" in url:
            connect_args["statement_cache_size"] = 0
            if "ssl=" not in url:
                connect_args["ssl"] = "require"
    elif url.startswith("postgresql+psycopg"):
        connect_args["connect_timeout"] = settings.db_connect_timeout_seconds
        engine_kwargs["pool_size"] = settings.db_pool_size
        engine_kwargs["max_overflow"] = settings.db_max_overflow
    elif url.startswith("sqlite"):
        connect_args["check_same_thread"] = False

    engine = create_async_engine(url, connect_args=connect_args, **engine_kwargs)
    if url.startswith("sqlite"):
        _enable_sqlite_foreign_keys(engine)
    return engine


def get_async_session_factory() -> async_sessionmaker[AsyncSession]:
    """Return an async session factory bound to the active engine."""
    return async_sessionmaker(
        bind=get_async_engine(),
        class_=AsyncSession,
        autoflush=False,
        expire_on_commit=False,
    )


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding a scoped AsyncSession per request."""
    session_factory = get_async_session_factory()
    async with session_factory() as session:
        yield session


async def dispose_async_engine() -> None:
    """Dispose pooled database connections gracefully on shutdown."""
    if get_async_engine.cache_info().currsize > 0:
        engine = get_async_engine()
        await engine.dispose()
        get_async_engine.cache_clear()


async def check_database_connection() -> tuple[bool, str]:
    """Run a lightweight async `SELECT 1` ping against the configured database.

    Returns safe status details only — never exposes hosts, usernames, or passwords.
    """
    settings = get_settings()
    try:
        async with get_async_engine().connect() as connection:
            await connection.execute(text("SELECT 1"))
        return True, f"connected ({settings.database_driver_label})"
    except (SQLAlchemyError, OSError, TimeoutError) as exc:
        return False, f"unreachable ({type(exc).__name__})"
