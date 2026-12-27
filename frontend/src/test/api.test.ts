import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiFetch, apiRequest, apiUrl, getApiBaseUrl } from '@/lib/api'
import { authApi } from '@/lib/authApi'

describe('Centralized API base URL integration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('defaults to /api/v1 for local Vite proxy when VITE_API_BASE_URL is unset', () => {
    vi.stubEnv('VITE_API_BASE_URL', '')
    expect(getApiBaseUrl()).toBe('/api/v1')
    expect(apiUrl('/auth/login')).toBe('/api/v1/auth/login')
    expect(apiUrl('/api/v1/admin/overview')).toBe('/api/v1/admin/overview')
  })

  it('targets VITE_API_BASE_URL without double /api/v1 or trailing slashes', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://backend.example.com/api/v1/')
    expect(getApiBaseUrl()).toBe('https://backend.example.com/api/v1')
    expect(apiUrl('/auth/login')).toBe('https://backend.example.com/api/v1/auth/login')
    expect(apiUrl('/api/v1/admin/overview')).toBe('https://backend.example.com/api/v1/admin/overview')
  })

  it('routes all auth & OTP requests to VITE_API_BASE_URL with credentials: include', async () => {
    const backendBase = 'https://api.hireproof-backend.example/api/v1'
    vi.stubEnv('VITE_API_BASE_URL', backendBase)

    const calledUrls: Array<{ url: string; credentials?: RequestCredentials }> = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      calledUrls.push({
        url: typeof input === 'string' ? input : input.toString(),
        credentials: init?.credentials,
      })
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    await authApi.requestRegistrationOtp('new@example.com')
    await authApi.verifyRegistrationOtp({
      full_name: 'Test User',
      email: 'new@example.com',
      password: 'StrongPassword123!',
      account_role: 'candidate',
      otp_code: '123456',
    })
    await authApi.requestLoginEmailOtp('new@example.com')
    await authApi.verifyLoginEmailOtp({ email: 'new@example.com', code: '123456' })
    await authApi.login({ email: 'new@example.com', password: 'StrongPassword123!' })
    await authApi.refresh()
    await authApi.logout()

    expect(calledUrls.map((c) => c.url)).toEqual([
      `${backendBase}/auth/register/otp/request`,
      `${backendBase}/auth/register/otp/verify`,
      `${backendBase}/notify/auth/email-otp/request`,
      `${backendBase}/notify/auth/email-otp/verify`,
      `${backendBase}/auth/login`,
      `${backendBase}/auth/refresh`,
      `${backendBase}/auth/logout`,
    ])
    expect(calledUrls.every((c) => c.credentials === 'include')).toBe(true)
  })

  it('apiFetch routes legacy /api/v1 paths through VITE_API_BASE_URL with credentials', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.hireproof-backend.example/api/v1')
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await apiFetch('/api/v1/applications', { headers: { Authorization: 'Bearer tok' } })
    expect(spy).toHaveBeenCalledWith(
      'https://api.hireproof-backend.example/api/v1/applications',
      expect.objectContaining({
        credentials: 'include',
        headers: { Authorization: 'Bearer tok' },
      }),
    )
  })

  it('apiRequest merges Authorization header without dropping Content-Type on JSON calls', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.hireproof-backend.example/api/v1')
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: '1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await apiRequest('/profile', { headers: { Authorization: 'Bearer jwt' } })
    expect(spy).toHaveBeenCalledWith(
      'https://api.hireproof-backend.example/api/v1/profile',
      expect.objectContaining({
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer jwt',
        },
      }),
    )
  })
})
