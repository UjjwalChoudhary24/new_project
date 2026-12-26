"""HireProof MatchAI: deterministic requirement extraction, scoring & two-way feedback logic.

Key invariants:
- Scores are 100% deterministic (formula: `matchai_v1_deterministic`), never invented by an LLM.
- Scores are compatibility estimates only — NEVER ATS scores or auto-reject decisions.
- Protected/sensitive personal characteristics are never used in matching or permitted in feedback.
- Evidence submissions always start as `pending_review` and NEVER auto-verify skills.
"""

from __future__ import annotations

import re
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.nlp_utils import canonicalize_skill
from app.models.matchai import JobRequirement
from app.models.phase2 import JobListing
from app.models.phase3 import (
    CareerRoadmap,
    ProfileEvidence,
    RoadmapItem,
)
from app.models.phase4 import RecruiterJobPosting
from app.models.user import CandidateProfile

FORMULA_VERSION = "matchai_v1_deterministic"

MATCH_DISCLAIMER = (
    "HireProof MatchAI compatibility estimate only — NOT an employer ATS score or probability "
    "of getting hired. Never used to automatically accept or reject candidates."
)

DIMENSION_WEIGHTS: dict[str, int] = {
    "mandatory_skills": 35,
    "preferred_skills": 15,
    "experience": 15,
    "projects": 15,
    "evidence_strength": 10,
    "education_certifications": 5,
    "location_work_mode": 5,
}

# Known technical skills for lightweight deterministic extraction when recruiter leaves text raw.
KNOWN_TECH_KEYWORDS = [
    "Python", "FastAPI", "Django", "Flask", "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis",
    "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "HTML", "CSS", "Tailwind CSS",
    "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Git", "Linux", "CI/CD", "REST APIs",
    "GraphQL", "Java", "Spring Boot", "C++", "Go", "Rust", "Machine Learning", "PyTorch",
    "TensorFlow", "Scikit-learn", "NLP", "Pandas", "NumPy", "Testing", "Pytest",
]

# Non-job-related protected-characteristic terms blocked from recruiter feedback.
PROTECTED_TERM_PATTERNS = [
    r"\bage\b", r"\bold\b", r"\byoung\b", r"\bgender\b", r"\bmale\b", r"\bfemale\b",
    r"\bwoman\b", r"\bman\b", r"\bpregnant\b", r"\bpregnancy\b", r"\bmarital\b",
    r"\bmarried\b", r"\breligion\b", r"\breligious\b", r"\bcaste\b", r"\brace\b",
    r"\bethnic\b", r"\bnationality\b", r"\bdisabilit(?:y|ies)\b", r"\bdisabled\b",
    r"\bpolitical\b", r"\bskin colou?r\b", r"\bsexual orientation\b",
]


def _dedupe_skills(skills: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in skills:
        cleaned = " ".join(str(raw).strip().split())
        if not cleaned:
            continue
        key = canonicalize_skill(cleaned)
        if key not in seen:
            seen.add(key)
            out.append(cleaned)
    return out


def extract_requirements_from_text(
    *,
    title: str,
    description: str,
    explicit_mandatory: list[str] | None = None,
    explicit_preferred: list[str] | None = None,
) -> dict[str, Any]:
    """Deterministically parse a recruiter job posting into structured requirements."""
    text = f"{title}\n{description}"
    lower = text.lower()

    mandatory = _dedupe_skills(explicit_mandatory or [])
    preferred = _dedupe_skills(explicit_preferred or [])

    if not mandatory:
        found = [
            kw for kw in KNOWN_TECH_KEYWORDS if re.search(rf"\b{re.escape(kw.lower())}\b", lower)
        ]
        mandatory = _dedupe_skills(found[:8])

    years_match = re.search(r"(\d+)\s*\+?\s*(?:years?|yrs?)\b", lower)
    min_years = int(years_match.group(1)) if years_match else None
    exp_reqs = [f"{min_years}+ years relevant experience"] if min_years else []

    edu_reqs = []
    edu_terms = (
        "b.tech",
        "bachelor",
        "master",
        "m.tech",
        "computer science",
        "engineering degree",
    )
    for edu_kw in edu_terms:
        if edu_kw in lower:
            edu_reqs.append(edu_kw.title())

    cert_reqs = []
    for cert_kw in ("aws certified", "azure certified", "gcp certified", "pmp", "cka"):
        if cert_kw in lower:
            cert_reqs.append(cert_kw.upper())

    work_mode: str | None = None
    if "remote" in lower:
        work_mode = "remote"
    elif "hybrid" in lower:
        work_mode = "hybrid"
    elif "on-site" in lower or "onsite" in lower:
        work_mode = "onsite"

    emp_type: str | None = None
    if "intern" in lower:
        emp_type = "internship"
    elif "part-time" in lower or "part time" in lower:
        emp_type = "part_time"
    elif "contract" in lower:
        emp_type = "contract"
    elif "full-time" in lower or "full time" in lower:
        emp_type = "full_time"

    comm_reqs = []
    comm_terms = (
        "communication",
        "collaboration",
        "problem solving",
        "problem-solving",
        "teamwork",
    )
    for c_kw in comm_terms:
        if c_kw in lower:
            comm_reqs.append(c_kw.replace("-", " ").title())

    proj_reqs = []
    if "project" in lower or "portfolio" in lower:
        proj_reqs.append("Practical project or portfolio evidence relevant to this role.")

    resp_lines = [
        line.strip(" -•*\t")
        for line in description.splitlines()
        if line.strip().startswith(("-", "•", "*")) and len(line.strip()) > 12
    ][:8]

    return {
        "mandatory_skills": mandatory,
        "preferred_skills": preferred,
        "experience_requirements": exp_reqs,
        "min_years_experience": min_years,
        "education_requirements": _dedupe_skills(edu_reqs),
        "required_projects": proj_reqs,
        "certifications": _dedupe_skills(cert_reqs),
        "location": None,
        "work_mode": work_mode,
        "salary_range": None,
        "employment_type": emp_type,
        "responsibilities": resp_lines,
        "communication_requirements": _dedupe_skills(comm_reqs),
        "extraction_source": "deterministic_parser",
    }


async def ensure_job_requirement(
    db: AsyncSession, posting: RecruiterJobPosting
) -> JobRequirement:
    """Return existing JobRequirement or extract & persist a fresh one."""
    existing = (
        await db.execute(
            select(JobRequirement).where(JobRequirement.recruiter_job_id == posting.id)
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    extracted = extract_requirements_from_text(
        title=posting.title,
        description=posting.description,
        explicit_mandatory=list(posting.mandatory_skills or []),
        explicit_preferred=list(posting.preferred_skills or []),
    )
    req = JobRequirement(recruiter_job_id=posting.id, **extracted)
    db.add(req)
    await db.flush()
    return req


def validate_factual_feedback(text: str) -> str | None:
    """Return error message if feedback references protected personal traits; else None."""
    lower = text.lower()
    for pat in PROTECTED_TERM_PATTERNS:
        if re.search(pat, lower):
            return (
                "Feedback must focus strictly on factual, job-related requirements and skills. "
                "Personal or protected characteristics are not permitted."
            )
    return None


def compute_deterministic_match(
    *,
    profile: CandidateProfile,
    evidence_rows: list[ProfileEvidence],
    mandatory_skills: list[str],
    preferred_skills: list[str],
    min_years_experience: int | None = None,
    education_requirements: list[str] | None = None,
    certifications_required: list[str] | None = None,
    job_location: str | None = None,
    job_work_mode: str | None = None,
) -> dict[str, Any]:
    """Compute a reproducible 0–100 compatibility estimate with per-dimension transparency."""
    missing_data_notes: list[str] = []

    profile_skills_map: dict[str, dict[str, Any]] = {}
    for s in profile.skills:
        key = canonicalize_skill(s.name)
        profile_skills_map[key] = {
            "name": s.name,
            "source": "candidate_profile",
            "status": s.proof_status,
        }

    # Index public evidence rows by canonical skill.
    evidence_by_skill: dict[str, ProfileEvidence] = {}
    for ev in evidence_rows:
        evidence_by_skill[canonicalize_skill(ev.skill_name)] = ev

    # Index project tech stack + descriptions for practical evidence.
    project_corpus = " ".join(
        f"{p.title} {p.description or ''} {' '.join(p.tech_stack or [])}"
        for p in profile.projects
    ).lower()

    # 1. Mandatory skills
    matching_mand: list[str] = []
    missing_mand: list[str] = []
    mand_clean = _dedupe_skills(mandatory_skills)
    for req in mand_clean:
        k = canonicalize_skill(req)
        if k in profile_skills_map or re.search(rf"\b{re.escape(k)}\b", project_corpus):
            matching_mand.append(req)
        else:
            missing_mand.append(req)

    # 2. Preferred skills
    matching_pref: list[str] = []
    missing_pref: list[str] = []
    pref_clean = _dedupe_skills(preferred_skills)
    for req in pref_clean:
        k = canonicalize_skill(req)
        if k in profile_skills_map or re.search(rf"\b{re.escape(k)}\b", project_corpus):
            matching_pref.append(req)
        else:
            missing_pref.append(req)

    active_scores: dict[str, tuple[float, int, str]] = {}

    if mand_clean:
        score = (len(matching_mand) / len(mand_clean)) * 100.0
        active_scores["mandatory_skills"] = (
            score,
            DIMENSION_WEIGHTS["mandatory_skills"],
            f"{len(matching_mand)}/{len(mand_clean)} mandatory skills aligned",
        )
    else:
        missing_data_notes.append("No mandatory skills specified for this job.")

    if pref_clean:
        score = (len(matching_pref) / len(pref_clean)) * 100.0
        active_scores["preferred_skills"] = (
            score,
            DIMENSION_WEIGHTS["preferred_skills"],
            f"{len(matching_pref)}/{len(pref_clean)} preferred skills aligned",
        )
    else:
        missing_data_notes.append("No preferred skills specified for this job.")

    # 3. Experience alignment (honest heuristic using experience count / level)
    exp_count = len(profile.experiences)
    if min_years_experience is not None:
        estimated_years = exp_count * 1.0
        if profile.experience_level in {"senior"}:
            estimated_years = max(estimated_years, 5.0)
        elif profile.experience_level in {"mid"}:
            estimated_years = max(estimated_years, 2.5)
        elif profile.experience_level in {"entry"}:
            estimated_years = max(estimated_years, 1.0)
        exp_score = min(100.0, (estimated_years / max(1, min_years_experience)) * 100.0)
        active_scores["experience"] = (
            exp_score,
            DIMENSION_WEIGHTS["experience"],
            f"{exp_count} recorded experience(s) vs {min_years_experience}+ yr target",
        )
    elif exp_count > 0:
        active_scores["experience"] = (
            80.0,
            DIMENSION_WEIGHTS["experience"],
            f"{exp_count} recorded experience(s) (no minimum years specified)",
        )
    else:
        missing_data_notes.append("Candidate experience entries not added yet.")

    # 4. Project relevance
    target_skills = mand_clean or pref_clean
    if target_skills and profile.projects:
        proj_hits = [
            req
            for req in target_skills
            if re.search(rf"\b{re.escape(canonicalize_skill(req))}\b", project_corpus)
        ]
        proj_score = (len(proj_hits) / len(target_skills)) * 100.0
        active_scores["projects"] = (
            proj_score,
            DIMENSION_WEIGHTS["projects"],
            f"{len(proj_hits)}/{len(target_skills)} target skills seen in projects",
        )
    elif not profile.projects:
        active_scores["projects"] = (
            0.0,
            DIMENSION_WEIGHTS["projects"],
            "No candidate projects recorded yet",
        )
        missing_data_notes.append("No candidate projects recorded for relevance matching.")

    # 5. Evidence strength (explicitly differentiates claimed vs supported vs verified)
    evidence_summary: list[dict[str, Any]] = []
    strength_sum = 0.0
    matched_all = matching_mand + matching_pref
    for req in matched_all:
        k = canonicalize_skill(req)
        ev = evidence_by_skill.get(k)
        prof_s = profile_skills_map.get(k)
        if ev and ev.claim_alignment == "supported":
            strength_sum += 1.0
            ev_status = "supported_public_evidence"
            ev_source = ev.fact_type
            ev_url = ev.source_url
        elif ev and ev.claim_alignment == "partially_supported":
            strength_sum += 0.7
            ev_status = "partially_supported"
            ev_source = ev.fact_type
            ev_url = ev.source_url
        elif prof_s and prof_s["status"] == "verified":
            strength_sum += 1.0
            ev_status = "verified"
            ev_source = "assessment_or_verified"
            ev_url = None
        else:
            strength_sum += 0.25
            ev_status = "self_reported_only"
            ev_source = "candidate_profile"
            ev_url = None
        evidence_summary.append(
            {
                "skill": req,
                "evidence_status": ev_status,
                "evidence_source": ev_source,
                "evidence_url": ev_url,
            }
        )

    if matched_all:
        ev_score = (strength_sum / len(matched_all)) * 100.0
        active_scores["evidence_strength"] = (
            ev_score,
            DIMENSION_WEIGHTS["evidence_strength"],
            f"Evidence backing across {len(matched_all)} matched skill(s)",
        )
    else:
        missing_data_notes.append("No matched skills yet to evaluate evidence strength.")

    # 6. Education & certifications
    edu_reqs = education_requirements or []
    cert_reqs = certifications_required or []
    if edu_reqs or cert_reqs:
        edu_text = " ".join(
            f"{e.degree} {e.field_of_study or ''}" for e in profile.educations
        ).lower()
        cert_text = " ".join(c.name for c in profile.certifications).lower()
        hits = sum(1 for e in edu_reqs if e.lower() in edu_text) + sum(
            1 for c in cert_reqs if c.lower() in cert_text
        )
        total = len(edu_reqs) + len(cert_reqs)
        active_scores["education_certifications"] = (
            (hits / total) * 100.0,
            DIMENSION_WEIGHTS["education_certifications"],
            f"{hits}/{total} education/certification items aligned",
        )

    # 7. Location / work mode compatibility
    if job_location or job_work_mode:
        if (job_work_mode or "").lower() == "remote":
            loc_score = 100.0
            loc_note = "Remote role matches any location"
        elif profile.location and job_location and (
            profile.location.lower() in job_location.lower()
            or job_location.lower() in profile.location.lower()
        ):
            loc_score = 100.0
            loc_note = f"Location match ({profile.location})"
        elif not profile.location:
            loc_score = 50.0
            loc_note = "Candidate location not provided"
            missing_data_notes.append("Candidate location preference not set.")
        else:
            loc_score = 40.0
            loc_note = f"Different city ({profile.location} vs {job_location})"
        active_scores["location_work_mode"] = (
            loc_score,
            DIMENSION_WEIGHTS["location_work_mode"],
            loc_note,
        )

    # Proportional redistribution across active dimensions so total weight = 100%
    total_weight = sum(w for _, w, _ in active_scores.values())
    if total_weight > 0:
        overall = sum(score * (w / total_weight) for score, w, _ in active_scores.values())
    else:
        overall = 0.0
        missing_data_notes.append("Insufficient requirement and profile data to calculate a match.")

    dimension_scores = {
        key: {
            "score": round(score, 1),
            "base_weight": w,
            "effective_weight": round((w / total_weight) * 100.0, 1) if total_weight > 0 else 0.0,
            "detail": note,
        }
        for key, (score, w, note) in active_scores.items()
    }

    explanation_parts = [
        f"Compatibility estimate {round(overall, 1)}/100 ({FORMULA_VERSION})."
    ]
    if matching_mand:
        explanation_parts.append(f"Matches mandatory skills: {', '.join(matching_mand)}.")
    if missing_mand:
        explanation_parts.append(f"Missing mandatory requirements: {', '.join(missing_mand)}.")
    if matching_pref:
        explanation_parts.append(f"Matches preferred skills: {', '.join(matching_pref)}.")

    return {
        "overall_score": round(max(0.0, min(100.0, overall)), 1),
        "dimension_scores": dimension_scores,
        "matching_mandatory": matching_mand,
        "matching_preferred": matching_pref,
        "missing_mandatory": missing_mand,
        "missing_preferred": missing_pref,
        "evidence_summary": evidence_summary,
        "missing_data_notes": missing_data_notes,
        "explanation_text": " ".join(explanation_parts),
        "score_formula_version": FORMULA_VERSION,
        "disclaimer": MATCH_DISCLAIMER,
    }


def build_default_skill_actions(skill_name: str) -> list[str]:
    return [
        f"Learn {skill_name} core fundamentals and official documentation.",
        f"Build a practical mini-project demonstrating {skill_name}.",
        "Push the project to GitHub with a clear README and tests.",
        "Attach the project URL as supporting evidence in Skill Gap Feedback.",
    ]


async def add_skill_gap_to_roadmap(
    db: AsyncSession,
    *,
    candidate_user_id: uuid.UUID,
    skill_name: str,
    title: str,
    description: str,
    priority: str,
) -> RoadmapItem:
    """Attach an accepted MatchAI skill gap to the candidate's active CareerRoadmap."""
    roadmap = (
        await db.execute(
            select(CareerRoadmap)
            .where(CareerRoadmap.user_id == candidate_user_id)
            .order_by(CareerRoadmap.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if roadmap is None:
        roadmap = CareerRoadmap(
            user_id=candidate_user_id,
            title="MatchAI Skill Gap Improvement Plan",
            target_role="Target Career Role",
            duration_weeks=4,
            progress_percent=0,
            model_version="matchai_feedback_roadmap",
        )
        db.add(roadmap)
        await db.flush()

    item = RoadmapItem(
        roadmap_id=roadmap.id,
        week_number=1,
        category="project",
        priority=priority if priority in {"high", "medium", "low"} else "high",
        title=title[:200],
        description=description,
        is_completed=False,
        sort_order=0,
    )
    db.add(item)
    await db.flush()
    return item


def job_listing_to_requirements(listing: JobListing) -> dict[str, Any]:
    """Build lightweight requirement inputs from a discovered public JobListing."""
    parsed = extract_requirements_from_text(
        title=listing.title,
        description=listing.raw_description or "",
        explicit_mandatory=list(listing.extracted_skills or []),
    )
    parsed["location"] = listing.location
    parsed["work_mode"] = listing.work_mode or parsed["work_mode"]
    parsed["salary_range"] = listing.salary_text
    return parsed
