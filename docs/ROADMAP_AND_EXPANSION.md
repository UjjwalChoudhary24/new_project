# HireProof AI — Expanded Official Roadmap & Integration Architecture

> **Vision:** A two-sided AI career intelligence platform that helps **candidates** prove their capabilities with real evidence and helps **companies** evaluate candidate skills transparently and fairly.
>
> **Core Rule:** Zero scraping circumvention, zero fabricated credentials or rejection reasons, zero automated hiring/rejection solely on AI scores.

---

## 1. Current Implementation Status (Verified)

| Slice | Status | Verified Details |
|---|---|---|
| **Slice 1.1 — Foundation & Design System** | Completed & Tested | FastAPI skeleton, CORS, provider-agnostic LLM adapter (Gemini default), React + TypeScript + Tailwind Light/Dark AppShell, live `/api/v1/health/ready` status card. |
| **Slice 1.2 — PostgreSQL & Async SQLAlchemy** | Code & Migration Ready (Local Postgres 16 pending install) | Async SQLAlchemy 2.0 (`asyncpg`), 7 ORM models (`users`, `candidate_profiles`, `profile_skills`, `profile_educations`, `profile_experiences`, `profile_projects`, `profile_certifications`), Alembic migration `0001_initial_profile_schema`. Tested on isolated async DB; live PostgreSQL 16 is not yet running on port `5432`. |
| **Slice 1.3 — Auth & Candidate Profile API + UI** | Starting Next | Argon2id password hashing, JWT access + HTTP-only rotating refresh tokens, `refresh_tokens` migration `0002`, Candidate Profile CRUD + completion score, frontend Login/Register/Profile UI. |

---

## 2. Job Platform Integration Feasibility Matrix

HireProof AI only uses **official APIs, authorized integrations, licensed feeds, and permitted public data sources**. We **never** bypass platform restrictions, anti-bot gates, or Terms of Service.

| Platform | Official Public / Dev API? | Recommended Integration Strategy | Key Limitations |
|---|---|---|---|
| **Greenhouse (Company Career Pages)** | **Yes** — Public Job Board API | Direct HTTP sync for partner/target company boards (JSON) | Read-only board listings; Harvest ATS API requires company OAuth/keys. |
| **Lever (Company Career Pages)** | **Yes** — Public Postings API | Direct HTTP sync for public company job JSON | Read-only; application submission requires key & strict rate limits (~2 req/s). |
| **Ashby (Company Career Pages)** | **Yes** — Job Postings API | Direct RPC-style HTTP sync for public postings & comp fields | Authenticated Recruiting API requires company API key. |
| **Adzuna** | **Yes** — Free Developer Key | Primary multi-country aggregator (incl. India/US/UK/EU), salary stats & direct apply links | Needs `ADZUNA_APP_ID` + `ADZUNA_APP_KEY`; rate limits apply per tier. |
| **Reed (UK)** | **Yes** — Jobseeker API | Optional regional connector for UK listings | UK market only; free developer key required. |
| **LinkedIn Jobs** | **No** (Partner-only; self-serve is Login/Share only) | Candidate-submitted job URL + pasted JD fallback (unless approved Enterprise Partner) | Search/aggregation API closed to general developers; scraping violates ToS. |
| **Indeed** | **No** (Legacy Publisher API retired) | Candidate-submitted job URL + pasted JD fallback (unless Indeed Partner Program approved) | Modern APIs restricted to certified ATS/enterprise sponsored-job partners. |
| **Naukri.com** | **No** (Enterprise Resdex/Recruiter only) | Candidate-submitted job URL + pasted JD fallback | No open public search API; aggressive anti-automation controls. |
| **Wellfound** | **No** (B2B ATS sync only) | Candidate-submitted job URL + pasted JD fallback | No public developer API for searching startup job listings. |
| **Internshala** | **No** | Candidate-submitted job URL + pasted JD fallback | No official public API or partner feed exists. |

**Architecture implication:** Build a pluggable `JobSourceConnector` interface (`GreenhouseConnector`, `LeverConnector`, `AshbyConnector`, `AdzunaConnector`, `ManualSubmissionConnector`) so adding authorized feeds never touches matching or UI logic. Always store original `source_url` and `source_name`.

---

## 3. Professional Platform Integration Feasibility Matrix

| Platform | Official API / OAuth? | Recommended Integration Strategy | Key Limitations |
|---|---|---|---|
| **GitHub** | **Yes** — REST + GraphQL API, OAuth 2.0 / GitHub Apps | **Phase 2 Priority #1:** Public repo analysis + optional OAuth for user-authorized scope | Respect API rate limits; never inspect private repos without explicit OAuth permission. |
| **Hugging Face** | **Yes** — Hub API & Bearer Tokens | **Phase 3:** Analyze public models, datasets, Spaces & model cards for AI/ML candidates | Respect individual repo licenses & free/paid rate limits. |
| **Kaggle** | **Yes** — Official Public API / OAuth 2.0 + PKCE | **Phase 3:** Read public notebooks, datasets & competition participation | Must observe dataset licenses and dynamic rate limits. |
| **Personal Portfolios & Tech Blogs** | **Public Web / RSS** | **Phase 2 Priority #2:** Candidate-submitted URLs fetched safely (SSRF-guarded, robots.txt respected, size/timeout capped) | Static/server-rendered pages only; never bypass login/anti-bot walls. |
| **LinkedIn Profile** | **Restricted** (OIDC Sign-In & basic identity self-serve only) | Allow candidate OAuth login / optional PDF resume-export upload from LinkedIn | Full experience/skills profile API requires formal LinkedIn partner approval. |
| **LeetCode** | **No** (No official public API or OAuth) | **Self-reported entry + optional verified link** (never reverse-engineer session cookies) | Unofficial endpoints violate ToS and break unpredictably. |

---

## 4. Expanded Database Architecture (Reusing Existing Models)

We **reuse** existing Slice 1.2 tables rather than duplicating data:
- `users` → add `account_role` column (`candidate`, `recruiter`, `admin` — default `'candidate'`, backward-compatible!)
- `candidate_profiles`, `profile_skills`, `profile_educations`, `profile_experiences`, `profile_projects`, `profile_certifications` → **reused directly** by Job Matching, Evidence Cross-Checking, and Candidate Intelligence Reports.

### New Tables Added by Future Phases (Zero Duplication)

| Phase / Slice | Table Name | Purpose & Key Relationships |
|---|---|---|
| **Slice 1.3** | `refresh_tokens` | Rotating hashed refresh tokens (`user_id` FK → `users.id` CASCADE). |
| **Slice 1.4** | `uploaded_documents` | Private validated PDF/DOCX metadata + extracted text (`user_id` FK). |
| **Slice 1.5–1.6** | `resumes`, `resume_versions`, `resume_analyses` | Mode A/B resumes, source-mapped diffs, compatibility estimates. |
| **Phase 2 (Job Discovery)** | `job_sources` | Registry of authorized sources (`greenhouse`, `lever`, `ashby`, `adzuna`, `manual`) with policy metadata & sync state. |
| **Phase 2 (Job Discovery)** | `job_listings` | Normalized discovered or submitted jobs (`source_id` FK, `external_id`, `UNIQUE(source_id, external_id)`, title, company, location, work_mode, salary min/max, deadline, `apply_url`, `last_synced_at`, `raw_description`). |
| **Phase 2 (Job Discovery)** | `job_requirements` | Structured AI extraction linked to `job_listings.id` (education, experience range, responsibilities, tools, `is_mandatory` flag). |
| **Phase 2 (Job Discovery)** | `job_skills` | Normalized required vs. preferred skills per job (`job_listing_id` FK, `normalized_name`, `requirement_type`: `mandatory` / `preferred`). |
| **Phase 2 (Job Discovery)** | `saved_jobs` | Candidate bookmarks (`user_id` FK, `job_listing_id` FK, `UNIQUE`). |
| **Phase 2 (Job Discovery)** | `job_matches` | Candidate ↔ Job comparison (`profile_id` FK, `job_listing_id` FK, matching/missing/weak skills, education/experience gaps, recommended learning/projects/certs, plain-English suitability rationale, `profile_snapshot_hash`). |
| **Phase 3 (Candidate Intel)** | `connected_accounts` | OAuth / authorized links (`profile_id` FK, `provider`: `github` / `huggingface` / `kaggle` / `portfolio` / `blog`, `external_username`, **encrypted token** if OAuth, `scopes`, `last_synced_at`, `status`). |
| **Phase 3 (Candidate Intel)** | `profile_evidence` | Atomic evidence records (`profile_id` FK, optional `skill_id` FK / `project_id` FK / `certification_id` FK, `source_type`, `source_url`, `claim_alignment`: `supported` / `partially_supported` / `insufficient_evidence` / `needs_clarification`, `fact_type`: `verified_fact` / `candidate_provided` / `ai_assessment`, `evidence_excerpt`, `last_checked_at`). |
| **Phase 3 (Candidate Intel)** | `repository_analyses` | GitHub/HF repo deep analysis (`connected_account_id` FK, `repo_full_name`, languages, structure, dependencies, tests present, README quality, plain-English summary, target-job relevance — **never ranked by stars/commits alone**). |
| **Phase 3 (Candidate Intel)** | `candidate_intelligence_reports` | Versioned report (`profile_id` FK, optional `job_listing_id` FK, `share_slug` nullable, `is_shared`, strengths, gaps, consistency matrix, areas for clarification, suggested technical interview questions, provenance metadata). |
| **Phase 4 (Two-Sided)** | `company_profiles` | Organization info for recruiters (`name`, `domain`, `verified_at`, `industry`, `size_band`). |
| **Phase 4 (Two-Sided)** | `recruiter_profiles` | Recruiter identity (`user_id` FK UNIQUE, `company_id` FK, `job_title`, `verification_status`). |
| **Phase 4 (Two-Sided)** | `candidate_consent_records` | Immutable consent audit log (`candidate_user_id` FK, `scope` JSONB e.g. repos/certs/contact/report, `granted_at`, `revoked_at`, `version`). |
| **Phase 4 (Two-Sided)** | `recruiter_access_grants` | Explicit time-bound share grants (`candidate_user_id` FK, `recruiter_user_id` FK / `company_id` FK, `report_id` FK, `allowed_sections` JSONB, `expires_at`, `revoked_at`). |

*(Note: The prompt mentioned `ProfessionalProfiles` — we intentionally **merge** that cleanly into existing `candidate_profiles` + `connected_accounts` so we avoid duplicate profile tables.)*

---

## 5. Privacy, Consent, Trust & Anti-Bias Guardrails

1. **Strict Evidence Classification:** Every Candidate Intelligence finding is tagged with:
   - `source_url` / `evidence_ref` + `last_checked_at`
   - `fact_type`: `verified_fact` | `candidate_provided` | `ai_assessment`
   - `claim_alignment`: `supported` | `partially_supported` | `insufficient_evidence` | `needs_clarification`
   - **Never** label a candidate dishonest when evidence is missing (private company work is normal!).
2. **No Protected/Sensitive Inference:** Prompts and schemas explicitly forbid inferring religion, caste, race, gender, political views, health, disability, age, or personal social media activity.
3. **Human-in-the-Loop Hiring:** Recruiter views display evidence-backed comparisons and interview questions — **never** an automated accept/reject decision or opaque black-box score.
4. **Explicit Candidate Consent:** Recruiters can only access reports, connected repos, or contact details when an active, non-expired `recruiter_access_grants` record exists (with candidate one-click revocation).
5. **Security on External URLs (SSRF Protection):** Fetching candidate-submitted portfolio/blog URLs blocks loopback/private IP ranges (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, `::1`), enforces strict timeouts and max response size, and checks `robots.txt`.

---

## 6. Official Updated Development Sequence

| Phase | Slice | Scope | Depends On |
|---|---|---|---|
| **Phase 1 (MVP Core)** | **1.1** ✅ | Foundation, FastAPI, React + Tailwind Design System | — |
| | **1.2** 🟡 | Async PostgreSQL 16 + Alembic + 7 Core Models *(pending local Postgres 16 install)* | 1.1 |
| | **1.3** ⏭️ | Authentication (Argon2id + JWT + rotating refresh) & Candidate Profile API + UI | 1.2 |
| | **1.4** | Private Document Upload & Parsing (`PyMuPDF` / `python-docx`) | 1.3 |
| | **1.5** | Module 1 Core: AI Job Requirement Guidance (Gemini structured JSON, mandatory vs optional) | 1.3 |
| | **1.6** | Smart Resume Builder (Mode A) + Playwright ATS-Friendly PDF Export | 1.3, 1.4 |
| | **1.7** | AI Resume Analyzer (HireProof Compatibility Estimate + semantic similarity) | 1.4, 1.5 |
| **Phase 2 (AI Intelligence & Discovery)** | **2.1** | Mode B Resume Customization (source-mapped diffs, zero fabrication) | 1.6, 1.7 |
| | **2.2** | AI Job Discovery Engine — Core Schema (`job_sources`, `job_listings`, `job_requirements`, `job_skills`, `saved_jobs`, `job_matches`) + **Greenhouse, Lever, Ashby & Manual URL Connectors** | 1.5 |
| | **2.3** | Adzuna API Connector (multi-country + salary/location discovery) & Candidate-Job Matching UI | 2.2 |
| | **2.4** | Rejection Email Analysis (quoted confirmed reasons vs. AI hypotheses) | 1.5 |
| **Phase 3 (Evidence & Candidate Intelligence)** | **3.1** | GitHub Intelligence (REST/GraphQL + optional OAuth, README/structure/tests/relevance analysis — never stars/commits alone) | 1.3 |
| | **3.2** | Safe Portfolio & Tech Blog Analyzer + Hugging Face & Kaggle Public Connectors | 3.1 |
| | **3.3** | Resume-to-Evidence Cross-Checker & Shareable **Candidate Intelligence Report** (incl. suggested technical interview questions) | 3.1, 3.2 |
| | **3.4** | Application Tracking System, Combined Rejection Intelligence & Pattern Detection | 2.4 |
| | **3.5** | Personalized AI Career Improvement Roadmap (weekly milestones) | 2.3, 3.3 |
| **Phase 4 (Two-Sided Platform)** | **4.1** | Recruiter & Company Accounts, RBAC & Candidate Consent / Access Grant Engine | 1.3, 3.3 |
| | **4.2** | Recruiter Dashboard: Job Requirement Management, Evidence-Based Candidate Comparison, Clarification Prompts & Interview Prep | 4.1 |
| **Phase 5 (Production)** | **5.1** | Security audit, SSRF/upload fuzzing, Redis + background worker queue, deployment (Vercel + Render + Managed Postgres), real-user testing | All |
