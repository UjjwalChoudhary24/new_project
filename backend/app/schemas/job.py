"""Pydantic request/response schemas for Module 1: AI Job Requirement Guidance."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class JobAnalyzeRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    company_name: str | None = Field(default=None, max_length=200)
    industry: str | None = Field(default=None, max_length=150)
    experience_level: str | None = Field(default=None, max_length=50)
    raw_description: str | None = Field(default=None, max_length=25000)


class JobGuidanceReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    target_job_id: UUID
    profile_snapshot_hash: str
    readiness_summary: str
    possessed_skills: list[str]
    missing_mandatory_skills: list[str]
    missing_preferred_skills: list[str]
    skills_to_improve: list[str]
    recommended_projects: list[dict[str, Any]]
    recommended_certifications: list[dict[str, Any]]
    experience_gaps: list[str]
    action_items: list[dict[str, Any]]
    model_version: str
    created_at: datetime


class TargetJobSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    company_name: str | None
    industry: str | None
    experience_level: str | None
    source_type: str
    is_saved: bool
    created_at: datetime
    updated_at: datetime


class TargetJobDetailResponse(TargetJobSummaryResponse):
    raw_description: str | None
    parsed_requirements: dict[str, Any]
    guidance_reports: list[JobGuidanceReportResponse]
