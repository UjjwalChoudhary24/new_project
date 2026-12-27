import { Link, Outlet } from 'react-router-dom'
import {
  BRAND_ICON,
  CANDIDATE_BOTTOM_NAV,
  CANDIDATE_NAV_GROUPS,
  CANDIDATE_NAV_ITEMS,
  CANDIDATE_UTILITY_ITEMS,
} from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { CapsuleNav } from '@/components/layout/CapsuleNav'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function CandidateLayout() {
  const { user } = useAuth()
  const BrandIcon = BRAND_ICON

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink" data-layout="candidate">
      {/* Minimal open-sky top bar */}
      <header className="sticky top-0 z-30 border-b border-line/50 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between gap-3 px-4 md:px-6">
          <Link to="/candidate/dashboard" className="flex min-w-0 items-center gap-2.5 text-ink">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm bg-clay-sun text-clay-ink shadow-clay-raised">
              <BrandIcon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            </span>
            <span className="font-display truncate text-[20px] font-bold tracking-tight">
              OpportuneX
            </span>
          </Link>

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

      {/* Open centered canvas with room below for the floating capsule */}
      <main className="mx-auto w-full min-w-0 max-w-[1040px] flex-1 px-4 pb-32 pt-6 sm:px-6 sm:pt-8">
        <Outlet />
      </main>

      <CapsuleNav
        primaryItems={CANDIDATE_BOTTOM_NAV}
        allItems={CANDIDATE_NAV_ITEMS}
        groups={CANDIDATE_NAV_GROUPS}
        utilityItems={CANDIDATE_UTILITY_ITEMS}
        label="Candidate capsule navigation"
      />
    </div>
  )
}
