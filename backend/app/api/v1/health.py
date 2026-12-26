"""Liveness and readiness endpoints for HireProof AI."""

from fastapi import APIRouter, Response, status

from app.ai.llm_client import get_llm_provider_summary
from app.core.config import get_settings
from app.core.database import check_database_connection
from app.schemas.common import ComponentStatus, HealthResponse, ReadinessResponse

router = APIRouter(tags=["System Health"])


@router.get("/health", response_model=HealthResponse, summary="Service liveness check")
def health_check() -> HealthResponse:
    """Fast check confirming the API process is running."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
    )


@router.get(
    "/health/ready",
    response_model=ReadinessResponse,
    summary="Service readiness & dependency check",
)
async def readiness_check(response: Response) -> ReadinessResponse:
    """Checks async database connectivity and safe configuration flags (no secrets exposed)."""
    settings = get_settings()
    db_ok, db_detail = await check_database_connection()
    llm_info = get_llm_provider_summary(settings)

    overall_status = "ready" if db_ok else "degraded"
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return ReadinessResponse(
        status=overall_status,
        app_name=settings.app_name,
        version=settings.app_version,
        database=ComponentStatus(
            status="ok" if db_ok else "unavailable",
            detail=db_detail,
        ),
        ai_provider=ComponentStatus(
            status="configured" if llm_info["configured"] else "not_configured",
            detail=f"{llm_info['provider']} ({llm_info['model']})",
        ),
        pdf_engine=ComponentStatus(
            status="ok",
            detail=f"{settings.pdf_engine} preferred (pymupdf_story active fallback)",
        ),
    )
