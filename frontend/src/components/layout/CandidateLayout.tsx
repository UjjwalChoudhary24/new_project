import { Outlet } from 'react-router-dom'
import {
  BRAND_ICON,
  CANDIDATE_BOTTOM_NAV,
  CANDIDATE_NAV_GROUPS,
  CANDIDATE_NAV_ITEMS,
  CANDIDATE_UTILITY_ITEMS,
} from '@/config/navigation'
import { CapsuleNav } from '@/components/layout/CapsuleNav'

/**
 * Full-bleed open-sky candidate workspace with zero top header bar —
 * brand, navigation, theme toggle, search, and account controls live in the bottom capsule.
 */
export function CandidateLayout() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-transparent text-ink" data-layout="candidate">
      <main className="mx-auto w-full min-w-0 max-w-[1040px] flex-1 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-10">
        <Outlet />
      </main>

      <CapsuleNav
        brandTo="/candidate/dashboard"
        brandLabel="OpportuneX home"
        brandIcon={BRAND_ICON}
        brandTone="sun"
        primaryItems={CANDIDATE_BOTTOM_NAV}
        allItems={CANDIDATE_NAV_ITEMS}
        groups={CANDIDATE_NAV_GROUPS}
        utilityItems={CANDIDATE_UTILITY_ITEMS}
        label="Candidate capsule navigation"
      />
    </div>
  )
}
