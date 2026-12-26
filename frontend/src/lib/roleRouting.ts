import type { AccountRole } from '@/types/auth'

/**
 * Returns the canonical home dashboard path strictly from the backend-verified role.
 */
export function getDashboardPathForRole(role: AccountRole): string {
  switch (role) {
    case 'admin':
      return '/admin'
    case 'recruiter':
      return '/recruiter/dashboard'
    case 'candidate':
    default:
      return '/candidate/dashboard'
  }
}

export function getRoleLabel(role: AccountRole): string {
  switch (role) {
    case 'admin':
      return 'Administrator'
    case 'recruiter':
      return 'Recruiter'
    case 'candidate':
    default:
      return 'Candidate'
  }
}
