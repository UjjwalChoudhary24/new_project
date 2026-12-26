"""Shared FastAPI dependencies for authentication and RBAC."""

import uuid

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import decode_access_token
from app.models.user import User

_bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Validate Bearer JWT access token and return the active User record."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise AppError(
            "Authentication required. Please sign in.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="not_authenticated",
        )

    payload = decode_access_token(credentials.credentials)
    if not payload:
        raise AppError(
            "Your session has expired or is invalid. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_token",
        )

    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except ValueError as exc:
        raise AppError(
            "Invalid authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_token",
        ) from exc

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise AppError(
            "Account not found or inactive.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_token",
        )
    if user.email_verified_at is None:
        raise AppError(
            "Email verification required before accessing your dashboard.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="email_not_verified",
        )
    return user


def require_candidate(current_user: User = Depends(get_current_user)) -> User:
    """Strictly enforce candidate role loaded freshly from the database."""
    if current_user.account_role != "candidate":
        raise AppError(
            "Candidate account role required to access this endpoint.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="candidate_role_required",
        )
    return current_user


def require_recruiter(current_user: User = Depends(get_current_user)) -> User:
    """Strictly enforce recruiter role loaded freshly from the database."""
    if current_user.account_role != "recruiter":
        raise AppError(
            "Recruiter account role required to access this endpoint.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="recruiter_role_required",
        )
    return current_user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Strictly enforce admin role loaded freshly from the database."""
    if current_user.account_role != "admin":
        raise AppError(
            "Administrator access required.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="admin_role_required",
        )
    return current_user
