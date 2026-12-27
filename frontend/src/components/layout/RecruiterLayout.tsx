import { Outlet } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import { RECRUITER_BOTTOM_NAV, RECRUITER_NAV_ITEMS } from '@/config/navigation'
import { CapsuleNav } from '@/components/layout/CapsuleNav'

/**
 * Full-bleed recruiter workspace with zero top header bar —
 * all navigation, brand, theme toggle, search, and menu controls live in the bottom capsule.
 */
export function RecruiterLayout() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-transparent text-ink" data-layout="recruiter">
      <main className="mx-auto w-full min-w-0 max-w-[1160px] flex-1 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-10">
        <Outlet />
      </main>

      <CapsuleNav
        brandTo="/recruiter/dashboard"
        brandLabel="OpportuneX Hiring home"
        brandIcon={Building2}
        brandTone="mint"
        primaryItems={RECRUITER_BOTTOM_NAV}
        allItems={RECRUITER_NAV_ITEMS}
        label="Recruiter capsule navigation"
      />
    </div>
  )
}
