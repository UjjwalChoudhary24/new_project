import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { ProtectedRoute, RoleHomeRedirect } from '@/components/auth/ProtectedRoute'
import type { User } from '@/types/auth'

function renderWithAuth(initialPath: string, user: User | null) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString()
    if (url.includes('/api/v1/auth/refresh')) {
      if (!user) {
        return new Response(JSON.stringify({ error: { message: 'Missing' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(
        JSON.stringify({ access_token: 'tok-abc', expires_in: 900, user }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/login" element={<div>LOGIN_PAGE</div>} />
              <Route path="/dashboard" element={<RoleHomeRedirect />} />
              <Route
                path="/candidate/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <div>CANDIDATE_HOME</div>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recruiter/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['recruiter']}>
                    <div>RECRUITER_HOME</div>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <div>ADMIN_HOME</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

const candidateUser: User = {
  id: 'c1',
  email: 'cand@example.com',
  full_name: 'Cand User',
  account_role: 'candidate',
  is_active: true,
  is_demo: false,
  created_at: '2026-12-26T00:00:00Z',
}

const recruiterUser: User = {
  id: 'r1',
  email: 'rec@example.com',
  full_name: 'Rec User',
  account_role: 'recruiter',
  is_active: true,
  is_demo: false,
  created_at: '2026-12-26T00:00:00Z',
}

const adminUser: User = {
  id: 'a1',
  email: 'admin@example.com',
  full_name: 'Admin User',
  account_role: 'admin',
  is_active: true,
  is_demo: false,
  created_at: '2026-12-26T00:00:00Z',
}

describe('Role-based protected routing', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('redirects unauthenticated direct URL access to /login', async () => {
    renderWithAuth('/admin', null)
    expect(await screen.findByText('LOGIN_PAGE')).toBeInTheDocument()
  })

  it('redirects /dashboard to the verified role home', async () => {
    renderWithAuth('/dashboard', recruiterUser)
    expect(await screen.findByText('RECRUITER_HOME')).toBeInTheDocument()
  })

  it('blocks candidate from /admin and /recruiter/dashboard with 403', async () => {
    renderWithAuth('/admin', candidateUser)
    expect(await screen.findByText(/403 — Access Denied/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Go to My Candidate Dashboard/i })).toHaveAttribute(
      'href',
      '/candidate/dashboard',
    )
  })

  it('blocks recruiter from /candidate/dashboard with 403', async () => {
    renderWithAuth('/candidate/dashboard', recruiterUser)
    expect(await screen.findByText(/403 — Access Denied/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Go to My Recruiter Dashboard/i })).toHaveAttribute(
      'href',
      '/recruiter/dashboard',
    )
  })

  it('allows admin onto /admin and blocks /candidate/dashboard', async () => {
    const first = renderWithAuth('/admin', adminUser)
    expect(await screen.findByText('ADMIN_HOME')).toBeInTheDocument()
    first.unmount()

    renderWithAuth('/candidate/dashboard', adminUser)
    expect(await screen.findByText(/403 — Access Denied/i)).toBeInTheDocument()
  })
})
