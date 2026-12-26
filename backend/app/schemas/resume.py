"""Pydantic schemas for Smart Resume Builder (Mode A) & Resume Analyzer."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

TemplateKey = Literal["classic_ats", "modern_clean"]
CreationMode = Literal["scratch", "uploaded_customize"]


class ResumeCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    target_role: str | None = Field(default=None, max_length=200)
    template_key: TemplateKey = "classic_ats"
    creation_mode: CreationMode = "scratch"
    populate_from_profile: bool = True
    content_json: dict[str, Any] | None = None


class ResumeVersionUpdateRequest(BaseModel):
    label: str | None = Field(default=None, max_length=150)
    content_json: dict[str, Any]


class ResumeVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    resume_id: UUID
    version_number: int
    label: str
    target_job_id: UUID | None
    content_json: dict[str, Any]
    customization_diff: list[dict[str, Any]] | None
    created_at: datetime
    updated_at: datetime


class ResumeSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    creation_mode: str
    target_role: str | None
    template_key: str
    is_primary: bool
    created_at: datetime
    updated_at: datetime


class ResumeDetailResponse(ResumeSummaryResponse):
    versions: list[ResumeVersionResponse]


class ResumeAnalyzeRequest(BaseModel):
    document_id: UUID | None = None
    resume_version_id: UUID | None = None
    job_title: str = Field(min_length=2, max_length=200)
    job_description: str = Field(min_length=20, max_length=25000)


class ResumeAnalysisResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document_id: UUID | None
    resume_version_id: UUID | None
    target_job_id: UUID | None
    job_title: str
    compatibility_score: int
    score_disclaimer: str
    sub_scores: dict[str, Any]
    matching_skills: list[str]
    missing_mandatory_skills: list[str]
    missing_preferred_skills: list[str]
    weak_sections: list[str]
    missing_information: list[str]
    recommendations: list[dict[str, Any]]
    readability_warnings: list[str]
    model_version: str
    created_at: datetime
