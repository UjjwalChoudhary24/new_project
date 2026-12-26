import { AdminLayout } from '@/components/layout/AdminLayout'
import { CandidateLayout } from '@/components/layout/CandidateLayout'
import { RecruiterLayout } from '@/components/layout/RecruiterLayout'
import { useAuth } from '@/context/AuthContext'

/**
 * Renders the authenticated user's own role-specific layout shell for shared Connect routes.
 */
export function ConnectRoleLayout() {
  const { user } = useAuth()
  if (user?.account_role === 'admin') return <AdminLayout />
  if (user?.account_role === 'recruiter') return <RecruiterLayout />
  return <CandidateLayout />
}
