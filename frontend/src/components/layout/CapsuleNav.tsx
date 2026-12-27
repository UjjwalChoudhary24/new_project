import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUp, Grid2x2, LogOut, Search } from 'lucide-react'
import { motion } from 'motion/react'
import type { NavGroup, NavItem } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
import { useSmoothScroll } from '@/components/layout/SmoothScrollProvider'

export interface CapsuleNavProps {
  /** 3–4 core items rendered directly in the floating bottom capsule */
  primaryItems: NavItem[]
  /** Full item list for Ctrl+K quick jump & fallback sheet */
  allItems: NavItem[]
  /** Optional grouped sections for the "Menu" sheet (used in Candidate workspace) */
  groups?: NavGroup[]
  /** Optional utility links pinned at bottom of the "Menu" sheet */
  utilityItems?: NavItem[]
  /** Optional accessible label */
  label?: string
}

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

/**
 * Floating clay capsule navigation dock pinned at the bottom center across desktop and mobile.
 * Uses GPU-composited shadow/opacity with a spring-gliding lavender active pill and no heavy blur repaint.
 */
export function CapsuleNav({
  primaryItems,
  allItems,
  groups,
  utilityItems,
  label = 'Primary navigation',
}: CapsuleNavProps) {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { scrollToTop } = useSmoothScroll()
  const [moreOpen, setMoreOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        setShowTop(window.scrollY > 420)
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const handleLogout = async () => {
    setMoreOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2 px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2">
        <nav
          aria-label={label}
          className={cn(
            'capsule-surface pointer-events-auto flex max-w-full items-center gap-1 rounded-pill border border-line/80 bg-surface p-1.5',
            'dark:border-white/12 dark:bg-surface',
          )}
        >
          {primaryItems.map((item) => {
            const Icon = item.icon
            const active = isRouteActive(pathname, item)
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                aria-label={item.label}
                className={cn(
                  'relative flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-pill px-2.5 text-[13px] font-extrabold transition-colors duration-150 sm:px-4 sm:text-[14px]',
                  'active:scale-95',
                  active ? 'text-clay-ink' : 'text-ink-muted hover:bg-subtle/80 hover:text-ink',
                )}
              >
                {active && (
                  <motion.span
                    layoutId={`capsule-active-${label}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-pill bg-clay-lavender shadow-clay-raised"
                  />
                )}
                <Icon className="relative z-10 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span
                  className={cn(
                    'relative z-10 max-w-[112px] truncate sm:max-w-none',
                    active ? 'inline' : 'hidden sm:inline',
                  )}
                >
                  {item.label}
                </span>
              </NavLink>
            )
          })}

          <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-line/90" />

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search pages (Ctrl+K)"
            title="Search (Ctrl+K)"
            className="hidden h-[44px] w-[44px] shrink-0 items-center justify-center rounded-pill text-ink-muted transition-all duration-150 hover:bg-subtle hover:text-ink active:scale-95 sm:inline-flex"
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open all pages menu"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-pill bg-clay-sun px-3 text-[13px] font-extrabold text-clay-ink shadow-clay-raised transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 sm:px-4 sm:text-[14px]"
          >
            <Grid2x2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Menu</span>
          </button>
        </nav>

        {showTop && (
          <button
            type="button"
            onClick={() => scrollToTop(false)}
            aria-label="Scroll to top"
            title="Back to top"
            className="capsule-surface pointer-events-auto hidden h-[52px] w-[52px] shrink-0 items-center justify-center rounded-pill border border-line/80 bg-surface text-ink transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 sm:inline-flex"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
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
                        const active = isRouteActive(pathname, item)
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setMoreOpen(false)}
                            className={cn(
                              'flex min-h-[44px] items-center gap-2.5 rounded-pill px-3 text-[14px] font-bold transition-colors',
                              active
                                ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                                : 'text-ink hover:bg-subtle',
                            )}
                          >
                            <Icon className="h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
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
                  const active = isRouteActive(pathname, item)
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        'flex min-h-[44px] items-center gap-2.5 rounded-pill px-3 text-[14px] font-bold transition-colors',
                        active
                          ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                          : 'text-ink hover:bg-subtle',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}

            <div className="space-y-2 border-t border-line pt-4">
              <p className="px-1 text-[13px] font-extrabold text-ink-muted">Headline font</p>
              <HeadlineFontPicker compact className="justify-start" />
            </div>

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
