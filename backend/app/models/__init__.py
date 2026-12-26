"""ORM model registry.

All domain models must be imported here so SQLAlchemy registers every table
on `Base.metadata` for Alembic migrations.
"""

from app.core.database import Base
from app.models.admin import AdminAuditLog
from app.models.connect import (
    Connection,
    ConnectionRequest,
    ConnectPreference,
    Conversation,
    ConversationMember,
    Follow,
    Message,
    ModerationReport,
    Notification,
    Post,
    PostComment,
    PostReaction,
    UserBlock,
)
from app.models.document import UploadedDocument
from app.models.job import JobGuidanceReport, TargetJob
from app.models.matchai import (
    FeedbackEvidenceSubmission,
    FeedbackSkillGap,
    JobRequirement,
    MatchResult,
    RecommendationFeedback,
    RecruiterCandidateFeedback,
)
from app.models.notify import (
    EmailCampaign,
    EmailDeliveryLog,
    EmailTemplate,
    EmailUnsubscribeRecord,
    MarketingConsent,
    NotificationPreference,
    OTPChallenge,
    VerifiedContact,
)
from app.models.phase2 import JobListing, JobMatch, JobSource, RejectionAnalysis, SavedJob
from app.models.phase3 import (
    ApplicationEvent,
    CandidateIntelligenceReport,
    CareerRoadmap,
    ConnectedAccount,
    JobApplication,
    ProfileEvidence,
    RepositoryAnalysis,
    RoadmapItem,
)
from app.models.phase4 import (
    CandidateConsentRecord,
    CompanyProfile,
    RecruiterAccessGrant,
    RecruiterJobPosting,
    RecruiterProfile,
)
from app.models.profile_items import (
    ProfileCertification,
    ProfileEducation,
    ProfileExperience,
    ProfileProject,
    ProfileSkill,
)
from app.models.resume import Resume, ResumeAnalysis, ResumeVersion
from app.models.user import CandidateProfile, RefreshToken, User

__all__ = [
    "Base",
    "User",
    "RefreshToken",
    "CandidateProfile",
    "ProfileSkill",
    "ProfileEducation",
    "ProfileExperience",
    "ProfileProject",
    "ProfileCertification",
    "UploadedDocument",
    "TargetJob",
    "JobGuidanceReport",
    "Resume",
    "ResumeVersion",
    "ResumeAnalysis",
    "JobSource",
    "JobListing",
    "SavedJob",
    "JobMatch",
    "RejectionAnalysis",
    "ConnectedAccount",
    "RepositoryAnalysis",
    "ProfileEvidence",
    "CandidateIntelligenceReport",
    "JobApplication",
    "ApplicationEvent",
    "CareerRoadmap",
    "RoadmapItem",
    "CompanyProfile",
    "RecruiterProfile",
    "RecruiterJobPosting",
    "CandidateConsentRecord",
    "RecruiterAccessGrant",
    "AdminAuditLog",
    "JobRequirement",
    "MatchResult",
    "RecruiterCandidateFeedback",
    "FeedbackSkillGap",
    "FeedbackEvidenceSubmission",
    "RecommendationFeedback",
    "ConnectPreference",
    "UserBlock",
    "Follow",
    "ConnectionRequest",
    "Connection",
    "Post",
    "PostReaction",
    "PostComment",
    "Conversation",
    "ConversationMember",
    "Message",
    "Notification",
    "ModerationReport",
    "VerifiedContact",
    "OTPChallenge",
    "NotificationPreference",
    "MarketingConsent",
    "EmailUnsubscribeRecord",
    "EmailDeliveryLog",
    "EmailTemplate",
    "EmailCampaign",
]
