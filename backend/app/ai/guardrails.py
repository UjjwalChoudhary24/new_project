"""Deterministic AI honesty & anti-fabrication guardrails.

Enforces two core HireProof AI invariants:
1. Resume bullet rewrites must not silently invent new metrics/numbers absent from source text.
2. Rejection 'confirmed reasons' must contain a verbatim quote actually present in the email;
   any quote that fails substring verification is downgraded to an AI possibility.
"""

import re
from typing import Any

_NUMBER_PATTERN = re.compile(r"\b\d+(?:[.,]\d+)?%?(?=\s|[.,;:!?)}\]]|$)")


def _normalize_whitespace(text: str) -> str:
    return " ".join(text.lower().split())


def detect_new_metrics(*, original_text: str, suggested_text: str) -> list[str]:
    """Return numeric tokens/percentages appearing in suggested_text but absent in original_text."""
    orig_nums = set(_NUMBER_PATTERN.findall(original_text))
    sugg_nums = set(_NUMBER_PATTERN.findall(suggested_text))
    return sorted(sugg_nums - orig_nums)


def validate_bullet_rewrite(
    *,
    source_bullet_id: str,
    original_text: str,
    suggested_text: str,
    reason: str,
) -> dict[str, Any]:
    """Attach anti-fabrication warnings whenever rewritten bullets introduce new numbers."""
    new_metrics = detect_new_metrics(original_text=original_text, suggested_text=suggested_text)
    warnings: list[str] = []
    if new_metrics:
        warnings.append(
            f"Introduced numeric values not in original text ({', '.join(new_metrics)}). "
            "Verify accuracy before accepting."
        )
    return {
        "source_bullet_id": source_bullet_id,
        "original_text": original_text,
        "suggested_text": suggested_text,
        "reason": reason,
        "fabrication_warnings": warnings,
        "status": "pending",
    }


def verify_rejection_quotes(
    *,
    raw_email_text: str,
    candidate_confirmed: list[dict[str, str]],
    existing_possible: list[dict[str, str]],
) -> tuple[str, list[dict[str, str]], list[dict[str, str]], str]:
    """Verify every claimed 'confirmed' rejection reason contains a real email substring.

    Returns `(determination_status, verified_confirmed, all_possible, confidence_note)`.
    """
    normalized_email = _normalize_whitespace(raw_email_text)
    verified_confirmed: list[dict[str, str]] = []
    downgraded_count = 0
    all_possible: list[dict[str, str]] = [
        {**item, "source": "ai_hypothesis"} for item in existing_possible
    ]

    for item in candidate_confirmed:
        reason = str(item.get("reason", "")).strip()
        quote = str(item.get("exact_quote", "")).strip()
        norm_quote = _normalize_whitespace(quote)

        if reason and len(norm_quote) >= 6 and norm_quote in normalized_email:
            verified_confirmed.append(
                {
                    "reason": reason,
                    "exact_quote": quote,
                    "source": "verified_email_quote",
                }
            )
        elif reason:
            downgraded_count += 1
            all_possible.append(
                {
                    "reason": reason,
                    "rationale": (
                        "Downgraded from confirmed: cited quote could not be verified verbatim "
                        "in the supplied email text."
                    ),
                    "source": "ai_hypothesis_downgraded",
                }
            )

    if verified_confirmed:
        status_val = "confirmed_reasons_found"
        note = f"Verified {len(verified_confirmed)} verbatim quote(s) directly from the email."
    elif all_possible:
        status_val = "possible_only"
        note = (
            "No explicit rejection reason was verified verbatim in the email. "
            "Showing AI-generated possibilities only — treat them as hypotheses."
        )
    else:
        status_val = "insufficient_evidence"
        note = (
            "The actual reason for rejection cannot be determined from the available information."
        )

    if downgraded_count > 0:
        note += f" ({downgraded_count} unverified claim(s) automatically downgraded.)"

    return status_val, verified_confirmed, all_possible, note
