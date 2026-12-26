"""Deterministic NLP helpers for skill alias normalization and gap matching."""

import hashlib
import json
from typing import Any

# Common developer skill aliases mapped to a canonical lowercase name.
SKILL_ALIASES: dict[str, str] = {
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
    "postgres": "postgresql",
    "psql": "postgresql",
    "k8s": "kubernetes",
    "node": "node.js",
    "nodejs": "node.js",
    "reactjs": "react",
    "react.js": "react",
    "nextjs": "next.js",
    "vuejs": "vue.js",
    "mongo": "mongodb",
    "ml": "machine learning",
    "dl": "deep learning",
    "nlp": "natural language processing",
    "aws": "amazon web services",
    "gcp": "google cloud platform",
    "ci/cd": "ci/cd",
    "cicd": "ci/cd",
    "rest api": "rest apis",
    "restful apis": "rest apis",
    "fastapi": "fastapi",
}


def canonicalize_skill(name: str) -> str:
    """Normalize whitespace, casing, and common aliases."""
    cleaned = " ".join(name.strip().lower().split())
    return SKILL_ALIASES.get(cleaned, cleaned)


def match_skills_against_profile(
    *,
    profile_skill_names: list[str],
    mandatory_required: list[str],
    preferred_required: list[str],
) -> dict[str, list[str]]:
    """Deterministically compare candidate skills against mandatory vs preferred requirements."""
    profile_canonical = {canonicalize_skill(s): s for s in profile_skill_names if s.strip()}
    profile_keys = set(profile_canonical.keys())

    possessed: list[str] = []
    missing_mandatory: list[str] = []
    missing_preferred: list[str] = []
    seen_possessed: set[str] = set()

    for req in mandatory_required:
        key = canonicalize_skill(req)
        if not key:
            continue
        if key in profile_keys:
            if key not in seen_possessed:
                possessed.append(req)
                seen_possessed.add(key)
        else:
            missing_mandatory.append(req)

    for req in preferred_required:
        key = canonicalize_skill(req)
        if not key:
            continue
        if key in profile_keys:
            if key not in seen_possessed:
                possessed.append(req)
                seen_possessed.add(key)
        else:
            missing_preferred.append(req)

    return {
        "possessed_skills": possessed,
        "missing_mandatory_skills": missing_mandatory,
        "missing_preferred_skills": missing_preferred,
    }


def compute_profile_snapshot_hash(profile_payload: dict[str, Any]) -> str:
    """Deterministic SHA-256 fingerprint of a candidate profile snapshot."""
    serialized = json.dumps(profile_payload, sort_keys=True, default=str)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()
