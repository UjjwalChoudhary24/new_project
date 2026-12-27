import { Link, Outlet } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { ADMIN_BOTTOM_NAV, ADMIN_NAV_ITEMS } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { ApiStatusPill } from '@/components/layout/ApiStatusPill'
import { CapsuleNav } from '@/components/layout/CapsuleNav'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function AdminLayout() {
  const { user } = useAuth()

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink" data-layout="admin">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link to="/admin" className="flex min-w-0 items-center gap-2.5 text-ink">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm bg-clay-sun text-clay-ink">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display truncate text-[20px] font-bold tracking-tight">
                OpportuneX Admin
              </span>
            </Link>
            <Badge tone="warn" className="hidden md:inline-flex">
              Console
            </Badge>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ApiStatusPill />
            {user && (
              <span className="hidden max-w-[140px] truncate text-[13px] font-bold text-ink-muted sm:inline">
                {user.full_name}
              </span>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-4 pb-32 pt-6 sm:px-6 sm:pt-8">
        <Outlet />
      </main>

      <CapsuleNav
        primaryItems={ADMIN_BOTTOM_NAV}
        allItems={ADMIN_NAV_ITEMS}
        label="Admin capsule navigation"
      />
    </div>
  )
}
