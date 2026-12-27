import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Grid2x2, LogOut, Search } from 'lucide-react'
import type { NavGroup, NavItem } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { CommandPalette } from '@/components/layout/CommandPalette'

export interface CapsuleNavProps {
  /** 3–4 core items rendered directly in the floating bottom capsule */
  primaryItems: NavItem[]
  /** Full item list for Ctrl+K quick jump & fallback sheet */
  allItems: NavItem[]
  /** Optional grouped sections for the "More" sheet (used in Candidate workspace) */
  groups?: NavGroup[]
  /** Optional utility links pinned at bottom of the "More" sheet */
  utilityItems?: NavItem[]
  /** Optional accessible label */
  label?: string
}

/**
 * Floating clay capsule navigation dock pinned at the bottom center on both desktop and phone.
 * Keeps the entire canvas open and uncluttered while exposing every module via "More" or Ctrl+K.
 */
export function CapsuleNav({
  primaryItems,
  allItems,
  groups,
  utilityItems,
  label = 'Primary navigation',
}: CapsuleNavProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  const handleLogout = async () => {
    setMoreOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-2">
        <nav
          aria-label={label}
          className={cn(
            'pointer-events-auto flex max-w-full items-center gap-1 rounded-pill border border-white/60 bg-surface/90 p-1.5 backdrop-blur-xl',
            'shadow-[0_14px_34px_rgb(53_36_74/0.2),inset_0_2px_4px_rgb(255_255_255/0.7)]',
            'dark:border-white/10 dark:bg-surface/92 dark:shadow-[0_14px_36px_rgb(0_0_0/0.5),inset_0_1px_1px_rgb(255_255_255/0.1)]',
          )}
        >
          {primaryItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[46px] min-w-[56px] items-center justify-center gap-1.5 rounded-pill px-3 text-[13px] font-extrabold transition-all duration-200 sm:min-h-[44px] sm:px-4 sm:text-[14px]',
                    'hover:-translate-y-0.5 active:scale-95',
                    isActive
                      ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                      : 'text-ink-muted hover:bg-subtle hover:text-ink',
                  )
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="hidden truncate sm:inline">{item.label}</span>
                <span className="sr-only sm:hidden">{item.label}</span>
              </NavLink>
            )
          })}

          <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line/80" />

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search pages (Ctrl+K)"
            title="Search (Ctrl+K)"
            className="hidden h-[44px] w-[44px] shrink-0 items-center justify-center rounded-pill text-ink-muted transition-all duration-200 hover:-translate-y-0.5 hover:bg-subtle hover:text-ink active:scale-95 sm:inline-flex"
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open all pages menu"
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-pill bg-canvas/80 px-3.5 text-[13px] font-extrabold text-ink shadow-clay-soft transition-all duration-200 hover:-translate-y-0.5 hover:bg-subtle active:scale-95 sm:min-h-[44px] sm:px-4 sm:text-[14px]"
          >
            <Grid2x2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </nav>
      </div>

      {/* Puffy clay all-pages drawer dialog */}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[26px]">Where to next?</DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                setSearchOpen(true)
              }}
              className="flex min-h-[46px] w-full items-center gap-2.5 rounded-pill border border-edge bg-canvas/60 px-4 text-left text-[14px] font-bold text-ink-muted shadow-clay-pressed hover:text-ink"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">Quick search any page…</span>
              <kbd className="rounded-pill bg-surface px-2 py-0.5 text-[13px] font-bold text-ink-muted">
                Ctrl K
              </kbd>
            </button>

            {groups && groups.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {groups.map((group) => (
                  <div key={group.label} className="space-y-1.5">
                    <p className="px-2 text-[13px] font-extrabold text-ink-muted">
                      {group.label}
                    </p>
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setMoreOpen(false)}
                            className="flex min-h-[44px] items-center gap-2.5 rounded-pill px-3 text-[14px] font-bold text-ink transition-colors hover:bg-clay-lavender hover:text-clay-ink"
                          >
                            <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {allItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMoreOpen(false)}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-pill px-3 text-[14px] font-bold text-ink transition-colors hover:bg-clay-lavender hover:text-clay-ink"
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}

            {utilityItems && utilityItems.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                {utilityItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link key={item.to} to={item.to} onClick={() => setMoreOpen(false)}>
                      <Button variant="secondary" size="sm">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        {item.label}
                      </Button>
                    </Link>
                  )
                })}
              </div>
            )}

            {user && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-clay-md bg-canvas/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-extrabold text-ink">{user.full_name}</p>
                  <p className="truncate text-[13px] text-ink-muted">{user.email}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void handleLogout()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <CommandPalette items={allItems} open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  )
}
