import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { AuthPage } from '@/pages/AuthPage'

function renderAuth(mode: 'login' | 'register', customFetch?: typeof fetch) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    customFetch ??
      (async () =>
        new Response(JSON.stringify({ error: { message: 'Missing' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <AuthPage mode={mode} />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('AuthPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders login form cleanly with password and email code tabs', () => {
    renderAuth('login')
    expect(screen.getByText(/Sign in to HireProof AI/i)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Password/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Email code/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument()
  })

  it('renders register form with role selection cards and Send email code button', () => {
    renderAuth('register')
    expect(screen.getByText(/Create your account/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /candidate/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /recruiter/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send email code/i })).toBeInTheDocument()
  })

  it('shows 6-box email code input, Verify email, Change email, and resend countdown after requesting code', async () => {
    renderAuth('register', async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/auth/register/otp/request')) {
        return new Response(
          JSON.stringify({
            message: 'A 6-digit verification code was sent to new@example.com.',
            expires_in_seconds: 300,
            resend_cooldown_seconds: 60,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ error: { message: 'Missing' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Aarav Sharma' } })
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'new@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StrongPassword123!' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Send email code/i }))

    expect(await screen.findByLabelText(/Digit 1 of 6/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Digit 6 of 6/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Verify email/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Change email/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Resend in 60s/i })).toBeDisabled()
  })

  it('shows clear configuration error on /register when email provider is unconfigured (503)', async () => {
    renderAuth('register', async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/auth/register/otp/request')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'email_provider_not_configured',
              message:
                'Email verification is currently unavailable because the email delivery service (Resend) is not configured on this server.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ error: { message: 'Missing' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Aarav Sharma' } })
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'new@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StrongPassword123!' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Send email code/i }))

    expect(await screen.findByText(/not configured on this server/i)).toBeInTheDocument()
    expect(screen.getByText(/cannot be bypassed/i)).toBeInTheDocument()
  })

  it('offers fallback to password sign-in when email code provider returns 503', async () => {
    renderAuth('login', async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/notify/auth/email-otp/request')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'email_provider_not_configured',
              message: 'Email OTP delivery is unavailable: email provider is not configured.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ error: { message: 'Missing' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    fireEvent.click(screen.getByRole('tab', { name: /Email code/i }))
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'user@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Send email code/i }))

    const fallbackBtn = await screen.findByRole('button', { name: /Use password sign-in instead/i })
    fireEvent.click(fallbackBtn)
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument()
  })
})
