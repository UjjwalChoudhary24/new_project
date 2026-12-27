import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileSearch,
  FileText,
  Map,
  ShieldCheck,
  Sparkles,
  UserCircle,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface DashboardSummary {
  profile_completion: number
  skills_count: number
  projects_count: number
  documents_count: number
  target_jobs_count: number
  guidance_reports_count: number
  resumes_count: number
  analyses_count: number
  latest_compatibility_estimate: number | null
  target_roles: string[]
  applications_count: number
  application_status_counts: Record<string, number>
  existing_skills: Array<{ name: string; proof_status: string }>
  missing_skills: string[]
  profile_suggestions: string[]
  recent_jobs: Array<{
    id: string
    title: string
    company_name: string
    location: string | null
    work_mode: string | null
    apply_url: string
  }>
  roadmaps_count: number
  active_roadmap_progress: number | null
  skill_proof_accounts_count: number
  intelligence_reports_count: number
  recent_activity: Array<{
    type: string
    title: string
    timestamp: string
    href: string
  }>
}

const APP_STATUS_GROUPS = [
  { key: 'applied', label: 'Applied', tone: 'brand' as const },
  { key: 'screening', label: 'Under Review', tone: 'warn' as const },
  { key: 'interview', label: 'Interview', tone: 'ok' as const },
  { key: 'offer', label: 'Offer', tone: 'ok' as const },
  { key: 'rejected', label: 'Rejected', tone: 'err' as const },
]

export function DashboardPage() {
  const { user, accessToken } = useAuth()

  const { data: summary, isLoading } = useQuery({
    queryKey: ['dashboard-summary', user?.id],
    queryFn: async (): Promise<DashboardSummary> => {
      const res = await apiFetch('/api/v1/dashboard/summary', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load your career dashboard.')
      return (await res.json()) as DashboardSummary
    },
    enabled: Boolean(user && accessToken),
  })

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }

  const completion = summary?.profile_completion ?? 0
  const statusCounts = summary?.application_status_counts ?? {}
  const otherStatusCount = Object.entries(statusCounts)
    .filter(([k]) => !APP_STATUS_GROUPS.some((g) => g.key === k))
    .reduce((sum, [, v]) => sum + v, 0)

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="border-brand/20 bg-gradient-to-br from-surface to-brand-soft/40">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Welcome back, {user?.full_name || 'Candidate'}
            </h1>
            <p className="text-sm text-ink-muted">
              Build a stronger job-ready profile, tailor your resume honestly, and track every step
              toward your next offer.
            </p>
            {summary && summary.target_roles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {summary.target_roles.map((r) => (
                  <Badge key={r} tone="brand">{r}</Badge>
                ))}
              </div>
            )}
          </div>

          <div className="w-full shrink-0 space-y-1.5 sm:w-56">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-muted">Profile Completion</span>
              <span className="font-semibold text-ink tabular-nums">{completion}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full bg-brand transition-all duration-300"
                style={{ width: `${completion}%` }}
              />
            </div>
            <Link
              to="/candidate/profile"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              Update profile
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Career Overview KPIs */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Profile Completion</p>
              <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                {summary.profile_completion}%
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Resumes Created</p>
              <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                {summary.resumes_count}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Applications</p>
              <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                {summary.applications_count}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Jobs Analyzed</p>
              <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                {summary.target_jobs_count}
              </p>
            </CardContent>
          </Card>
          <Card className="col-span-2 lg:col-span-1">
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Resume Compatibility</p>
              <p className="mt-1 text-2xl font-bold text-brand tabular-nums">
                {summary.latest_compatibility_estimate !== null
                  ? `${summary.latest_compatibility_estimate}%`
                  : '—'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Resume & Profile + Suggestions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Resume &amp; Profile Actions</CardTitle>
            <CardDescription>Quick shortcuts to strengthen your next application.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-3">
            <Link to="/candidate/resumes" className="block">
              <div className="h-full rounded-lg border border-line bg-canvas p-3.5 transition-colors hover:border-brand/50">
                <FileText className="h-4 w-4 text-brand" />
                <p className="mt-2 text-xs font-semibold text-ink">Resume Builder</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">Build &amp; export ATS PDFs.</p>
              </div>
            </Link>
            <Link to="/candidate/resume-analyzer" className="block">
              <div className="h-full rounded-lg border border-line bg-canvas p-3.5 transition-colors hover:border-brand/50">
                <FileSearch className="h-4 w-4 text-brand" />
                <p className="mt-2 text-xs font-semibold text-ink">Resume Analyzer</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">Spot skill &amp; keyword gaps.</p>
              </div>
            </Link>
            <Link to="/candidate/job-guidance" className="block">
              <div className="h-full rounded-lg border border-line bg-canvas p-3.5 transition-colors hover:border-brand/50">
                <Compass className="h-4 w-4 text-brand" />
                <p className="mt-2 text-xs font-semibold text-ink">Job Guidance</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">Compare roles to profile.</p>
              </div>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Profile Improvement Suggestions</CardTitle>
            <CardDescription>Based on what is currently missing in your profile.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {summary && summary.profile_suggestions.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-status-ok/30 bg-status-okSoft p-3 text-status-ok">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Your core profile sections are complete. Keep your projects fresh!</span>
              </div>
            ) : (
              (summary?.profile_suggestions ?? []).map((tip, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5"
                >
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                  <span className="text-ink">{tip}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Application Tracking + Skill Development */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Application Tracking</CardTitle>
              <CardDescription>Live summary of your job applications.</CardDescription>
            </div>
            <Link to="/candidate/applications">
              <Button variant="secondary" size="sm">
                <Briefcase className="h-3.5 w-3.5" />
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {APP_STATUS_GROUPS.map((g) => (
                <div key={g.key} className="rounded-lg border border-line bg-canvas p-3">
                  <Badge tone={g.tone}>{g.label}</Badge>
                  <p className="mt-1.5 text-xl font-bold text-ink tabular-nums">
                    {statusCounts[g.key] ?? 0}
                  </p>
                </div>
              ))}
              <div className="rounded-lg border border-line bg-canvas p-3">
                <Badge tone="neutral">Other</Badge>
                <p className="mt-1.5 text-xl font-bold text-ink tabular-nums">
                  {otherStatusCount}
                </p>
              </div>
            </div>
            {summary && summary.applications_count === 0 && (
              <p className="text-xs text-ink-muted">
                No applications logged yet. Track your first application to monitor response rates.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Skill Development</CardTitle>
              <CardDescription>Your claimed skills, gaps, and learning progress.</CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Link to="/candidate/skill-proof">
                <Button variant="secondary" size="sm">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Proof
                </Button>
              </Link>
              <Link to="/candidate/roadmap">
                <Button variant="secondary" size="sm">
                  <Map className="h-3.5 w-3.5" />
                  Roadmap
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <p className="mb-1.5 font-semibold text-ink">
                Your Skills ({summary?.skills_count ?? 0})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(!summary || summary.existing_skills.length === 0) && (
                  <span className="text-ink-muted">
                    Add skills in your{' '}
                    <Link to="/candidate/profile" className="text-brand underline">
                      Profile
                    </Link>
                    .
                  </span>
                )}
                {summary?.existing_skills.map((s) => (
                  <Badge key={s.name} tone={s.proof_status === 'verified' ? 'ok' : 'neutral'}>
                    {s.name}
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 font-semibold text-status-err">
                Skills to Build (from your latest reports)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(!summary || summary.missing_skills.length === 0) && (
                  <span className="text-ink-muted">
                    Analyze a target job or resume to surface missing skills.
                  </span>
                )}
                {summary?.missing_skills.map((s) => (
                  <Badge key={s} tone="err">{s}</Badge>
                ))}
              </div>
            </div>

            {summary && summary.active_roadmap_progress !== null && (
              <div className="space-y-1 rounded-lg border border-line bg-canvas p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink">Active Career Roadmap</span>
                  <span className="font-semibold text-brand tabular-nums">
                    {summary.active_roadmap_progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${summary.active_roadmap_progress}%` }}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Job Discovery + Recent Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Recently Added Jobs</CardTitle>
              <CardDescription>Open roles synced from authorized boards or submitted URLs.</CardDescription>
            </div>
            <Link to="/candidate/job-discovery">
              <Button variant="secondary" size="sm">Explore Jobs</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!summary || summary.recent_jobs.length === 0) && (
              <p className="text-ink-muted">
                No jobs listed yet. Visit Job Discovery to sync boards or save a job URL.
              </p>
            )}
            {summary?.recent_jobs.map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{job.title}</p>
                  <p className="truncate text-ink-muted">
                    {job.company_name}
                    {job.location ? ` • ${job.location}` : ''}
                    {job.work_mode ? ` • ${job.work_mode}` : ''}
                  </p>
                </div>
                <a
                  href={job.apply_url}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 p-1.5 text-brand hover:opacity-80"
                  aria-label={`Open ${job.title}`}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Your latest resumes, job analyses, applications, and reports.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!summary || summary.recent_activity.length === 0) && (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-line p-4 text-ink-muted">
                <UserCircle className="h-4 w-4 shrink-0" />
                <span>Start by completing your profile or creating your first resume.</span>
              </div>
            )}
            {summary?.recent_activity.map((ev, i) => (
              <Link
                key={`${ev.type}-${i}`}
                to={ev.href}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3 transition-colors hover:border-brand/40"
              >
                <span className="min-w-0 truncate font-medium text-ink">{ev.title}</span>
                <span className="shrink-0 text-[11px] text-ink-faint tabular-nums">
                  {ev.timestamp.slice(0, 10)}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
