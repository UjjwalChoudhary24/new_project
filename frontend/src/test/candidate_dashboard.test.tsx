import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { DashboardPage } from '@/pages/DashboardPage'

describe('Candidate DashboardPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders career-focused metrics without technical or developer details', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/v1/auth/refresh')) {
        return new Response(
          JSON.stringify({
            access_token: 'cand-tok',
            expires_in: 900,
            user: {
              id: 'u1',
              email: 'aarav@example.com',
              full_name: 'Aarav Sharma',
              account_role: 'candidate',
              is_active: true,
              is_demo: false,
              created_at: '2026-12-26T00:00:00Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/api/v1/dashboard/summary')) {
        return new Response(
          JSON.stringify({
            profile_completion: 75,
            skills_count: 3,
            projects_count: 1,
            documents_count: 1,
            target_jobs_count: 2,
            guidance_reports_count: 2,
            resumes_count: 1,
            analyses_count: 1,
            latest_compatibility_estimate: 82,
            target_roles: ['Backend Engineer'],
            applications_count: 4,
            application_status_counts: { applied: 2, interview: 1, rejected: 1 },
            existing_skills: [{ name: 'Python', proof_status: 'claimed' }],
            missing_skills: ['Docker'],
            profile_suggestions: ['Add a relevant certification if you hold any.'],
            recent_jobs: [
              {
                id: 'j1',
                title: 'Junior Python Engineer',
                company_name: 'Acme',
                location: 'Remote',
                work_mode: 'remote',
                apply_url: 'https://example.com/job',
              },
            ],
            roadmaps_count: 1,
            active_roadmap_progress: 40,
            skill_proof_accounts_count: 1,
            intelligence_reports_count: 0,
            recent_activity: [
              {
                type: 'resume',
                title: 'Updated resume: Backend SWE',
                timestamp: '2026-12-26T10:00:00Z',
                href: '/candidate/resumes',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({}), { status: 200 })
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <DashboardPage />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText(/Hi Aarav Sharma, one step today/i)).toBeInTheDocument()
    expect(screen.getByText('Junior Python Engineer')).toBeInTheDocument()
    expect(screen.getByText('Docker')).toBeInTheDocument()
    expect(screen.getByText('Updated resume: Backend SWE')).toBeInTheDocument()

    // Ensure zero developer/admin technical widgets leak into candidate view.
    expect(screen.queryByText(/Slice 1\.1/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Phase 1 \(MVP\) Modules/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/PostgreSQL/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/LLM Provider/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/PDF Engine/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\/api\/v1\/health\/ready/i)).not.toBeInTheDocument()
  })
})
