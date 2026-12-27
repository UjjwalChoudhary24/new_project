# HireProof AI — Frontend API Map

Complete inventory of every backend endpoint called by the React frontend. All requests go through `apiFetch` / `apiRequest` (`src/lib/api.ts`) with `credentials: 'include'` and `Authorization: Bearer <accessToken>` when authenticated.

---

## System & Auth (`src/lib/api.ts`, `src/lib/authApi.ts`, `src/context/AuthContext.tsx`, `AuthPage.tsx`, `SettingsPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/health` | `systemApi.getHealth` | Service liveness check |
| GET | `/api/v1/health/ready` | `SystemStatusCard`, `AdminPage` | Readiness (DB, AI provider, PDF engine) |
| POST | `/api/v1/auth/register/otp/request` | `AuthPage`, `AuthContext` | Send 6-digit email verification code (`{ email }`) |
| POST | `/api/v1/auth/register/otp/verify` | `AuthPage`, `AuthContext` | Verify code & create user (`{ full_name, email, password, account_role, otp_code }`) |
| POST | `/api/v1/auth/register` | `authApi.register` | Register wrapper (OTP required) |
| POST | `/api/v1/auth/login` | `AuthPage`, `AuthContext` | Password sign-in (`{ email, password }`) |
| POST | `/api/v1/notify/auth/email-otp/request` | `AuthPage` | Send email login code (`{ email }`) |
| POST | `/api/v1/notify/auth/email-otp/verify` | `AuthPage`, `AuthContext` | Verify email login code (`{ email, code }`) |
| POST | `/api/v1/auth/refresh` | `AuthContext` | Rotate HttpOnly refresh cookie → new `access_token` & `user` |
| POST | `/api/v1/auth/logout` | `AuthContext` | Revoke session & clear cookie |
| GET | `/api/v1/auth/me` | `authApi.me` | Current authenticated user |
| GET | `/api/v1/auth/export` | `SettingsPage` | Export user data as JSON |
| DELETE | `/api/v1/auth/me` | `SettingsPage` | Permanently delete account |

*Backend note: There is NO password reset endpoint. Omit "Forgot password?" from the UI.*

---

## Candidate Dashboard & Profile (`DashboardPage.tsx`, `ProfilePage.tsx`, `authApi.ts`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/dashboard/summary` | `DashboardPage` | Profile completion, counts, suggestions, recent activity |
| GET | `/api/v1/profile` | `ProfilePage` | Full candidate profile + skills/education/experience/projects/certs |
| PATCH | `/api/v1/profile` | `ProfilePage` | Update headline, summary, experience_level, target_roles, location, phone, linkedin_url, github_url, portfolio_url |
| POST | `/api/v1/profile/skills` | `ProfilePage` | Add skill (`{ name, category, proficiency? }`) |
| DELETE | `/api/v1/profile/skills/:id` | `ProfilePage` | Remove skill |
| POST | `/api/v1/profile/educations` | `ProfilePage` | Add education (`{ institution, degree, field_of_study? }`) |
| DELETE | `/api/v1/profile/educations/:id` | `ProfilePage` | Remove education |
| POST | `/api/v1/profile/experiences` | `ProfilePage` | Add experience (`{ experience_type, company, role_title, technologies? }`) |
| DELETE | `/api/v1/profile/experiences/:id` | `ProfilePage` | Remove experience |
| POST | `/api/v1/profile/projects` | `ProfilePage` | Add project (`{ title, description?, tech_stack?, repo_url? }`) |
| DELETE | `/api/v1/profile/projects/:id` | `ProfilePage` | Remove project |
| POST | `/api/v1/profile/certifications` | `ProfilePage` | Add certification (`{ name, issuer?, credential_url? }`) |
| DELETE | `/api/v1/profile/certifications/:id` | `ProfilePage` | Remove certification |

---

## Documents (`DocumentsPage.tsx`, `ResumeAnalyzerPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/documents` | `DocumentsPage`, `ResumeAnalyzerPage` | List uploaded PDF/DOCX documents |
| POST | `/api/v1/documents/upload` | `DocumentsPage` | Multipart upload (`file`, `doc_type`) |
| GET | `/api/v1/documents/:id` | `DocumentsPage` | Inspect parsed text & metadata |
| GET | `/api/v1/documents/:id/download` | `DocumentsPage` | Download original file blob |
| DELETE | `/api/v1/documents/:id` | `DocumentsPage` | Delete document |

---

## Resumes & Analyzer (`ResumeBuilderPage.tsx`, `ResumeAnalyzerPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/resumes` | `ResumeBuilderPage` | List saved resumes |
| POST | `/api/v1/resumes` | `ResumeBuilderPage` | Create resume draft |
| GET | `/api/v1/resumes/:id` | `ResumeBuilderPage` | Resume detail & versions |
| DELETE | `/api/v1/resumes/:id` | `ResumeBuilderPage` | Delete resume |
| PUT | `/api/v1/resumes/:id/versions/:versionId` | `ResumeBuilderPage` | Save edited version content |
| GET | `/api/v1/resumes/:id/versions/:versionId/html` | `ResumeBuilderPage` | Render ATS HTML preview |
| GET | `/api/v1/resumes/:id/versions/:versionId/pdf` | `ResumeBuilderPage` | Download rendered PDF |
| GET | `/api/v1/analyses` | `ResumeAnalyzerPage` | List resume analyses |
| POST | `/api/v1/analyses/resume` | `ResumeAnalyzerPage` | Run resume vs job analysis |
| DELETE | `/api/v1/analyses/:id` | `ResumeAnalyzerPage` | Delete analysis |

---

## Skill Proof (`SkillProofPage.tsx`, `RecruiterPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/skill-proof/overview` | `SkillProofPage`, `RecruiterPage` | Accounts, repos, claims, cross-check results, reports |
| POST | `/api/v1/skill-proof/connect` | `SkillProofPage` | Link GitHub / Hugging Face / portfolio account |
| POST | `/api/v1/skill-proof/sync/github` | `SkillProofPage` | Sync public GitHub repositories |
| POST | `/api/v1/skill-proof/sync/huggingface` | `SkillProofPage` | Sync public Hugging Face models |
| POST | `/api/v1/skill-proof/cross-check` | `SkillProofPage` | Cross-check claimed skills against evidence |
| POST | `/api/v1/skill-proof/reports/generate` | `SkillProofPage` | Generate shareable intelligence report |

---

## Jobs, Discovery, Guidance, Applications, Rejections, Roadmap

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/jobs` | `JobGuidancePage` | List saved job analyses |
| GET | `/api/v1/jobs/:id` | `JobGuidancePage` | Detail of a job analysis |
| POST | `/api/v1/jobs/analyze` | `JobGuidancePage` | Analyze job description |
| GET | `/api/v1/jobs/:id/guidance` | `JobGuidancePage` | Get skill guidance against profile |
| DELETE | `/api/v1/jobs/:id` | `JobGuidancePage` | Delete job analysis |
| GET | `/api/v1/discovery/sources` | `AdminPage` | List enabled discovery sources |
| GET | `/api/v1/discovery/jobs` | `JobDiscoveryPage` | Search/filter discovered jobs |
| POST | `/api/v1/discovery/manual` | `JobDiscoveryPage` | Add manual job URL + JD |
| POST | `/api/v1/discovery/jobs/:id/save` | `JobDiscoveryPage` | Bookmark/unbookmark job |
| POST | `/api/v1/discovery/jobs/:id/match` | `JobDiscoveryPage` | Score match for a discovered job |
| GET | `/api/v1/applications` | `ApplicationsPage` | List tracked applications |
| POST | `/api/v1/applications` | `ApplicationsPage` | Create application |
| PATCH | `/api/v1/applications/:id` | `ApplicationsPage` | Update status/notes |
| DELETE | `/api/v1/applications/:id` | `ApplicationsPage` | Delete application |
| GET | `/api/v1/applications/analytics` | `ApplicationsPage` | Stage funnel counts |
| GET | `/api/v1/applications/rejection-patterns` | `ApplicationsPage` | Rejection patterns |
| GET | `/api/v1/rejections` | `RejectionsPage` | List rejection analyses |
| POST | `/api/v1/rejections/analyze-email` | `RejectionsPage` | Analyze rejection email text |
| DELETE | `/api/v1/rejections/:id` | `RejectionsPage` | Delete rejection analysis |
| GET | `/api/v1/roadmaps` | `RoadmapPage` | List career roadmaps |
| POST | `/api/v1/roadmaps/generate` | `RoadmapPage` | Generate AI roadmap |
| PATCH | `/api/v1/roadmaps/:roadmapId/items/:itemId` | `RoadmapPage` | Toggle/update milestone |
| DELETE | `/api/v1/roadmaps/:id` | `RoadmapPage` | Delete roadmap |

---

## MatchAI (`MatchAICandidatePage.tsx`, `MatchAIRecruiterPage.tsx`, `MatchAIAdminPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/matchai/candidate/recommendations` | `MatchAICandidatePage` | Candidate job matches |
| GET | `/api/v1/matchai/candidate/feedback` | `MatchAICandidatePage` | Skill gap feedback items |
| POST | `/api/v1/matchai/candidate/recommendations/:matchId/feedback` | `MatchAICandidatePage` | Request/submit feedback |
| PATCH | `/api/v1/matchai/candidate/feedback/:fbId/status` | `MatchAICandidatePage` | Update feedback status |
| POST | `/api/v1/matchai/candidate/skill-gaps/:gapId/decide` | `MatchAICandidatePage` | Accept/add gap to roadmap or dismiss |
| POST | `/api/v1/matchai/candidate/feedback/:fbId/evidence` | `MatchAICandidatePage` | Submit evidence for gap |
| GET | `/api/v1/matchai/candidate/feedback/:fbId/report` | `MatchAICandidatePage` | View feedback report |
| GET | `/api/v1/matchai/recruiter/jobs/:jobId/requirements` | `MatchAIRecruiterPage` | Job skill requirements |
| POST | `/api/v1/matchai/recruiter/jobs/:jobId/requirements` | `MatchAIRecruiterPage` | Save job requirements |
| GET | `/api/v1/matchai/recruiter/jobs/:jobId/candidates` | `MatchAIRecruiterPage` | Ranked consented candidates |
| POST | `/api/v1/matchai/recruiter/matches/:matchId/action` | `MatchAIRecruiterPage` | Shortlist/pass action |
| GET | `/api/v1/matchai/recruiter/feedback` | `MatchAIRecruiterPage` | Sent feedback list |
| POST | `/api/v1/matchai/recruiter/feedback` | `MatchAIRecruiterPage` | Send feedback to candidate |
| GET | `/api/v1/matchai/admin/metrics` | `MatchAIAdminPage` | Platform MatchAI metrics |

---

## Recruiter & Consent (`RecruiterPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/recruiter/my-grants` | `RecruiterPage` (candidate sharing) | Candidate's active grants |
| POST | `/api/v1/recruiter/grants` | `RecruiterPage` (candidate sharing) | Grant time-bound access |
| POST | `/api/v1/recruiter/grants/:grantId/revoke` | `RecruiterPage` (candidate sharing) | Revoke access |
| GET | `/api/v1/recruiter/profile` | `RecruiterPage` | Recruiter/company profile |
| PUT | `/api/v1/recruiter/profile` | `RecruiterPage` | Update company profile |
| GET | `/api/v1/recruiter/candidates` | `RecruiterPage` | Consented candidates |
| GET | `/api/v1/recruiter/jobs` | `RecruiterPage`, `MatchAIRecruiterPage` | Recruiter job postings |
| POST | `/api/v1/recruiter/jobs` | `RecruiterPage` | Create job posting |
| POST | `/api/v1/recruiter/compare` | `RecruiterPage` | Side-by-side candidate evidence compare |

---

## Connect Social (`ConnectPage.tsx`, `ConnectModerationAdminPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/connect/feed` | `ConnectPage` | Social feed posts |
| POST | `/api/v1/connect/posts` | `ConnectPage` | Create post |
| DELETE | `/api/v1/connect/posts/:id` | `ConnectPage` | Delete post |
| POST | `/api/v1/connect/posts/:id/react` | `ConnectPage` | React to post |
| POST | `/api/v1/connect/posts/:id/comments` | `ConnectPage` | Add comment |
| GET | `/api/v1/connect/discover/people` | `ConnectPage` | Discover people |
| GET | `/api/v1/connect/discover/companies` | `ConnectPage` | Discover companies |
| POST/DELETE | `/api/v1/connect/follow/user/:id` | `ConnectPage` | Follow/unfollow user |
| POST/DELETE | `/api/v1/connect/follow/company/:id` | `ConnectPage` | Follow/unfollow company |
| GET | `/api/v1/connect/connections/requests` | `ConnectPage` | Pending connection requests |
| POST | `/api/v1/connect/connections/requests` | `ConnectPage` | Send connection request |
| POST | `/api/v1/connect/connections/requests/:id/accept` | `ConnectPage` | Accept request |
| POST | `/api/v1/connect/connections/requests/:id/reject` | `ConnectPage` | Reject request |
| GET | `/api/v1/connect/connections` | `ConnectPage` | Active connections |
| DELETE | `/api/v1/connect/connections/:id` | `ConnectPage` | Remove connection |
| GET | `/api/v1/connect/conversations` | `ConnectPage` | Message conversations |
| GET | `/api/v1/connect/conversations/:id/messages` | `ConnectPage` | Messages in thread |
| POST | `/api/v1/connect/messages` | `ConnectPage` | Send message |
| GET | `/api/v1/connect/notifications` | `ConnectPage` | Notifications |
| POST | `/api/v1/connect/notifications/:id/read` | `ConnectPage` | Mark notification read |
| GET | `/api/v1/connect/profile/:id` | `ConnectPage` | Public Connect profile |
| POST | `/api/v1/connect/blocks/:id` | `ConnectPage` | Block user |
| POST | `/api/v1/connect/reports` | `ConnectPage` | Report content/user |
| GET | `/api/v1/connect/admin/reports` | `ConnectModerationAdminPage` | Moderation queue |
| PATCH | `/api/v1/connect/admin/reports/:id` | `ConnectModerationAdminPage` | Resolve report |

---

## Notifications & Admin (`NotifySettingsPage.tsx`, `NotifyAdminPage.tsx`, `AdminPage.tsx`)

| Method | Path | Used By | Purpose |
|---|---|---|---|
| GET | `/api/v1/notify/preferences` | `NotifySettingsPage` | Notification preferences |
| PUT | `/api/v1/notify/preferences` | `NotifySettingsPage` | Update preferences |
| GET | `/api/v1/notify/contacts` | `NotifySettingsPage` | Verified email/phone contacts |
| POST | `/api/v1/notify/contacts/request-otp` | `NotifySettingsPage` | Request contact verification code |
| POST | `/api/v1/notify/contacts/verify` | `NotifySettingsPage` | Verify contact code |
| GET | `/api/v1/notify/admin/overview` | `NotifyAdminPage` | Email/SMS stats |
| GET | `/api/v1/notify/admin/templates` | `NotifyAdminPage` | Email templates |
| GET | `/api/v1/notify/admin/campaigns` | `NotifyAdminPage` | List campaigns |
| POST | `/api/v1/notify/admin/campaigns` | `NotifyAdminPage` | Create campaign |
| PATCH/DELETE | `/api/v1/notify/admin/campaigns/:id` | `NotifyAdminPage` | Update/cancel campaign |
| POST | `/api/v1/notify/admin/campaigns/process` | `NotifyAdminPage` | Run campaign processor |
| GET | `/api/v1/admin/overview` | `AdminPage` | Platform stats |
| GET | `/api/v1/admin/users` | `AdminPage` | Searchable user list |
| POST | `/api/v1/admin/users/:id/suspend` | `AdminPage` | Suspend user |
| POST | `/api/v1/admin/users/:id/reactivate` | `AdminPage` | Reactivate user |
| GET | `/api/v1/admin/companies` | `AdminPage` | Companies list |
| POST | `/api/v1/admin/companies/:id/verify` | `AdminPage` | Verify company |
| GET | `/api/v1/admin/jobs` | `AdminPage` | Jobs list |
| DELETE | `/api/v1/admin/jobs/:id` | `AdminPage` | Remove job |
| GET | `/api/v1/admin/audit-logs` | `AdminPage` | Audit logs |
| GET | `/api/v1/admin/development-progress` | `AdminPage` | Development progress |
| POST | `/api/v1/admin/discovery/sync` | `AdminPage` | Sync external job boards |
