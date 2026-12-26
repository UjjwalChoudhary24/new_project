"""Strict Pydantic v2 schemas for structured AI outputs (Slice 1.5+)."""

from pydantic import BaseModel, Field


class RequirementItem(BaseModel):
    name: str
    reason: str = ""


class ParsedJobRequirements(BaseModel):
    """Structured extraction from a job role, company, or pasted job description."""

    role_summary: str
    mandatory_skills: list[RequirementItem] = Field(default_factory=list)
    preferred_skills: list[RequirementItem] = Field(default_factory=list)
    tools_and_technologies: list[str] = Field(default_factory=list)
    education_qualifications: list[str] = Field(default_factory=list)
    experience_requirements: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    important_keywords: list[str] = Field(default_factory=list)
    relevant_project_types: list[str] = Field(default_factory=list)
    relevant_certifications: list[str] = Field(default_factory=list)


class RecommendedProject(BaseModel):
    title: str
    description: str
    skills_covered: list[str] = Field(default_factory=list)
    priority: str = "medium"


class RecommendedCertification(BaseModel):
    name: str
    issuer: str = ""
    reason: str = ""
    is_optional: bool = True


class ActionSuggestion(BaseModel):
    title: str
    detail: str
    priority: str = "medium"
    is_mandatory: bool = False


class JobGapAnalysisLLM(BaseModel):
    """AI-generated tailored gap guidance grounded in real profile & job requirements."""

    readiness_summary: str
    skills_to_improve: list[str] = Field(default_factory=list)
    experience_gaps: list[str] = Field(default_factory=list)
    recommended_projects: list[RecommendedProject] = Field(default_factory=list)
    recommended_certifications: list[RecommendedCertification] = Field(default_factory=list)
    action_items: list[ActionSuggestion] = Field(default_factory=list)
