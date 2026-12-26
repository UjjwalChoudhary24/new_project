"""Secure local CLI script to reset an existing ADMIN account password.

Run locally ONLY (no HTTP endpoint exists to reset admin passwords).
Does not create, delete, or duplicate accounts.
Passwords are read via getpass (never echoed, never passed as CLI arguments, never logged).
"""

import asyncio
import getpass
import sys
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select, update

# Ensure backend package is importable when executed directly.
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import dispose_async_engine, get_async_session_factory  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models.admin import AdminAuditLog  # noqa: E402
from app.models.user import RefreshToken, User  # noqa: E402


async def reset_admin_password() -> int:
    print("=== HireProof AI — Secure Local Admin Password Reset ===")
    email = input("Existing admin email address: ").strip().lower()
    if "@" not in email or "." not in email:
        print("Error: Please enter a valid email address.")
        return 1

    session_factory = get_async_session_factory()
    try:
        async with session_factory() as db:
            user = (
                await db.execute(select(User).where(User.email == email))
            ).scalar_one_or_none()
            if user is None:
                print(f"Error: No account found for '{email}'. No changes made.")
                return 1
            if user.account_role != "admin":
                print(
                    f"Error: Account '{email}' has role '{user.account_role}', not 'admin'. "
                    "Refusing reset."
                )
                return 1

            print(
                f"Found admin account '{user.email}' (id={user.id}, is_active={user.is_active})."
            )
            expected = f"RESET {user.email}"
            confirm = input(
                f"Type '{expected}' to confirm resetting this admin password: "
            ).strip()
            if confirm != expected:
                print("Cancelled — password was NOT changed.")
                return 1

            pw1 = getpass.getpass("New admin password (min 12 characters, hidden): ")
            if len(pw1) < 12:
                print("Error: Admin password must be at least 12 characters.")
                return 1
            pw2 = getpass.getpass("Confirm new admin password (hidden): ")
            if pw1 != pw2:
                print("Error: Passwords do not match. Password was NOT changed.")
                return 1

            now = datetime.now(UTC)
            user.password_hash = hash_password(pw1)
            user.is_active = True
            user.suspended_at = None
            user.suspended_reason = None

            # Revoke existing refresh tokens after a password reset.
            await db.execute(
                update(RefreshToken)
                .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=now)
            )
            db.add(
                AdminAuditLog(
                    actor_user_id=user.id,
                    action="admin_password_reset_cli",
                    target_type="user",
                    target_id=str(user.id),
                    summary=f"Reset password for admin account {user.email} via local CLI",
                )
            )
            await db.commit()
            print(f"SUCCESS: Password reset for '{user.email}'. Existing sessions revoked.")
            print("You can now sign in at http://127.0.0.1:5173/login")
            return 0
    finally:
        await dispose_async_engine()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(reset_admin_password()))
