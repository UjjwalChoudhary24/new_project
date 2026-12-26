"""Shared response schemas used across API endpoints."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    environment: str


class ComponentStatus(BaseModel):
    status: str
    detail: str


class ReadinessResponse(BaseModel):
    status: str
    app_name: str
    version: str
    database: ComponentStatus
    ai_provider: ComponentStatus
    pdf_engine: ComponentStatus
