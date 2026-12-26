import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import {
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  UserCircle,
  X,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { BRAND_ICON, NAV_ITEMS } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { systemApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

function ApiStatusPill() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: systemApi.getReadiness,
    refetchInterval: 30_000,
  })

  if (isLoading) {
    return (
      <Badge tone="neutral" className="whitespace-nowrap px-2 sm:px-2.5" aria-label="Checking API status">
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-ink-faint" />
        <span className="hidden sm:inline">Checking API…</span>
      </Badge>
    )
  }
  if (isError || !data) {
    return (
      <Badge
        tone="err"
        className="whitespace-nowrap px-2 sm:px-2.5"
        aria-label="API Offline"
        title="Start the FastAPI backend on port 8000"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-status-err" />
        <span className="hidden sm:inline">API Offline</span>
        <span className="hidden min-[380px]:inline sm:hidden">Offline</span>
      </Badge>
    )
  }

  const dbOk = data.database.status === 'ok'
  return (
    <Badge
      tone={dbOk ? 'ok' : 'warn'}
      className="whitespace-nowrap px-2 sm:px-2.5"
      aria-label={dbOk ? 'API and database ready' : 'API online, database pending'}
      title={`API online • DB: ${data.database.detail} • AI: ${data.ai_provider.status}`}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          dbOk ? 'bg-status-ok' : 'bg-status-warn',
        )}
      />
      <span className="hidden sm:inline">{dbOk ? 'API & DB Ready' : 'API Online • DB Pending'}</span>
      <span className="hidden min-[380px]:inline sm:hidden">{dbOk ? 'Ready' : 'DB Wait'}</span>
    </Badge>
  )
}

const MOBILE_BOTTOM_NAV = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/job-discovery', label: 'Jobs', icon: Globe },
  { to: '/resumes', label: 'Resumes', icon: FileText },
  { to: '/profile', label: 'Profile', icon: UserCircle },
]

export function AppShell() {
  const { user, logout } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const BrandIcon = BRAND_ICON

  useEffect(() => {
    if (!mobileOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileOpen])

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
        <Link
          to="/"
          className="flex items-center gap-2.5 overflow-hidden text-sm font-semibold tracking-tight text-ink"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground">
            <BrandIcon className="h-4 w-4" />
          </span>
          {(!collapsed || isMobile) && <span className="truncate">HireProof AI</span>}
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

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group flex min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors sm:min-h-0',
                  isActive
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-muted hover:bg-subtle hover:text-ink',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && (
                <>
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.phase && item.phase !== 'P1' && (
                    <span className="shrink-0 text-[10px] font-medium text-ink-faint">
                      {item.phase}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
        {user?.account_role === 'admin' && (
          <NavLink
            to="/admin"
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? 'Admin Dashboard' : undefined}
            className={({ isActive }) =>
              cn(
                'group flex min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors sm:min-h-0',
                isActive
                  ? 'bg-brand-soft text-brand'
                  : 'text-ink-muted hover:bg-subtle hover:text-ink',
              )
            }
          >
            <Shield className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="flex-1 truncate">Admin Dashboard</span>}
          </NavLink>
        )}
      </nav>

      {(!collapsed || isMobile) && (
        <div className="shrink-0 border-t border-line p-3 safe-pb">
          {user ? (
            <div className="space-y-2 rounded-lg bg-subtle px-3 py-2.5 text-[11px]">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{user.full_name}</p>
                <p className="truncate text-ink-muted capitalize">{user.account_role} account</p>
              </div>
              {isMobile && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setMobileOpen(false)
                    void logout()
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-subtle px-3 py-2.5 text-[11px] leading-relaxed text-ink-muted">
              <p className="font-semibold text-ink">HireProof AI</p>
              <p className="mt-0.5">Career &amp; Resume Intelligence</p>
              {isMobile && (
                <Link to="/login" onClick={() => setMobileOpen(false)} className="mt-2 block">
                  <Button size="sm" className="w-full">
                    Sign In
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-[100dvh] bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-line bg-surface transition-[width] duration-200 md:block',
          collapsed ? 'w-[60px]' : 'w-60',
        )}
      >
        <div className="sticky top-0 h-[100dvh]">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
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

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface/90 px-3 backdrop-blur-md sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink md:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link
              to="/"
              className="flex min-w-0 items-center gap-1.5 text-sm font-semibold tracking-tight text-ink md:hidden"
            >
              <span className="truncate">HireProof AI</span>
            </Link>
            <span className="hidden truncate text-xs text-ink-faint lg:inline">
              Don&apos;t Just Build a Resume. Build a Job-Ready Profile.
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ApiStatusPill />
            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="max-w-[140px] truncate text-xs font-medium text-ink-muted">
                  {user.full_name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void logout()}
                  className="h-8 w-8 px-0"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <Link to="/login">
                <Button variant="secondary" size="sm" className="h-8 px-2.5 text-xs sm:px-3">
                  Sign In
                </Button>
              </Link>
            )}
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 p-3 pb-24 sm:p-4 sm:pb-24 md:p-6 md:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-line bg-surface shadow-[0_-1px_8px_rgba(15,23,42,0.06)] safe-pb md:hidden"
        >
          {MOBILE_BOTTOM_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-1.5 text-[10px] font-medium transition-colors',
                    isActive ? 'text-brand' : 'text-ink-muted hover:text-ink',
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
            aria-label="Open all modules menu"
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
