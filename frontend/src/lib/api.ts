import type { ApiErrorPayload, HealthResponse, ReadinessResponse } from '@/types/system'

/**
 * Resolve the configured backend API base URL.
 * - Production (Vercel): set `VITE_API_BASE_URL=https://<backend-domain>/api/v1`.
 * - Local dev: defaults to `/api/v1`, which Vite proxies to `http://127.0.0.1:8000`.
 */
export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim()
  if (!configured) return '/api/v1'
  return configured.replace(/\/+$/, '')
}

/**
 * Build an absolute or proxy-relative API URL against `getApiBaseUrl()`.
 * Safely normalizes paths that already start with `/api/v1` to avoid duplication.
 */
export function apiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  const base = getApiBaseUrl()
  const trimmed = path.startsWith('/api/v1') ? path.slice('/api/v1'.length) : path
  return `${base}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`
}

export class ApiClientError extends Error {
  status: number
  code: string

  constructor(message: string, status: number, code = 'api_error') {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
  }
}

/**
 * Centralized fetch wrapper that always targets `VITE_API_BASE_URL` (or local `/api/v1` proxy)
 * and includes credentials for HttpOnly refresh-token cookies.
 */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return await fetch(apiUrl(path), {
    credentials: 'include',
    ...init,
  })
}

/**
 * Lightweight typed fetch wrapper for HireProof AI REST APIs.
 * Automatically handles JSON parsing, credentials, headers, and backend error envelopes.
 */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData
  const headers: Record<string, string> = isFormData ? {} : { 'Content-Type': 'application/json' }
  if (init?.headers) {
    Object.assign(headers, init.headers)
  }

  const response = await apiFetch(path, {
    ...init,
    headers,
  })

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    let code = 'api_error'
    try {
      const payload = (await response.json()) as ApiErrorPayload
      if (payload.error?.message) message = payload.error.message
      if (payload.error?.code) code = payload.error.code
    } catch {
      // Response body was not JSON
    }
    throw new ApiClientError(message, response.status, code)
  }

  return (await response.json()) as T
}

export const systemApi = {
  getHealth: () => apiRequest<HealthResponse>('/health'),
  /**
   * Readiness returns HTTP 503 when PostgreSQL is unreachable, WITH a valid JSON
   * status payload — so we parse the payload directly instead of throwing.
   */
  getReadiness: async (): Promise<ReadinessResponse> => {
    const response = await apiFetch('/health/ready')
    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      throw new ApiClientError('Backend API is unreachable.', response.status || 503)
    }
    return (await response.json()) as ReadinessResponse
  },
}
