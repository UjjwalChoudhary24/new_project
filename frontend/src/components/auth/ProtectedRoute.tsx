import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { getDashboardPathForRole, getRoleLabel } from '@/lib/roleRouting'
import type { AccountRole } from '@/types/auth'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'

interface ProtectedRouteProps {
  allowedRoles: AccountRole[]
  children: ReactNode
}

/**
 * Prevents dashboard flicker while auth is restoring, redirects unauthenticated
 * visitors to /login, and renders an explicit 403 view if the verified backend role
 * does not match the requested dashboard area.
 */
export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, accessToken, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div
        className="flex min-h-[100dvh] items-center justify-center bg-canvas p-6"
        role="status"
        aria-label="Verifying session"
      >
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  if (!user || !accessToken) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!allowedRoles.includes(user.account_role)) {
    const homePath = getDashboardPathForRole(user.account_role)
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-canvas p-4 text-ink">
        <Card className="w-full max-w-md border-status-err/30">
          <CardContent className="space-y-4 p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-status-errSoft text-status-err">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-ink">403 — Access Denied</h1>
              <p className="text-sm text-ink-muted">
                Your account is signed in as{' '}
                <span className="font-medium text-ink">{getRoleLabel(user.account_role)}</span> and
                does not have permission to view this dashboard area.
              </p>
            </div>
            <Link to={homePath} className="inline-block">
              <Button size="sm">Go to My {getRoleLabel(user.account_role)} Dashboard</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return <>{children}</>
}

/**
 * Redirects authenticated users to their role-specific dashboard (and guests to /login).
 */
export function RoleHomeRedirect() {
  const { user, accessToken, isLoading } = useAuth()
  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-canvas p-6">
        <Skeleton className="h-24 w-full max-w-md rounded-xl" />
      </div>
    )
  }
  if (!user || !accessToken) return <Navigate to="/login" replace />
  return <Navigate to={getDashboardPathForRole(user.account_role)} replace />
}
