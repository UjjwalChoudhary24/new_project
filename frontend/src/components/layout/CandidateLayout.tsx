import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react'
import {
  BRAND_ICON,
  CANDIDATE_BOTTOM_NAV,
  CANDIDATE_NAV_GROUPS,
  CANDIDATE_NAV_ITEMS,
  CANDIDATE_UTILITY_ITEMS,
} from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function CandidateLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const BrandIcon = BRAND_ICON

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileOpen])

  const handleLogout = async () => {
    setMobileOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-line/70 px-4">
        <Link
          to="/candidate/dashboard"
          className="flex items-center gap-2.5 overflow-hidden text-ink"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm bg-clay-sun text-clay-ink shadow-clay-raised">
            <BrandIcon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </span>
          {(!collapsed || isMobile) && (
            <span className="font-display truncate text-[18px] font-bold tracking-tight">
              OpportuneX
            </span>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="flex h-11 w-11 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-subtle hover:text-ink"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-clay-sm p-1.5 text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav
        className="flex-1 space-y-4 overflow-y-auto px-3 py-3"
        aria-label="Candidate navigation"
      >
        {CANDIDATE_NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {(!collapsed || isMobile) && (
              <p className="px-2.5 pb-1 text-[13px] font-semibold text-ink-faint">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => isMobile && setMobileOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group flex min-h-[42px] items-center gap-2.5 rounded-pill px-3 py-2 text-[14px] font-bold transition-all sm:min-h-[38px]',
                      isActive
                        ? 'bg-clay-lavender text-clay-ink shadow-clay-soft'
                        : 'text-ink-muted hover:bg-subtle hover:text-ink',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {(!collapsed || isMobile) && (
                    <span className="flex-1 truncate">{item.label}</span>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line/70 p-3 safe-pb">
        {CANDIDATE_UTILITY_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[40px] items-center gap-2.5 rounded-clay-sm px-2.5 py-2 text-[13px] font-semibold transition-colors sm:min-h-[36px]',
                  isActive
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-muted hover:bg-subtle hover:text-ink',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          )
        })}

        {(!collapsed || isMobile) && user && (
          <div className="mt-2 space-y-2 rounded-clay-sm bg-canvas/80 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{user.full_name}</p>
              <p className="truncate text-[13px] text-ink-muted">{user.email}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex min-h-[100dvh] bg-canvas text-ink" data-layout="candidate">
      <aside
        className={cn(
          'hidden shrink-0 border-r border-line/70 bg-surface transition-[width] duration-200 md:block',
          collapsed ? 'w-[68px]' : 'w-64',
        )}
      >
        <div className="sticky top-0 h-[100dvh]">{sidebarContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Candidate mobile menu"
        >
          <div
            className="fixed inset-0 bg-ink/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[min(18rem,86vw)] border-r border-line bg-surface shadow-clay-raised">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line/70 bg-surface/90 px-3 backdrop-blur-md sm:px-5 md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-subtle hover:text-ink md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display truncate text-[18px] font-bold tracking-tight text-ink md:hidden">
              OpportuneX
            </span>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden min-h-[40px] items-center gap-2 rounded-clay-sm border border-line bg-canvas/70 px-3 text-[13px] font-medium text-ink-muted shadow-clay-pressed transition-colors hover:border-brand/50 hover:text-ink md:inline-flex md:w-64"
              aria-label="Quick jump (Ctrl+K)"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-left">Jump to page...</span>
              <kbd className="rounded bg-surface px-1.5 py-0.5 text-[13px] font-semibold text-ink-faint">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-subtle hover:text-ink md:hidden"
              aria-label="Search pages"
            >
              <Search className="h-5 w-5" />
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 md:pb-10">
          <Outlet />
        </main>

        <nav
          aria-label="Candidate quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-line bg-surface/95 backdrop-blur-md safe-pb md:hidden"
        >
          {CANDIDATE_BOTTOM_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-1 text-[13px] font-medium transition-colors',
                    isActive ? 'text-brand' : 'text-ink-muted hover:text-ink',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            )
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-1 text-[13px] font-medium text-ink-muted hover:text-ink"
            aria-label="Open all candidate modules"
          >
            <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>

      <CommandPalette items={CANDIDATE_NAV_ITEMS} open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
