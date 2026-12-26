"""End-to-end backend RBAC isolation tests across Candidate, Recruiter, and Admin roles."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import httpx
import pytest
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.database import Base, dispose_async_engine, get_db
from app.core.security import decode_access_token, hash_password
from app.main import create_app
from app.models.user import User
from tests.helpers import register_verified_user, reset_auth_limiters, verified_now


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


@pytest.fixture
async def rbac_env(
    tmp_path: Path,
) -> AsyncGenerator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]], None]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'rbac.db'}"
    reset_auth_limiters()
    engine = create_async_engine(db_url)
    _enable_sqlite_fks(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    app = create_app()

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client, session_factory
    app.dependency_overrides.clear()
    await dispose_async_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _register(
    client: httpx.AsyncClient,
    session_factory: async_sessionmaker[AsyncSession],
    *,
    email: str,
    name: str,
    role: str,
) -> tuple[dict[str, str], str]:
    res = await register_verified_user(
        client, session_factory, full_name=name, email=email, account_role=role
    )
    assert res.status_code == 201, res.text
    tok = res.json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}, tok


async def test_strict_three_role_api_isolation(
    rbac_env: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = rbac_env

    # Seed admin directly (no public admin registration).
    async with session_factory() as db:
        db.add(
            User(
                email="admin@example.com",
                full_name="Platform Admin",
                password_hash=hash_password("AdminStrongPassword!99"),
                account_role="admin",
                is_active=True,
                email_verified_at=verified_now(),
            )
        )
        await db.commit()

    cand_headers, cand_tok = await _register(
        client, session_factory, email="cand@example.com", name="Candidate", role="candidate"
    )
    rec_headers, rec_tok = await _register(
        client, session_factory, email="rec@example.com", name="Recruiter", role="recruiter"
    )
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminStrongPassword!99"},
    )
    assert admin_login.status_code == 200
    admin_tok = admin_login.json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_tok}"}

    # Verify signed JWT role claims match backend database roles.
    assert decode_access_token(cand_tok)["role"] == "candidate"  # type: ignore[index]
    assert decode_access_token(rec_tok)["role"] == "recruiter"  # type: ignore[index]
    assert decode_access_token(admin_tok)["role"] == "admin"  # type: ignore[index]

    candidate_only_paths = [
        "/api/v1/dashboard/summary",
        "/api/v1/profile",
        "/api/v1/documents",
        "/api/v1/resumes",
        "/api/v1/applications",
        "/api/v1/roadmaps",
        "/api/v1/recruiter/my-grants",
    ]
    recruiter_only_paths = [
        "/api/v1/recruiter/profile",
        "/api/v1/recruiter/jobs",
        "/api/v1/recruiter/candidates",
    ]
    admin_only_paths = [
        "/api/v1/admin/overview",
        "/api/v1/admin/users",
        "/api/v1/admin/audit-logs",
        "/api/v1/admin/development-progress",
    ]

    # Unauthenticated -> 401 on all protected endpoints.
    for path in candidate_only_paths + recruiter_only_paths + admin_only_paths:
        assert (await client.get(path)).status_code == 401, path

    # Candidate allowed on candidate routes; 403 on recruiter & admin routes.
    for path in candidate_only_paths:
        assert (await client.get(path, headers=cand_headers)).status_code == 200, path
    for path in recruiter_only_paths + admin_only_paths:
        assert (await client.get(path, headers=cand_headers)).status_code == 403, path

    # Recruiter allowed on recruiter routes; 403 on candidate & admin routes.
    for path in recruiter_only_paths:
        assert (await client.get(path, headers=rec_headers)).status_code == 200, path
    for path in candidate_only_paths + admin_only_paths:
        assert (await client.get(path, headers=rec_headers)).status_code == 403, path

    # Admin allowed on admin routes; 403 on candidate & recruiter-only routes.
    for path in admin_only_paths:
        assert (await client.get(path, headers=admin_headers)).status_code == 200, path
    for path in candidate_only_paths + recruiter_only_paths:
        assert (await client.get(path, headers=admin_headers)).status_code == 403, path
