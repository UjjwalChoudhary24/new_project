<div align="center">
  <img src="frontend/public/opportunex-logo.png" alt="OpportuneX Logo" width="160" />

  <h1>OpportuneX</h1>
  <p><strong>From Resume Claims to Career Proof.</strong></p>
  <p>
    An AI-powered, two-sided career intelligence and evidence-based recruitment platform built with
    <strong>React + TypeScript + Tailwind CSS</strong> and
    <strong>FastAPI + SQLAlchemy 2.0 Async + PostgreSQL 16</strong>.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Frontend-React_18_%2B_Vite_6-38bdf8?style=flat-square&logo=react&logoColor=white" alt="React 18 + Vite 6" />
    <img src="https://img.shields.io/badge/TypeScript-5.6-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.6" />
    <img src="https://img.shields.io/badge/Backend-FastAPI_%2B_SQLAlchemy_2.0-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Database-PostgreSQL_16-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
    <img src="https://img.shields.io/badge/Migrations-Alembic_(0001–0014)-6c7a92?style=flat-square" alt="Alembic Migrations" />
  </p>
</div>

---

## Overview

Traditional resumes summarize claims without showing real capability. **OpportuneX** connects structured candidate profiles, verifiable public evidence, transparent compatibility estimates, application tracking, networking, and consent-based recruiting inside one cohesive workspace.

### Core Principles
- **Evidence over buzzwords** — Claimed skills stay visually distinct from skills backed by public repositories, projects, or assessments.
- **Honesty by design** — Direct quotes from pasted rejection emails are strictly separated from AI-generated hypotheses. Compatibility estimates never claim to be an employer's internal ATS score.
- **Consent-first recruiting** — Recruiters only see candidate reports covered by explicit, time-bound, revocable sharing grants.
- **Human-in-the-loop** — MatchAI explains alignment and skill gaps to support decisions; it never automatically rejects candidates.

---

## Workspaces & Features

| Workspace | Highlights | Primary Routes |
|---|---|---|
| **Public Site** | Open-canvas Clay Path landing page, interactive sample job skill workbench, platform/feature guides, FAQs, team, pricing, legal docs, honest contact draft flow | `/`, `/features`, `/how-it-works`, `/evidence-passport`, `/matchai`, `/career-roadmap`, `/candidates`, `/recruiters`, `/team`, `/pricing`, `/faq`, `/contact` |
| **Candidate Hub** | Live dashboard with `ClayPath` progress stones, profile & completion ring, private PDF/DOCX document parsing, Skill Proof Engine (GitHub & Hugging Face public APIs), ATS-friendly Resume Builder (HTML/PDF export), Resume Analyzer, Job Discovery & Guidance, MatchAI & skill gap feedback, Application Kanban board, Rejection Insights, Weekly Career Roadmap, Sharing consent controls | `/candidate/*` |
| **Recruiter Hub** | Company profile & verification status, job postings with mandatory/preferred skill requirements, consented candidate discovery, MatchAI requirement tuning & feedback, side-by-side evidence comparison | `/recruiter/*` |
| **OpportuneX Connect** | Professional feed, follow people & companies, connection requests, direct messaging & interview invitations, notifications, blocking & abuse reporting | `/connect/*` |
| **Admin Console** | Platform KPIs, live system readiness (`GET /api/v1/health/ready`), Alembic revision & integration checks, official job board sync (Greenhouse/Lever/Ashby/Adzuna), user suspension/reactivation, company verification, job moderation, Connect moderation queue, email campaigns & audit logs | `/admin/*` |

---

## Design System & Themes

OpportuneX uses a custom **Clay Path** visual language built on Tailwind CSS custom properties (RGB channels with full `<alpha-value>` opacity support), rounded clay surfaces, floating bottom capsule navigation, smooth scrolling (Lenis), and WCAG AA verified contrast across three explicit themes plus system sync:

| Theme | Style | Palette |
|---|---|---|
| **Light** | Morning Sky | `#e4f1fb` canvas · `#ffffff` surface · `#4c3fd9` indigo accent |
| **Dark** | Midnight Slate & Aurora Cyan | `#0f172a` canvas · `#182236` surface · `#38bdf8` cyan accent |
| **Night** | Obsidian Warm & Sunset Amber | `#080a0f` canvas · `#11151e` surface · `#f5b971` warm amber accent |
| **System** | Automatic | Tracks `prefers-color-scheme` |

Users can also switch headline typography live between **Soft serif** (*Fraunces*), **Handmade** (*Shantell Sans*), and **Bubbly** (*Baloo 2*), persisted locally in the browser.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript 5.6, Vite 6, Tailwind CSS 3.4, React Router 6, TanStack Query 5, Radix UI (`dialog`, `tabs`, `tooltip`), Motion, Lenis, Lucide Icons, Fontsource (`Fraunces`, `Nunito`) |
| **Backend** | Python 3.11+, FastAPI, Pydantic v2, pydantic-settings, SQLAlchemy 2.0 Async (`asyncpg` + `psycopg`), Alembic, httpx, Jinja2 |
| **Parsing & PDF** | `PyMuPDF` (PDF extraction), `python-docx` (DOCX extraction), Playwright HTML-to-PDF rendering |
| **Security** | Argon2id password hashing, JWT access tokens + rotating HttpOnly refresh cookies, OTP email verification, RBAC isolation, OWASP security headers middleware, in-memory rate limiting, SSRF guards, Basic-Auth-locked API docs (`/docs`, `/redoc`, `/openapi.json`) |
| **Testing & Lint** | `pytest` + `pytest-asyncio` + `aiosqlite`, `ruff` (backend); `vitest` + React Testing Library + `jsdom` + `tsc -b` (frontend) |
| **Deployment** | Vercel (`frontend/vercel.json`), Render / Docker (`render.yaml`, `docker-compose.yml`, `backend/Dockerfile`), PostgreSQL 16 (local or managed Neon/Render) |

---

## Repository Structure

```text
.
├── backend/
│   ├── alembic/versions/       # Database migrations 0001–0014
│   ├── app/
│   │   ├── ai/                 # LLM client, guardrails, NLP utils, output schemas & prompts
│   │   ├── api/v1/             # FastAPI routers (auth, profile, resumes, matchai, connect, notify, admin...)
│   │   ├── core/               # Config, async DB, security, headers, rate limiting, logging
│   │   ├── models/             # SQLAlchemy 2.0 ORM models
│   │   ├── schemas/            # Pydantic request/response schemas
│   │   ├── services/           # Parsers, PDF generator, job/evidence connectors, notify worker
│   │   ├── templates/resumes/  # ATS HTML resume templates
│   │   └── main.py             # FastAPI app entrypoint & protected OpenAPI docs
│   ├── scripts/                # Admin bootstrap & password reset scripts
│   ├── tests/                  # 60 automated backend tests
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── public/                 # Web-optimized logo, mark, favicon & Apple touch icon
│   ├── src/
│   │   ├── components/         # Layout shells (CapsuleNav, PublicLayout), Radix & clay UI library
│   │   ├── config/             # Role-based navigation config
│   │   ├── context/            # AuthContext & ThemeContext (light / dark / night / system)
│   │   ├── lib/                # API fetch wrapper, auth helpers, queryClient, role routing
│   │   ├── pages/              # Public, Candidate, Recruiter, Connect & Admin pages
│   │   └── test/               # Vitest unit & integration tests
│   ├── index.html
│   ├── tailwind.config.ts
│   └── vercel.json
├── docs/
│   ├── brand/OpportuneX.png    # High-resolution master logo (1254×1254)
│   └── ROADMAP_AND_EXPANSION.md
├── scripts/                    # Windows PowerShell helper scripts
├── .env.example
├── docker-compose.yml
└── render.yaml
```

---

## Local Quick Start

### Prerequisites
- **Node.js** 18+ and `npm`
- **Python** 3.11+
- **PostgreSQL 16** (local install or Docker)

### 1. Configure Environment Variables
```powershell
Copy-Item .env.example .env
```
Update `.env` with your database URL, a strong `SECRET_KEY` (32+ chars in production), and optional provider keys (`GEMINI_API_KEY`, `ADZUNA_APP_ID`/`ADZUNA_APP_KEY`, SMTP/Resend email settings). Never commit `.env`.

### 2. Start PostgreSQL & Run Migrations
```powershell
# Optional: start PostgreSQL 16 via Docker
docker compose up -d db

# Apply all Alembic migrations (0001–0014)
cd backend
.\.venv\Scripts\alembic.exe upgrade head
```

### 3. Run Backend & Frontend
Terminal 1 — FastAPI API (`http://127.0.0.1:8000`):
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

Terminal 2 — React + Vite UI (`http://localhost:5173`):
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

*(Optional)* Bootstrap an admin user:
```powershell
.\scripts\create_admin.ps1
```

---

## Environment Variables

See [`.env.example`](.env.example) for the complete annotated template. Key groups:

| Variable(s) | Purpose |
|---|---|
| `DATABASE_URL` | Async PostgreSQL connection string (`postgresql+asyncpg://...`; `postgres://` / `postgresql://` URLs are normalized automatically) |
| `SECRET_KEY` | Signing secret for JWT tokens (enforced ≥ 32 chars when `ENVIRONMENT=production`) |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `DOCS_AUTH_ENABLED`, `DOCS_USERNAME`, `DOCS_PASSWORD` | Locks `/docs`, `/redoc`, and `/openapi.json` via HTTP Basic Auth (fails closed when unset) |
| `LLM_PROVIDER`, `LLM_MODEL`, `GEMINI_API_KEY` | AI provider configuration for job guidance, analysis, rejections, and roadmaps |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY` | Optional official Adzuna job discovery API |
| `EMAIL_PROVIDER`, `SMTP_*` / `RESEND_API_KEY` | Optional OTP verification, transactional notifications, and opted-in campaigns |
| `VITE_API_BASE_URL` | Frontend API base URL (e.g., `https://<your-api>/api/v1`) |

---

## Testing, Linting & Builds

```powershell
# Backend lint & tests (60 tests)
cd backend
.\.venv\Scripts\ruff.exe check app tests alembic
.\.venv\Scripts\pytest.exe

# Frontend tests (25 tests) & production build
cd frontend
npm.cmd test
npm.cmd run build
```

Health endpoints for uptime monitoring:
- `GET /api/v1/health` — liveness check
- `GET /api/v1/health/ready` — database, AI provider, and PDF engine readiness

---

## Deployment

- **Frontend (Vercel):** Configured via [`frontend/vercel.json`](frontend/vercel.json) with SPA rewrites, `/api/*` proxy rules, and security headers. Set `VITE_API_BASE_URL` in your Vercel project settings if targeting a standalone API host.
- **Backend + Database (Render):** Deploy using [`render.yaml`](render.yaml) (Docker runtime from `backend/Dockerfile` + managed PostgreSQL 16). Set `GEMINI_API_KEY` and `CORS_ORIGINS` in the Render dashboard.
- **Full-Stack Docker:**
  ```powershell
  docker compose up --build
  ```

---

## Security & Responsible AI Notes
- Passwords hashed with **Argon2id**; refresh tokens stored and rotated securely via HttpOnly cookies.
- Full account **JSON data export** and **permanent account deletion** (with typed `DELETE` confirmation) live in Settings.
- All candidate evidence integrations use official public APIs with SSRF validation; private repositories are never accessed.
- API documentation endpoints fail closed unless `DOCS_PASSWORD` is configured.

---

## Team

Built by the **OpportuneX** founding team:
- **Ujjwal Kumar** — Co-Founder & Product Development
- **Amit Kumar Prasad** — Co-Founder & Development
- **Chandrashekhar Ahirwar** — Co-Founder & Development

See [`docs/ROADMAP_AND_EXPANSION.md`](docs/ROADMAP_AND_EXPANSION.md) for the API feasibility matrix and platform expansion plan.
