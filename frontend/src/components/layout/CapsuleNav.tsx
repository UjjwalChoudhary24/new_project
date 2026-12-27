import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUp, Grid2x2, LogOut, Moon, MoonStar, Search, Sun, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { NavGroup, NavItem } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { getNextTheme, useTheme } from '@/context/ThemeContext'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
import { useSmoothScroll } from '@/components/layout/SmoothScrollProvider'

export interface CapsuleNavProps {
  /** Brand icon link pinned inside the left edge of the floating capsule */
  brandTo: string
  brandLabel: string
  brandIcon: LucideIcon
  brandTone?: 'sun' | 'mint'
  /** 3–4 core items rendered directly in the floating bottom capsule */
  primaryItems: NavItem[]
  /** Full item list for Ctrl+K quick jump & fallback sheet */
  allItems: NavItem[]
  /** Optional grouped sections for the "Menu" sheet */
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
 * Single floating clay capsule dock pinned at the bottom center.
 * Houses the brand mark, primary links, search, theme toggle, and all-pages menu
 * so zero top header bar is needed anywhere in the app.
 */
export function CapsuleNav({
  brandTo,
  brandLabel,
  brandIcon: BrandIcon,
  brandTone = 'sun',
  primaryItems,
  allItems,
  groups,
  utilityItems,
  label = 'Primary navigation',
}: CapsuleNavProps) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme, setPreference } = useTheme()
  const nextTheme = getNextTheme(theme)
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
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2 px-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2">
        <nav
          aria-label={label}
          className={cn(
            'capsule-surface pointer-events-auto flex max-w-full items-center gap-1 rounded-pill border border-line/80 bg-surface p-1.5',
            'dark:border-white/[0.12] dark:bg-surface',
          )}
        >
          {/* Brand home mark */}
          <Link
            to={brandTo}
            aria-label={brandLabel}
            title={brandLabel}
            className={cn(
              'flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-pill bg-[#F9F3F1] shadow-clay-raised transition-transform duration-150 hover:-translate-y-0.5 active:scale-95',
              brandTone === 'mint' && 'ring-2 ring-clay-mint',
            )}
          >
            {brandTone === 'sun' ? (
              <img
                src="/opportunex-mark.png"
                alt=""
                className="h-full w-full object-cover"
                width={42}
                height={42}
              />
            ) : (
              <BrandIcon className="h-[18px] w-[18px] stroke-[2.5] text-[#1f2440]" aria-hidden="true" />
            )}
          </Link>

          <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-line/85" />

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
                  'relative flex min-h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-pill px-2.5 text-[13px] font-extrabold transition-colors duration-150 sm:min-h-[44px] sm:px-3.5 sm:text-[14px]',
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
                <Icon className="relative z-10 h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span
                  className={cn(
                    'relative z-10 max-w-[96px] truncate sm:max-w-none',
                    active ? 'inline' : 'hidden md:inline',
                  )}
                >
                  {item.label}
                </span>
              </NavLink>
            )
          })}

          <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-line/85" />

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search pages (Ctrl+K)"
            title="Search (Ctrl+K)"
            className="hidden h-[42px] w-[42px] shrink-0 items-center justify-center rounded-pill text-ink-muted transition-colors duration-150 hover:bg-subtle hover:text-ink active:scale-95 sm:inline-flex"
          >
            <Search className="h-[17px] w-[17px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${nextTheme} mode`}
            title={`Current: ${theme} · Switch to ${nextTheme} mode`}
            className="hidden h-[42px] w-[42px] shrink-0 items-center justify-center rounded-pill text-ink-muted transition-colors duration-150 hover:bg-subtle hover:text-ink active:scale-95 sm:inline-flex"
          >
            {theme === 'light' && <Moon className="h-[17px] w-[17px]" aria-hidden="true" />}
            {theme === 'dark' && <MoonStar className="h-[17px] w-[17px]" aria-hidden="true" />}
            {theme === 'night' && <Sun className="h-[17px] w-[17px]" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open all pages menu"
            className="flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center gap-1.5 rounded-pill bg-clay-sun px-3 text-[13px] font-extrabold text-clay-ink shadow-clay-raised transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 sm:min-h-[44px] sm:px-4 sm:text-[14px]"
          >
            <Grid2x2 className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Menu</span>
          </button>
        </nav>

        {showTop && (
          <button
            type="button"
            onClick={() => scrollToTop(false)}
            aria-label="Scroll to top"
            title="Back to top"
            className="capsule-surface pointer-events-auto hidden h-[50px] w-[50px] shrink-0 items-center justify-center rounded-pill border border-line/80 bg-surface text-ink transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 sm:inline-flex"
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false)
                  setSearchOpen(true)
                }}
                className="flex min-h-[46px] flex-1 items-center gap-2.5 rounded-pill border border-edge bg-canvas/60 px-4 text-left text-[14px] font-bold text-ink-muted shadow-clay-pressed hover:text-ink"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate">Quick search any page…</span>
                <kbd className="hidden rounded-pill bg-surface px-2 py-0.5 text-[13px] font-bold text-ink-muted sm:inline">
                  Ctrl K
                </kbd>
              </button>
              <div role="group" aria-label="Theme mode" className="inline-flex shrink-0 items-center gap-1 rounded-pill border border-line bg-canvas/70 p-1">
                {(['light', 'dark', 'night'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={theme === m}
                    aria-label={`${m} mode`}
                    title={`${m[0].toUpperCase()}${m.slice(1)} mode`}
                    onClick={() => setPreference(m)}
                    className={cn(
                      'inline-flex h-9 w-9 items-center justify-center rounded-pill transition-colors',
                      theme === m ? 'bg-clay-lavender text-clay-ink shadow-clay-raised' : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    {m === 'light' && <Sun className="h-4 w-4" aria-hidden="true" />}
                    {m === 'dark' && <Moon className="h-4 w-4" aria-hidden="true" />}
                    {m === 'night' && <MoonStar className="h-4 w-4" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>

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
