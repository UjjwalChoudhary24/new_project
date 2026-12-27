import { Link, Outlet } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import { RECRUITER_BOTTOM_NAV, RECRUITER_NAV_ITEMS } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { CapsuleNav } from '@/components/layout/CapsuleNav'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function RecruiterLayout() {
  const { user } = useAuth()

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink" data-layout="recruiter">
      <header className="sticky top-0 z-30 border-b border-line/50 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-3 px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link to="/recruiter/dashboard" className="flex min-w-0 items-center gap-2.5 text-ink">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm bg-clay-mint text-clay-ink shadow-clay-raised">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display truncate text-[20px] font-bold tracking-tight">
                OpportuneX Hiring
              </span>
            </Link>
            <Badge tone="ok" className="hidden md:inline-flex">
              Recruiter
            </Badge>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {user && (
              <span className="hidden max-w-[160px] truncate rounded-pill bg-surface/80 px-3.5 py-1.5 text-[13px] font-bold text-ink shadow-clay-soft sm:inline-block">
                {user.full_name}
              </span>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-[1160px] flex-1 px-4 pb-32 pt-6 sm:px-6 sm:pt-8">
        <Outlet />
      </main>

      <CapsuleNav
        primaryItems={RECRUITER_BOTTOM_NAV}
        allItems={RECRUITER_NAV_ITEMS}
        label="Recruiter capsule navigation"
      />
    </div>
  )
}
