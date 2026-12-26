"""Candidate Profile and sub-entity request/response schemas."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

ExperienceLevel = Literal["student", "fresher", "entry", "mid", "senior", "career_switcher"]
SkillCategory = Literal[
    "language",
    "framework",
    "tool",
    "database",
    "cloud",
    "ml_ai",
    "soft_skill",
    "domain",
    "other",
]
SkillProficiency = Literal["beginner", "intermediate", "advanced"]
ExperienceType = Literal["internship", "full_time", "part_time", "freelance", "volunteer"]


class BulletItem(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    text: str = Field(min_length=1, max_length=1000)
    skills: list[str] = Field(default_factory=list)


# --- Skills ---
class SkillCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: SkillCategory = "other"
    proficiency: SkillProficiency | None = None
    years_experience: Decimal | None = Field(default=None, ge=0, le=60)


class SkillUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    category: SkillCategory | None = None
    proficiency: SkillProficiency | None = None
    years_experience: Decimal | None = Field(default=None, ge=0, le=60)


class SkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    normalized_name: str
    category: str
    proficiency: str | None
    years_experience: Decimal | None
    proof_status: str
    created_at: datetime
    updated_at: datetime


# --- Education ---
class EducationCreate(BaseModel):
    institution: str = Field(min_length=1, max_length=200)
    degree: str = Field(min_length=1, max_length=150)
    field_of_study: str | None = Field(default=None, max_length=150)
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool = False
    grade_text: str | None = Field(default=None, max_length=50)
    coursework: list[str] = Field(default_factory=list)
    sort_order: int = 0

    @model_validator(mode="after")
    def check_dates(self) -> "EducationCreate":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class EducationUpdate(BaseModel):
    institution: str | None = Field(default=None, min_length=1, max_length=200)
    degree: str | None = Field(default=None, min_length=1, max_length=150)
    field_of_study: str | None = Field(default=None, max_length=150)
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool | None = None
    grade_text: str | None = Field(default=None, max_length=50)
    coursework: list[str] | None = None
    sort_order: int | None = None


class EducationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    institution: str
    degree: str
    field_of_study: str | None
    start_date: date | None
    end_date: date | None
    is_current: bool
    grade_text: str | None
    coursework: list[str]
    sort_order: int
    created_at: datetime
    updated_at: datetime


# --- Experience ---
class ExperienceCreate(BaseModel):
    experience_type: ExperienceType = "full_time"
    company: str = Field(min_length=1, max_length=200)
    role_title: str = Field(min_length=1, max_length=150)
    location: str | None = Field(default=None, max_length=120)
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool = False
    bullets: list[BulletItem] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)
    sort_order: int = 0

    @model_validator(mode="after")
    def check_dates(self) -> "ExperienceCreate":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class ExperienceUpdate(BaseModel):
    experience_type: ExperienceType | None = None
    company: str | None = Field(default=None, min_length=1, max_length=200)
    role_title: str | None = Field(default=None, min_length=1, max_length=150)
    location: str | None = Field(default=None, max_length=120)
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool | None = None
    bullets: list[BulletItem] | None = None
    technologies: list[str] | None = None
    sort_order: int | None = None


class ExperienceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    experience_type: str
    company: str
    role_title: str
    location: str | None
    start_date: date | None
    end_date: date | None
    is_current: bool
    bullets: list[dict]
    technologies: list[str]
    sort_order: int
    created_at: datetime
    updated_at: datetime


# --- Projects ---
class ProjectCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    role: str | None = Field(default=None, max_length=100)
    description: str | None = None
    bullets: list[BulletItem] = Field(default_factory=list)
    tech_stack: list[str] = Field(default_factory=list)
    repo_url: str | None = None
    live_url: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    sort_order: int = 0

    @model_validator(mode="after")
    def check_dates(self) -> "ProjectCreate":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class ProjectUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    role: str | None = Field(default=None, max_length=100)
    description: str | None = None
    bullets: list[BulletItem] | None = None
    tech_stack: list[str] | None = None
    repo_url: str | None = None
    live_url: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    sort_order: int | None = None


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    role: str | None
    description: str | None
    bullets: list[dict]
    tech_stack: list[str]
    repo_url: str | None
    live_url: str | None
    start_date: date | None
    end_date: date | None
    sort_order: int
    created_at: datetime
    updated_at: datetime


# --- Certifications ---
class CertificationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    issuer: str | None = Field(default=None, max_length=200)
    issued_date: date | None = None
    expiry_date: date | None = None
    credential_id: str | None = Field(default=None, max_length=150)
    credential_url: str | None = None

    @model_validator(mode="after")
    def check_dates(self) -> "CertificationCreate":
        if self.issued_date and self.expiry_date and self.expiry_date < self.issued_date:
            raise ValueError("expiry_date cannot be earlier than issued_date.")
        return self


class CertificationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    issuer: str | None = Field(default=None, max_length=200)
    issued_date: date | None = None
    expiry_date: date | None = None
    credential_id: str | None = Field(default=None, max_length=150)
    credential_url: str | None = None


class CertificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    issuer: str | None
    issued_date: date | None
    expiry_date: date | None
    credential_id: str | None
    credential_url: str | None
    verification_status: str
    created_at: datetime
    updated_at: datetime


# --- Aggregate Candidate Profile ---
class ProfileUpdate(BaseModel):
    headline: str | None = Field(default=None, max_length=200)
    summary: str | None = None
    experience_level: ExperienceLevel | None = None
    target_roles: list[str] | None = None
    location: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    linkedin_url: str | None = None
    github_url: str | None = None
    portfolio_url: str | None = None


class ProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    headline: str | None
    summary: str | None
    experience_level: str | None
    target_roles: list[str]
    location: str | None
    phone: str | None
    linkedin_url: str | None
    github_url: str | None
    portfolio_url: str | None
    completion_score: int
    skills: list[SkillResponse]
    educations: list[EducationResponse]
    experiences: list[ExperienceResponse]
    projects: list[ProjectResponse]
    certifications: list[CertificationResponse]
    created_at: datetime
    updated_at: datetime
