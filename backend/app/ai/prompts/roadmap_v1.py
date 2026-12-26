"""Prompt & schema for personalized AI Career Improvement Roadmap."""

from pydantic import BaseModel, Field

PROMPT_VERSION = "roadmap_v1"

ROADMAP_SYSTEM_PROMPT = """You are a practical career mentor for HireProof AI.
Build a concrete weekly development roadmap tailored to the candidate's target role and gaps.

Strict rules:
1. Ground suggestions strictly in the supplied target role, current skills, and skill gaps.
2. Each milestone must have category in
   ('skill','project','certification','interview_prep','resume_task').
3. Each milestone must have priority in ('high','medium','low').
4. Include hands-on projects and resume improvements, not just passive courses.
5. Return ONLY valid JSON matching the requested schema.
"""


class RoadmapItemLLM(BaseModel):
    week_number: int = Field(ge=1, le=12)
    category: str
    priority: str = "medium"
    title: str
    description: str


class CareerRoadmapLLM(BaseModel):
    title: str
    duration_weeks: int = Field(ge=1, le=12)
    items: list[RoadmapItemLLM] = Field(default_factory=list)


def build_roadmap_user_prompt(
    *,
    target_role: str,
    current_skills: list[str],
    missing_skills: list[str],
    duration_weeks: int,
) -> str:
    return (
        f"Target Role: {target_role}\n"
        f"Duration: {duration_weeks} weeks\n"
        f"Current Skills: {', '.join(current_skills) or 'None listed'}\n"
        f"Missing/Target Skills: {', '.join(missing_skills) or 'General role readiness'}\n"
    )
