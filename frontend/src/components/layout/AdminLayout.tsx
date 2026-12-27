import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Shield, X } from 'lucide-react'
import { ADMIN_BOTTOM_NAV, ADMIN_NAV_ITEMS } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ApiStatusPill } from '@/components/layout/ApiStatusPill'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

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
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
        <Link
          to="/admin"
          className="flex items-center gap-2.5 overflow-hidden text-sm font-semibold tracking-tight text-ink"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-clay-sm bg-status-pending text-status-pendingInk">
            <Shield className="h-4 w-4" />
          </span>
          {(!collapsed || isMobile) && <span className="truncate">HireProof Admin</span>}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1 text-ink-muted hover:bg-subtle hover:text-ink"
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

      {(!collapsed || isMobile) && (
        <div className="px-3 pt-3">
          <div className="flex items-center justify-between rounded-lg bg-status-warnSoft px-3 py-1.5 text-[11px] font-medium text-status-warn">
            <span>Platform Governance</span>
            <span className="h-1.5 w-1.5 rounded-full bg-status-warn" />
          </div>
        </div>
      )}

      <nav
        className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3"
        aria-label="Admin navigation"
      >
        {ADMIN_NAV_ITEMS.map((item) => {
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
                  'group flex min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors sm:min-h-0',
                  isActive
                    ? 'bg-status-warnSoft text-status-warn'
                    : 'text-ink-muted hover:bg-subtle hover:text-ink',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="flex-1 truncate">{item.label}</span>}
            </NavLink>
          )
        })}
      </nav>

      {(!collapsed || isMobile) && user && (
        <div className="shrink-0 border-t border-line p-3 safe-pb">
          <div className="space-y-2 rounded-lg bg-subtle px-3 py-2.5 text-[11px]">
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{user.full_name}</p>
              <p className="truncate text-ink-muted">{user.email}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-[100dvh] bg-canvas text-ink" data-layout="admin">
      <aside
        className={cn(
          'hidden shrink-0 border-r border-line bg-surface transition-[width] duration-200 md:block',
          collapsed ? 'w-[60px]' : 'w-60',
        )}
      >
        <div className="sticky top-0 h-[100dvh]">{sidebarContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin mobile menu"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[min(17rem,84vw)] border-r border-line bg-surface shadow-xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface/90 px-3 backdrop-blur-md sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold tracking-tight text-ink md:hidden">
              HireProof Admin
            </span>
            <Badge tone="warn" className="hidden md:inline-flex">
              Platform Owner Console
            </Badge>
            <span className="hidden truncate text-xs text-ink-faint lg:inline">
              Privacy-Safe Governance • Secrets &amp; Private Resumes Never Exposed
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ApiStatusPill />
            {user && (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="max-w-[140px] truncate text-xs font-medium text-ink-muted">
                  {user.full_name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleLogout()}
                  className="h-8 w-8 px-0"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 p-3 pb-24 sm:p-4 sm:pb-24 md:p-6 md:pb-8">
          <Outlet />
        </main>

        <nav
          aria-label="Admin quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-line bg-surface shadow-[0_-1px_8px_rgba(15,23,42,0.06)] safe-pb md:hidden"
        >
          {ADMIN_BOTTOM_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-1.5 text-[10px] font-medium transition-colors',
                    isActive ? 'text-status-warn' : 'text-ink-muted hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            )
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-1.5 text-[10px] font-medium text-ink-muted hover:text-ink"
            aria-label="Open all admin sections"
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
