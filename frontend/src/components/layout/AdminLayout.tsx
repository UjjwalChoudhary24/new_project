import { Outlet } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { ADMIN_BOTTOM_NAV, ADMIN_NAV_ITEMS } from '@/config/navigation'
import { CapsuleNav } from '@/components/layout/CapsuleNav'

/**
 * Clean flat admin workspace with zero top header bar —
 * brand, navigation, search, theme toggle, and menu live in the bottom capsule.
 */
export function AdminLayout() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink" data-layout="admin">
      <main className="mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-10">
        <Outlet />
      </main>

      <CapsuleNav
        brandTo="/admin"
        brandLabel="OpportuneX Admin home"
        brandIcon={Shield}
        brandTone="sun"
        primaryItems={ADMIN_BOTTOM_NAV}
        allItems={ADMIN_NAV_ITEMS}
        label="Admin capsule navigation"
      />
    </div>
  )
}
