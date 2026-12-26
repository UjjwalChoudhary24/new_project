"""Pydantic schemas for private uploaded documents."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

DocType = Literal["resume", "rejection_email", "interview_feedback", "certificate", "other"]


class DocumentSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    doc_type: str
    original_filename: str
    mime_type: str
    size_bytes: int
    sha256_hash: str
    parse_status: str
    extraction_metadata: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class DocumentDetailResponse(DocumentSummaryResponse):
    extracted_text: str | None
