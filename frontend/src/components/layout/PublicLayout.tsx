import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUp,
  Briefcase,
  Compass,
  Grid2x2,
  HelpCircle,
  Home,
  Info,
  LogIn,
  Mail,
  Map,
  Moon,
  MoonStar,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  UserCircle,
  Users,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useAuth } from '@/context/AuthContext'
import { getNextTheme, useTheme } from '@/context/ThemeContext'
import { getDashboardPathForRole } from '@/lib/roleRouting'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
import { useSmoothScroll } from '@/components/layout/SmoothScrollProvider'

const PRIMARY_LINKS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/features', label: 'Features', icon: Sparkles },
  { to: '/how-it-works', label: 'How it works', icon: Compass },
  { to: '/about', label: 'About', icon: Info },
]

const MENU_GROUPS = [
  {
    label: 'Explore',
    items: [
      { to: '/', label: 'Home', icon: Home },
      { to: '/features', label: 'Features', icon: Sparkles },
      { to: '/evidence-passport', label: 'Evidence Passport', icon: ShieldCheck },
      { to: '/matchai', label: 'MatchAI', icon: Sparkles },
      { to: '/career-roadmap', label: 'Career Roadmap', icon: Map },
    ],
  },
  {
    label: 'For You',
    items: [
      { to: '/candidates', label: 'For Candidates', icon: UserCircle },
      { to: '/recruiters', label: 'For Recruiters', icon: Briefcase },
      { to: '/how-it-works', label: 'How It Works', icon: Compass },
      { to: '/pricing', label: 'Pricing', icon: Tag },
    ],
  },
  {
    label: 'Company',
    items: [
      { to: '/about', label: 'About Us', icon: Info },
      { to: '/team', label: 'Our Team', icon: Users },
      { to: '/faq', label: 'FAQs', icon: HelpCircle },
      { to: '/contact', label: 'Contact', icon: Mail },
    ],
  },
  {
    label: 'Trust & Legal',
    items: [
      { to: '/privacy', label: 'Privacy Policy', icon: ShieldCheck },
      { to: '/terms', label: 'Terms & Conditions', icon: Info },
      { to: '/cookies', label: 'Cookie Policy', icon: Info },
      { to: '/safety', label: 'Safety & Reporting', icon: ShieldCheck },
    ],
  },
]

const FOOTER_COLUMNS = [
  {
    heading: 'Platform',
    links: [
      { to: '/features', label: 'Features' },
      { to: '/evidence-passport', label: 'Evidence Passport' },
      { to: '/matchai', label: 'MatchAI' },
      { to: '/career-roadmap', label: 'Career Roadmap' },
      { to: '/how-it-works', label: 'How It Works' },
    ],
  },
  {
    heading: 'For Users',
    links: [
      { to: '/candidates', label: 'For Candidates' },
      { to: '/recruiters', label: 'For Recruiters' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/register', label: 'Get Started Free' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { to: '/about', label: 'About Us' },
      { to: '/team', label: 'Our Team' },
      { to: '/contact', label: 'Contact Us' },
      { to: '/faq', label: 'FAQs' },
    ],
  },
  {
    heading: 'Legal & Trust',
    links: [
      { to: '/privacy', label: 'Privacy Policy' },
      { to: '/terms', label: 'Terms & Conditions' },
      { to: '/cookies', label: 'Cookie Policy' },
      { to: '/safety', label: 'Safety & Reporting' },
    ],
  },
]

export function PublicLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const { theme, toggleTheme, setPreference } = useTheme()
  const nextTheme = getNextTheme(theme)
  const { scrollToTop } = useSmoothScroll()
  const [menuOpen, setMenuOpen] = useState(false)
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

  const appHome = user ? getDashboardPathForRole(user.account_role) : '/register'

  return (
    <div className="flex min-h-[100dvh] flex-col bg-transparent text-ink">
      {/* Zero top header bar — pure open canvas from pixel 0 */}
      <main className="flex-1">{children}</main>

      {/* Rich 4-column footer with safe-area clearance for the floating bottom capsule */}
      <footer className="mt-14 border-t border-line/70 bg-surface/75 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-10 sm:mt-16 sm:pt-12">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="space-y-3 md:col-span-4">
              <Link to="/" className="inline-flex items-center gap-3 text-ink">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-clay-sm bg-[#F9F3F1] shadow-clay-raised">
                  <img
                    src="/opportunex-mark.png"
                    alt=""
                    className="h-full w-full object-cover"
                    width={44}
                    height={44}
                  />
                </span>
                <span className="font-display text-[22px] font-bold tracking-tight">
                  OpportuneX
                </span>
              </Link>
              <p className="max-w-[34ch] text-[15px] leading-relaxed text-ink-muted">
                An AI-powered career intelligence and recruitment platform that helps people
                showcase real capabilities, discover opportunities, and grow continuously.
              </p>
              <p className="text-[14px] font-extrabold text-brand">
                From Resume Claims to Career Proof.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 md:col-span-8">
              {FOOTER_COLUMNS.map((col) => (
                <div key={col.heading} className="space-y-3">
                  <h2 className="text-[14px] font-extrabold text-ink">{col.heading}</h2>
                  <ul className="space-y-2 text-[14px] text-ink-muted">
                    {col.links.map((link) => (
                      <li key={link.to}>
                        <Link to={link.to} className="transition-colors hover:text-ink hover:underline">
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-line/60 pt-6 text-[13px] text-ink-muted sm:flex-row">
            <p>© 2026 OpportuneX. All rights reserved.</p>
            <p>Built with curiosity. Designed for honest opportunities.</p>
          </div>
        </div>
      </footer>

      {/* Single floating bottom capsule carrying Brand, Nav, Theme, Sign in & Get Started */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2 px-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2">
        <nav
          aria-label="Website navigation"
          className="capsule-surface pointer-events-auto flex max-w-full items-center gap-1 rounded-pill border border-line/80 bg-surface p-1.5 dark:border-white/[0.12]"
        >
          {/* Brand icon */}
          <Link
            to="/"
            aria-label="OpportuneX home"
            title="OpportuneX"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-pill bg-[#F9F3F1] shadow-clay-raised transition-transform duration-150 hover:-translate-y-0.5 active:scale-95"
          >
            <img
              src="/opportunex-mark.png"
              alt="OpportuneX"
              className="h-full w-full object-cover"
              width={42}
              height={42}
            />
          </Link>

          <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-line/85" />

          {PRIMARY_LINKS.map((item) => {
            const Icon = item.icon
            const active = item.end
              ? pathname === item.to
              : pathname === item.to || pathname.startsWith(`${item.to}/`)
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-pill px-2.5 text-[13px] font-extrabold transition-colors duration-150 sm:min-h-[44px] sm:px-3.5 sm:text-[14px]',
                  'active:scale-95',
                  active ? 'text-clay-ink' : 'text-ink-muted hover:bg-subtle/80 hover:text-ink',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="public-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-pill bg-clay-lavender shadow-clay-raised"
                  />
                )}
                <Icon className="relative z-10 h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span className={cn('relative z-10 whitespace-nowrap', active ? 'inline' : 'hidden md:inline')}>
                  {item.label}
                </span>
              </Link>
            )
          })}

          <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-line/85" />

          {/* Theme toggle inside bottom capsule */}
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

          {/* Sign in inside bottom capsule (desktop) */}
          {!user && (
            <Link
              to="/login"
              aria-label="Sign in"
              className="hidden min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-pill px-3 text-[13px] font-extrabold text-ink transition-colors duration-150 hover:bg-subtle active:scale-95 lg:inline-flex"
            >
              <LogIn className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
              <span>Sign in</span>
            </Link>
          )}

          {/* Menu opens every page + theme + font + auth */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open all pages menu"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-pill bg-canvas/85 text-ink transition-colors duration-150 hover:bg-subtle active:scale-95 sm:w-auto sm:gap-1.5 sm:px-3"
          >
            <Grid2x2 className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
            <span className="hidden text-[13px] font-extrabold sm:inline">Pages</span>
          </button>

          {/* Primary marigold CTA inside bottom capsule */}
          <Link
            to={appHome}
            aria-label={user ? 'Open app' : 'Create free account'}
            className="flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-pill bg-clay-sun px-3.5 text-[13px] font-extrabold text-clay-ink shadow-clay-raised transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 sm:min-h-[44px] sm:px-4 sm:text-[14px]"
          >
            <span>{user ? 'Open app' : 'Start'}</span>
            <ArrowRight className="hidden h-4 w-4 sm:inline" aria-hidden="true" />
          </Link>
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

      {/* Full Public Pages Menu Dialog */}
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[26px]">Explore OpportuneX</DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {MENU_GROUPS.map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="px-2 text-[13px] font-extrabold text-ink-muted">{group.label}</p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      const active = pathname === item.to
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMenuOpen(false)}
                          className={cn(
                            'flex min-h-[42px] items-center gap-2.5 rounded-pill px-3 text-[14px] font-bold transition-colors',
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

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
              <div className="space-y-1.5">
                <p className="px-1 text-[13px] font-extrabold text-ink-muted">Headline font</p>
                <HeadlineFontPicker compact className="justify-start" />
              </div>

              <div className="space-y-1.5">
                <p className="px-1 text-[13px] font-extrabold text-ink-muted">Appearance</p>
                <div role="group" aria-label="Theme mode" className="inline-flex items-center gap-1 rounded-pill border border-line bg-canvas/70 p-1">
                  {(['light', 'dark', 'night'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={theme === m}
                      onClick={() => setPreference(m)}
                      className={cn(
                        'inline-flex min-h-[38px] items-center gap-1.5 rounded-pill px-3 text-[13px] font-extrabold capitalize transition-colors',
                        theme === m
                          ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                          : 'text-ink-muted hover:text-ink',
                      )}
                    >
                      {m === 'light' && <Sun className="h-3.5 w-3.5" aria-hidden="true" />}
                      {m === 'dark' && <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
                      {m === 'night' && <MoonStar className="h-3.5 w-3.5" aria-hidden="true" />}
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
              {user ? (
                <Link to={appHome} onClick={() => setMenuOpen(false)} className="w-full sm:w-auto">
                  <Button className="w-full">
                    Open dashboard
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register" onClick={() => setMenuOpen(false)}>
                    <Button>
                      Create free account
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/login" onClick={() => setMenuOpen(false)}>
                    <Button variant="secondary">
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      Sign in
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
