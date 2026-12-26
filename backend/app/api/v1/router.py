"""Aggregates all v1 API routers."""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    analyses,
    applications,
    auth,
    connect,
    dashboard,
    discovery,
    documents,
    health,
    jobs,
    matchai,
    notify,
    profile,
    recruiter,
    rejections,
    resumes,
    roadmap,
    skill_proof,
)

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(profile.router)
api_v1_router.include_router(documents.router)
api_v1_router.include_router(jobs.router)
api_v1_router.include_router(resumes.router)
api_v1_router.include_router(analyses.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(discovery.router)
api_v1_router.include_router(rejections.router)
api_v1_router.include_router(skill_proof.router)
api_v1_router.include_router(applications.router)
api_v1_router.include_router(roadmap.router)
api_v1_router.include_router(recruiter.router)
api_v1_router.include_router(admin.router)
api_v1_router.include_router(matchai.router)
api_v1_router.include_router(connect.router)
api_v1_router.include_router(notify.router)
