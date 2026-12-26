"""Slice 1.2 database layer, ORM schema, constraints, and Alembic migration tests.

Tests run against `TEST_DATABASE_URL` when configured (e.g., PostgreSQL 16),
otherwise against an isolated temporary async SQLite database with foreign keys enabled.
"""

import asyncio
import os
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from alembic.config import Config
from sqlalchemy import event, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from alembic import command
from app.core.config import Settings
from app.core.database import Base
from app.models import (
    CandidateProfile,
    ProfileCertification,
    ProfileEducation,
    ProfileExperience,
    ProfileProject,
    ProfileSkill,
    User,
)

EXPECTED_TABLES = {
    "users",
    "refresh_tokens",
    "candidate_profiles",
    "profile_skills",
    "profile_educations",
    "profile_experiences",
    "profile_projects",
    "profile_certifications",
    "uploaded_documents",
    "target_jobs",
    "job_guidance_reports",
    "resumes",
    "resume_versions",
    "resume_analyses",
    "job_sources",
    "job_listings",
    "saved_jobs",
    "job_matches",
    "rejection_analyses",
    "connected_accounts",
    "repository_analyses",
    "profile_evidence",
    "candidate_intelligence_reports",
    "job_applications",
    "application_events",
    "career_roadmaps",
    "roadmap_items",
    "company_profiles",
    "recruiter_profiles",
    "recruiter_job_postings",
    "candidate_consent_records",
    "recruiter_access_grants",
    "admin_audit_logs",
    "job_requirements",
    "match_results",
    "recruiter_candidate_feedback",
    "feedback_skill_gaps",
    "feedback_evidence_submissions",
    "recommendation_feedback",
    "connect_preferences",
    "user_blocks",
    "follows",
    "connection_requests",
    "connections",
    "posts",
    "post_reactions",
    "post_comments",
    "conversations",
    "conversation_members",
    "messages",
    "notifications",
    "moderation_reports",
    "verified_contacts",
    "otp_challenges",
    "notification_preferences",
    "marketing_consents",
    "email_unsubscribe_records",
    "email_delivery_logs",
    "email_templates",
    "email_campaigns",
}


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def _build_alembic_config(db_url: str) -> Config:
    backend_dir = Path(__file__).resolve().parent.parent
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    cfg.set_main_option("sqlalchemy.url", db_url)
    return cfg


def test_settings_database_driver_label_hides_credentials() -> None:
    settings = Settings(
        database_url="postgresql+asyncpg://secretuser:supersecretpass@localhost:5432/hireproof_ai"
    )
    assert settings.database_driver_label == "postgresql+asyncpg"
    assert "supersecretpass" not in settings.database_driver_label
    assert "secretuser" not in settings.database_driver_label


def test_metadata_registers_all_initial_tables() -> None:
    registered = set(Base.metadata.tables.keys())
    assert EXPECTED_TABLES.issubset(registered)


def test_alembic_upgrade_downgrade_cycle(tmp_path: Path) -> None:
    """Verify migration 0001 cleanly upgrades, matches ORM schema, and downgrades."""
    test_db_url = os.getenv("TEST_DATABASE_URL") or f"sqlite+aiosqlite:///{tmp_path / 'mig.db'}"
    cfg = _build_alembic_config(test_db_url)

    command.upgrade(cfg, "head")
    command.check(cfg)

    def _get_tables(sync_conn: Any) -> set[str]:
        return set(inspect(sync_conn).get_table_names())

    async def _list_tables() -> set[str]:
        engine = create_async_engine(test_db_url)
        try:
            async with engine.connect() as conn:
                return await conn.run_sync(_get_tables)
        finally:
            await engine.dispose()

    tables_after_up = asyncio.run(_list_tables())
    assert EXPECTED_TABLES.issubset(tables_after_up)

    command.downgrade(cfg, "base")
    tables_after_down = asyncio.run(_list_tables())
    assert EXPECTED_TABLES.isdisjoint(tables_after_down)


@pytest.fixture
async def async_session(tmp_path: Path):
    test_db_url = os.getenv("TEST_DATABASE_URL") or f"sqlite+aiosqlite:///{tmp_path / 'test.db'}"
    engine = create_async_engine(test_db_url)
    if test_db_url.startswith("sqlite"):
        _enable_sqlite_fks(engine)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        yield session

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def test_async_select_one_connectivity(async_session: AsyncSession) -> None:
    result = await async_session.execute(text("SELECT 1"))
    assert result.scalar_one() == 1


async def test_user_profile_relationships_and_defaults(async_session: AsyncSession) -> None:
    user = User(
        email="fresher@example.com",
        password_hash="argon2id$placeholder_hash",
        full_name="Aarav Sharma",
    )
    profile = CandidateProfile(
        user=user,
        headline="Final-Year CS Student",
        experience_level="fresher",
        target_roles=["Backend Engineer", "Python Developer"],
        completion_score=40,
    )
    skill = ProfileSkill(
        profile=profile,
        name="Python",
        normalized_name="python",
        category="language",
        proficiency="intermediate",
        years_experience=Decimal("1.5"),
    )
    edu = ProfileEducation(
        profile=profile,
        institution="ABC Institute of Technology",
        degree="B.Tech",
        field_of_study="Computer Science",
        start_date=date(2022, 8, 1),
        end_date=date(2026, 5, 31),
        coursework=["DSA", "DBMS"],
    )
    exp = ProfileExperience(
        profile=profile,
        experience_type="internship",
        company="Acme Labs",
        role_title="Backend Intern",
        start_date=date(2025, 5, 1),
        end_date=date(2025, 7, 31),
        bullets=[{"id": "b1", "text": "Built REST endpoints in FastAPI", "skills": ["python"]}],
        technologies=["Python", "FastAPI", "PostgreSQL"],
    )
    proj = ProfileProject(
        profile=profile,
        title="HireProof Prototype",
        description="Resume intelligence web app",
        tech_stack=["React", "FastAPI"],
        bullets=[{"id": "p1", "text": "Implemented PDF parsing pipeline", "skills": ["python"]}],
    )
    cert = ProfileCertification(
        profile=profile,
        name="AWS Cloud Practitioner",
        issuer="Amazon Web Services",
        issued_date=date(2025, 3, 10),
    )

    async_session.add_all([user, profile, skill, edu, exp, proj, cert])
    await async_session.commit()

    assert user.id is not None
    assert user.created_at is not None
    assert skill.proof_status == "claimed"
    assert cert.verification_status == "self_reported"

    # Deleting user must cascade to profile and all child entities
    await async_session.delete(user)
    await async_session.commit()

    assert (await async_session.execute(select(CandidateProfile))).scalars().all() == []
    assert (await async_session.execute(select(ProfileSkill))).scalars().all() == []
    assert (await async_session.execute(select(ProfileEducation))).scalars().all() == []
    assert (await async_session.execute(select(ProfileExperience))).scalars().all() == []
    assert (await async_session.execute(select(ProfileProject))).scalars().all() == []
    assert (await async_session.execute(select(ProfileCertification))).scalars().all() == []


async def test_unique_skill_and_check_constraints(async_session: AsyncSession) -> None:
    user = User(email="dup@example.com", password_hash="hash", full_name="Test User")
    profile = CandidateProfile(user=user, completion_score=10)
    async_session.add_all([user, profile])
    await async_session.commit()
    profile_id = profile.id

    # Duplicate normalized skill for same profile must fail
    async_session.add(
        ProfileSkill(
            profile_id=profile_id,
            name="Python",
            normalized_name="python",
            category="language",
        )
    )
    await async_session.commit()

    async_session.add(
        ProfileSkill(
            profile_id=profile_id,
            name="python",
            normalized_name="python",
            category="language",
        )
    )
    with pytest.raises(IntegrityError):
        await async_session.commit()
    await async_session.rollback()

    # Completion score outside 0..100 must fail CHECK constraint
    persisted_profile = await async_session.get(CandidateProfile, profile_id)
    assert persisted_profile is not None
    persisted_profile.completion_score = 150
    with pytest.raises(IntegrityError):
        await async_session.commit()
    await async_session.rollback()

    # Invalid experience_type must fail CHECK constraint
    async_session.add(
        ProfileExperience(
            profile_id=profile_id,
            experience_type="invalid_type",
            company="Test Co",
            role_title="Role",
        )
    )
    with pytest.raises(IntegrityError):
        await async_session.commit()
    await async_session.rollback()
