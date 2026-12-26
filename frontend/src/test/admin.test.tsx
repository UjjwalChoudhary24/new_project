import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { AdminPage } from '@/pages/AdminPage'

function renderAdminWithRefresh(user: {
  id: string
  email: string
  full_name: string
  account_role: 'candidate' | 'recruiter' | 'admin'
  is_active: boolean
}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString()
    if (url.includes('/api/v1/auth/refresh')) {
      return new Response(
        JSON.stringify({ access_token: 'tok-123', expires_in: 900, user }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (url.includes('/api/v1/admin/overview')) {
      return new Response(
        JSON.stringify({
          users: { total: 4, candidates: 2, recruiters: 1, admins: 1, active: 4, suspended: 0 },
          activity: { companies: 1, job_listings: 2 },
          system_health: {
            database: { status: 'ok', detail: 'PostgreSQL ready' },
            ai_provider: { status: 'configured', detail: 'gemini' },
            pdf_engine: { status: 'ok', detail: 'pymupdf_story fallback' },
            environment: 'development',
          },
          integrations: [{ name: 'Google Gemini API', status: 'configured' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <AdminPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('AdminPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('denies access to non-admin candidate accounts', async () => {
    renderAdminWithRefresh({
      id: 'u1',
      email: 'cand@example.com',
      full_name: 'Candidate User',
      account_role: 'candidate',
      is_active: true,
    })

    expect(await screen.findByText(/Access Denied \(403\)/i)).toBeInTheDocument()
  })

  it('renders platform overview for admin accounts', async () => {
    renderAdminWithRefresh({
      id: 'a1',
      email: 'owner@hireproof.ai',
      full_name: 'Owner',
      account_role: 'admin',
      is_active: true,
    })

    expect(await screen.findByText(/Admin Dashboard/i)).toBeInTheDocument()
    expect(await screen.findByText(/Platform Activity/i)).toBeInTheDocument()
  })
})
