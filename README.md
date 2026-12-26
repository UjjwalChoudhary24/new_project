# HireProof AI

> **"Don't Just Build a Resume. Build a Job-Ready Profile."**

HireProof AI is a full-stack, two-sided AI Career & Resume Intelligence Platform built with **React + TypeScript + Tailwind CSS** on the frontend and **FastAPI + SQLAlchemy 2.0 Async + PostgreSQL 16** on the backend.

All **5 Phases** are built, tested, and ready for deployment.

---

## Implemented Modules

| Phase | Modules | Route / Key API |
|---|---|---|
| **Phase 1 (MVP)** | Foundation, Light/Dark SaaS UI, Async PostgreSQL 16 + Alembic `0001`–`0008`, Argon2id + JWT + Rotating Refresh Auth, Candidate Profile CRUD, Private PDF/DOCX Upload & Parsing (`PyMuPDF` + `python-docx`), AI Job Requirement Guidance (Gemini REST), Smart Resume Builder Mode A (ATS HTML + PDF export), AI Resume Analyzer, Live Dashboard | `/dashboard`, `/profile`, `/documents`, `/job-guidance`, `/resumes`, `/resume-analyzer` |
| **Phase 2** | Anti-Fabrication & Verbatim Quote-Verification Guardrails, Mode B Resume Customization (source-mapped diffs), AI Job Discovery Engine (Greenhouse, Lever, Ashby, Adzuna + manual URL fallback for LinkedIn/Indeed/Naukri/Wellfound/Internshala), Rejection Email Analysis | `/job-discovery`, `/rejections` |
| **Phase 3** | Skill Proof Engine (GitHub & Hugging Face official public APIs, SSRF-guarded links, README/tests/dependency analysis), Resume-to-Evidence Cross-Checker, Shareable Candidate Intelligence Reports, Application Tracking System & Rejection Pattern Detection, Weekly AI Career Roadmap | `/skill-proof`, `/applications`, `/roadmap` |
| **Phase 4** | Two-Sided Recruiter & Company Hub (RBAC `account_role='recruiter'`, explicit time-bound revocable candidate consent grants, section-scoped access, human-in-the-loop side-by-side comparison), JSON Data Export & Permanent Account Deletion | `/recruiter`, `/settings` |
| **Phase 5** | OWASP Security Headers Middleware, Production Secret Enforcement, Cloud Postgres URL Normalization, In-Memory Rate Limiting, Dockerfile, `docker-compose.yml`, `render.yaml`, `frontend/vercel.json` | `/api/v1/health`, `/api/v1/health/ready` |

See [docs/ROADMAP_AND_EXPANSION.md](docs/ROADMAP_AND_EXPANSION.md) for the official API feasibility matrix and privacy/trust guardrails.

---

## Local Quick Start (Windows)

### 1. Environment Variables
```powershell
Copy-Item d:\new_project\.env.example d:\new_project\.env
```
Add your `GEMINI_API_KEY` (and optional `ADZUNA_APP_ID` / `ADZUNA_APP_KEY`) inside `.env`. Never commit `.env`!

### 2. PostgreSQL 16 (Local Windows OR Docker)
- **Option A — Docker:** `docker compose up -d db`
- **Option B — Local Windows PostgreSQL 16:** Install from https://www.postgresql.org/download/windows/, then in `psql` run:
  ```sql
  CREATE USER hireproof WITH PASSWORD 'hireproof_dev_password';
  CREATE DATABASE hireproof_ai OWNER hireproof;
  ```
- **Apply all 8 Alembic migrations:**
  ```powershell
  cd d:\new_project\backend
  .\.venv\Scripts\alembic.exe upgrade head
  ```

### 3. Start Backend & Frontend
Terminal 1 (FastAPI API on port 8000):
```powershell
cd d:\new_project\backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
Terminal 2 (React + Vite on port 5173):
```powershell
cd d:\new_project\frontend
npm.cmd run dev
```

### 4. Run Automated Tests
```powershell
# Backend (pytest + ruff)
cd d:\new_project\backend
.\.venv\Scripts\pytest.exe
.\.venv\Scripts\ruff.exe check app tests alembic

# Frontend (vitest + production build)
cd d:\new_project\frontend
npm.cmd test
npm.cmd run build
```

---

## Production Deployment

- **Backend + Managed PostgreSQL 16 (Render):** Push repo to GitHub and deploy using [render.yaml](render.yaml). Set `GEMINI_API_KEY` and `CORS_ORIGINS` in the Render dashboard.
- **Frontend (Vercel):** Import the `frontend/` directory. [frontend/vercel.json](frontend/vercel.json) configures SPA routing and security headers. Set `VITE_API_BASE_URL=https://<your-render-api>/api/v1`.
- **Full-Stack Docker:** Run `docker compose up --build` (set `INSTALL_PLAYWRIGHT=true` build arg if you want Chromium Playwright PDF rendering in Python 3.12).
