"""Secure local CLI script to bootstrap the platform owner's first ADMIN account.

Run locally ONLY (no HTTP endpoint exists to create or promote admin accounts).
Passwords are read via getpass (never echoed, never passed as CLI arguments, never logged).
"""

import asyncio
import getpass
import sys
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select

# Ensure backend package is importable when executed directly.
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import dispose_async_engine, get_async_session_factory  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models.admin import AdminAuditLog  # noqa: E402
from app.models.user import User  # noqa: E402


async def bootstrap_admin() -> int:
    print("=== HireProof AI — Secure Local Admin Bootstrap ===")
    email = input("Admin email address: ").strip().lower()
    if "@" not in email or "." not in email:
        print("Error: Please enter a valid email address.")
        return 1

    session_factory = get_async_session_factory()
    try:
        async with session_factory() as db:
            existing = (
                await db.execute(select(User).where(User.email == email))
            ).scalar_one_or_none()
            if existing is not None:
                if existing.account_role == "admin":
                    if existing.email_verified_at is None:
                        existing.email_verified_at = datetime.now(UTC)
                        db.add(
                            AdminAuditLog(
                                actor_user_id=existing.id,
                                action="bootstrap_admin_verified",
                                target_type="user",
                                target_id=str(existing.id),
                                summary=f"Marked existing admin account {email} verified via CLI",
                            )
                        )
                        await db.commit()
                        print(f"SUCCESS: Existing admin '{email}' marked email-verified.")
                        return 0
                    print(f"Account '{email}' already has verified admin role (no changes made).")
                    return 0
                confirm = input(
                    f"Account '{email}' exists with role '{existing.account_role}'. "
                    "Type 'PROMOTE' to grant admin access: "
                ).strip()
                if confirm != "PROMOTE":
                    print("Cancelled — no changes made.")
                    return 1
                existing.account_role = "admin"
                existing.is_active = True
                existing.suspended_at = None
                existing.suspended_reason = None
                if existing.email_verified_at is None:
                    existing.email_verified_at = datetime.now(UTC)
                db.add(
                    AdminAuditLog(
                        actor_user_id=existing.id,
                        action="bootstrap_admin_promoted",
                        target_type="user",
                        target_id=str(existing.id),
                        summary=f"Promoted existing account {email} to admin via local CLI",
                    )
                )
                await db.commit()
                print(f"SUCCESS: '{email}' promoted to admin.")
                return 0

            full_name = input("Admin full name: ").strip()
            if len(full_name) < 2:
                print("Error: Full name must be at least 2 characters.")
                return 1

            pw1 = getpass.getpass("New admin password (min 12 characters, hidden): ")
            if len(pw1) < 12:
                print("Error: Admin password must be at least 12 characters.")
                return 1
            pw2 = getpass.getpass("Confirm admin password (hidden): ")
            if pw1 != pw2:
                print("Error: Passwords do not match.")
                return 1

            admin_user = User(
                email=email,
                full_name=full_name,
                password_hash=hash_password(pw1),
                account_role="admin",
                is_active=True,
                email_verified_at=datetime.now(UTC),
            )
            db.add(admin_user)
            await db.flush()
            db.add(
                AdminAuditLog(
                    actor_user_id=admin_user.id,
                    action="bootstrap_admin_created",
                    target_type="user",
                    target_id=str(admin_user.id),
                    summary=f"Created admin account {email} via local CLI bootstrap",
                )
            )
            await db.commit()
            print(f"SUCCESS: Admin account '{email}' created cleanly.")
            return 0
    finally:
        await dispose_async_engine()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(bootstrap_admin()))
