import { apiFetch, apiRequest } from '@/lib/api'
import type { CandidateProfile, TokenResponse, User } from '@/types/auth'

function authHeaders(accessToken: string | null): Record<string, string> {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
}

export const authApi = {
  requestRegistrationOtp: (email: string) =>
    apiRequest<{ message: string; expires_in_seconds: number; resend_cooldown_seconds: number }>(
      '/auth/register/otp/request',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
    ),

  verifyRegistrationOtp: (payload: {
    full_name: string
    email: string
    password: string
    account_role: 'candidate' | 'recruiter'
    otp_code: string
  }) =>
    apiRequest<TokenResponse>('/auth/register/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    full_name: string
    email: string
    password: string
    account_role: 'candidate' | 'recruiter'
    otp_code?: string
  }) =>
    apiRequest<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<TokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestLoginEmailOtp: (email: string) =>
    apiRequest<{ message: string }>('/notify/auth/email-otp/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  verifyLoginEmailOtp: (payload: { email: string; code: string }) =>
    apiRequest<TokenResponse>('/notify/auth/email-otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  refresh: () =>
    apiRequest<TokenResponse>('/auth/refresh', {
      method: 'POST',
    }),

  logout: () =>
    apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
    }),

  me: (accessToken: string) =>
    apiRequest<User>('/auth/me', {
      headers: authHeaders(accessToken),
    }),

  deleteMe: (accessToken: string) =>
    apiRequest<{ message: string }>('/auth/me', {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    }),
}

export const profileApi = {
  get: (token: string) =>
    apiRequest<CandidateProfile>('/profile', { headers: authHeaders(token) }),

  update: (
    token: string,
    payload: Partial<
      Pick<
        CandidateProfile,
        | 'headline'
        | 'summary'
        | 'experience_level'
        | 'target_roles'
        | 'location'
        | 'phone'
        | 'linkedin_url'
        | 'github_url'
        | 'portfolio_url'
      >
    >,
  ) =>
    apiRequest<CandidateProfile>('/profile', {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  addSkill: (token: string, payload: { name: string; category: string; proficiency?: string }) =>
    apiRequest('/profile/skills', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  deleteSkill: (token: string, id: string) =>
    apiFetch(`/profile/skills/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  addEducation: (
    token: string,
    payload: { institution: string; degree: string; field_of_study?: string },
  ) =>
    apiRequest('/profile/educations', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  deleteEducation: (token: string, id: string) =>
    apiFetch(`/profile/educations/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  addExperience: (
    token: string,
    payload: {
      experience_type: string
      company: string
      role_title: string
      technologies?: string[]
    },
  ) =>
    apiRequest('/profile/experiences', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  deleteExperience: (token: string, id: string) =>
    apiFetch(`/profile/experiences/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  addProject: (
    token: string,
    payload: { title: string; description?: string; tech_stack?: string[]; repo_url?: string },
  ) =>
    apiRequest('/profile/projects', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  deleteProject: (token: string, id: string) =>
    apiFetch(`/profile/projects/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  addCertification: (
    token: string,
    payload: { name: string; issuer?: string; credential_url?: string },
  ) =>
    apiRequest('/profile/certifications', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  deleteCertification: (token: string, id: string) =>
    apiFetch(`/profile/certifications/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),
}
