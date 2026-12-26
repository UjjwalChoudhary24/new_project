import type { ApiErrorPayload, HealthResponse, ReadinessResponse } from '@/types/system'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1'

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
 * Lightweight typed fetch wrapper for HireProof AI REST APIs.
 * Automatically handles JSON parsing and backend error envelopes.
 */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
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
    const response = await fetch(`${API_BASE_URL}/health/ready`, {
      credentials: 'include',
    })
    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      throw new ApiClientError('Backend API is unreachable.', response.status || 503)
    }
    return (await response.json()) as ReadinessResponse
  },
}
