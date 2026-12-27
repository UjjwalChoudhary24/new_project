import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Map,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { apiFetch } from '@/lib/api'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ScoreRing,
  Skeleton,
  SkillPiece,
} from '@/components/ui'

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

function getNextStepHref(suggestion: string): string {
  const s = suggestion.toLowerCase()
  if (s.includes('github') || s.includes('hugging') || s.includes('proof') || s.includes('verify')) {
    return '/candidate/skill-proof'
  }
  if (s.includes('resume')) return '/candidate/resumes'
  if (s.includes('document') || s.includes('upload')) return '/candidate/documents'
  if (s.includes('job') || s.includes('analyz')) return '/candidate/job-guidance'
  return '/candidate/profile'
}

const FUNNEL_STAGES = [
  { key: 'applied', label: 'Applied' },
  { key: 'screening', label: 'Review' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
]

export function DashboardPage() {
  const { user, accessToken } = useAuth()

  const { data: summary, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard-summary', user?.id],
    queryFn: async (): Promise<DashboardSummary> => {
      const res = await apiFetch('/api/v1/dashboard/summary', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load your dashboard.')
      return (await res.json()) as DashboardSummary
    },
    enabled: Boolean(user && accessToken),
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 w-full rounded-clay-lg" />
        <Skeleton className="h-20 w-full rounded-clay-md" />
        <Skeleton className="h-32 w-full rounded-clay-md" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-44 w-full rounded-clay-md" />
          <Skeleton className="h-44 w-full rounded-clay-md" />
        </div>
      </div>
    )
  }

  if (isError || !summary) {
    return (
      <EmptyState
        title="Could not load your dashboard"
        description="Check your connection and try again."
        action={
          <Button variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      />
    )
  }

  const isBrandNew =
    summary.skills_count === 0 &&
    summary.documents_count === 0 &&
    summary.resumes_count === 0 &&
    summary.applications_count === 0

  const topSuggestion = summary.profile_suggestions[0]
  const nextStepLabel =
    topSuggestion ??
    (summary.skill_proof_accounts_count === 0
      ? 'Link a GitHub project to prove your skills'
      : summary.resumes_count === 0
        ? 'Create your first tailored resume'
        : 'Keep exploring matched roles')
  const nextStepHref = topSuggestion
    ? getNextStepHref(topSuggestion)
    : summary.skill_proof_accounts_count === 0
      ? '/candidate/skill-proof'
      : summary.resumes_count === 0
        ? '/candidate/resumes'
        : '/candidate/job-discovery'

  const statusCounts = summary.application_status_counts ?? {}
  const rejectedCount = statusCounts.rejected ?? 0
  const hasSkills = summary.existing_skills.length > 0 || summary.missing_skills.length > 0

  const checklist = [
    {
      done: summary.skills_count > 0,
      title: 'Add your skills & projects',
      href: '/candidate/profile',
    },
    {
      done: summary.documents_count > 0,
      title: 'Upload an existing resume (PDF or DOCX)',
      href: '/candidate/documents',
    },
    {
      done: summary.skill_proof_accounts_count > 0,
      title: 'Link GitHub or Hugging Face to prove skills',
      href: '/candidate/skill-proof',
    },
    {
      done: summary.resumes_count > 0,
      title: 'Build a job-ready resume draft',
      href: '/candidate/resumes',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Top hero: greeting + single completion ScoreRing */}
      <Card variant="hero">
        <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-2">
            <h1 className="font-display text-[31px] leading-tight tracking-tight text-ink sm:text-[39px]">
              Welcome back, {user?.full_name || 'Candidate'}
            </h1>
            <p className="max-w-[60ch] text-base text-ink-muted">
              Turn claimed skills into verified proof, apply with tailored resumes, and track every
              response in one place.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {summary.target_roles.map((role) => (
                <Badge key={role} tone="brand">
                  {role}
                </Badge>
              ))}
              {summary.latest_compatibility_estimate !== null && (
                <Badge tone="ok" className="tabular-nums">
                  Latest match: {summary.latest_compatibility_estimate}%
                </Badge>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-start sm:justify-end">
            <Link
              to="/candidate/profile"
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
              aria-label={`Profile completion ${summary.profile_completion}%. Go to profile.`}
            >
              <ScoreRing
                value={summary.profile_completion}
                size={124}
                stroke={15}
                tone={summary.profile_completion >= 80 ? 'ok' : 'brand'}
                label="Profile ready"
              />
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Single prominent next step */}
      <Link
        to={nextStepHref}
        className="group flex min-h-[60px] items-center justify-between gap-4 rounded-clay-md bg-brand px-5 py-4 text-brand-foreground shadow-clay-raised transition-all hover:bg-brand-hover active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <div className="flex min-w-0 items-center gap-3">
          <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[13px] font-medium opacity-90">Next best step</p>
            <p className="truncate text-base font-bold">{nextStepLabel}</p>
          </div>
        </div>
        <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </Link>

      {/* New user 4-step checklist instead of zeros */}
      {isBrandNew && (
        <Card>
          <CardHeader>
            <CardTitle>Get started in four quick steps</CardTitle>
            <CardDescription>Complete these to unlock proof checks and tailored matches.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2">
            {checklist.map((step, i) => (
              <Link
                key={step.title}
                to={step.href}
                className="flex min-h-[52px] items-center gap-3 rounded-clay-sm border border-line bg-canvas/60 px-3.5 py-2.5 transition-colors hover:border-brand/50"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-raw text-[13px] font-bold text-raw-ink">
                  {step.done ? <CheckCircle2 className="h-4 w-4 text-status-ok" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{step.title}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Skill shelf: clay states */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Skill shelf</CardTitle>
            <CardDescription>
              Fired pieces are backed by evidence. Claimed pieces need proof. Hollow moulds are gaps.
            </CardDescription>
          </div>
          <Link to="/candidate/skill-proof">
            <Button variant="secondary" size="sm">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Open skill proof
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {!hasSkills ? (
            <EmptyState
              title="No skills on your shelf yet"
              description="Add skills in your profile or analyze a job description to see what you need."
              action={
                <Link to="/candidate/profile">
                  <Button size="sm">Add skills</Button>
                </Link>
              }
            />
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {summary.existing_skills.map((skill) => (
                <Link key={`have-${skill.name}`} to="/candidate/skill-proof">
                  <SkillPiece
                    name={skill.name}
                    state={skill.proof_status === 'verified' ? 'verified' : 'claimed'}
                  />
                </Link>
              ))}
              {summary.missing_skills.map((skill) => (
                <Link key={`miss-${skill}`} to="/candidate/roadmap">
                  <SkillPiece name={skill} state="missing" />
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Compact application funnel strip */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Applications</CardTitle>
            <CardDescription className="tabular-nums">
              {summary.applications_count} total tracked
              {rejectedCount > 0 ? ` · ${rejectedCount} closed` : ''}
            </CardDescription>
          </div>
          <Link to="/candidate/applications">
            <Button variant="secondary" size="sm">
              Open board
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {FUNNEL_STAGES.map((stage, idx) => (
              <div key={stage.key} className="flex items-center gap-2 sm:gap-3">
                <div className="flex min-w-[96px] items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/60 px-3.5 py-2.5">
                  <span className="text-[13px] font-semibold text-ink-muted">{stage.label}</span>
                  <span className="tabular-nums text-lg font-bold text-ink">
                    {statusCounts[stage.key] ?? 0}
                  </span>
                </div>
                {idx < FUNNEL_STAGES.length - 1 && (
                  <ChevronRight className="hidden h-4 w-4 text-ink-faint sm:block" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Roadmap progress + Recent activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Roadmap progress</CardTitle>
              <CardDescription>Weekly steps to close your skill gaps.</CardDescription>
            </div>
            <Link to="/candidate/roadmap">
              <Button variant="secondary" size="sm">
                <Map className="h-4 w-4" aria-hidden="true" />
                View path
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {summary.active_roadmap_progress !== null ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold text-ink">Active career roadmap</span>
                  <span className="font-display text-[28px] leading-none text-brand tabular-nums">
                    {summary.active_roadmap_progress}%
                  </span>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-raw shadow-clay-pressed">
                  <div
                    className="h-full rounded-full bg-status-ok transition-all duration-500"
                    style={{ width: `${summary.active_roadmap_progress}%` }}
                  />
                </div>
              </div>
            ) : (
              <EmptyState
                title="No active roadmap"
                description="Generate a weekly plan tailored to your missing skills."
                action={
                  <Link to="/candidate/roadmap">
                    <Button size="sm">Create roadmap</Button>
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Your latest resumes, analyses, and updates.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {summary.recent_activity.length === 0 ? (
              <EmptyState
                title="No recent activity yet"
                description="Actions across your profile, resumes, and applications appear here."
              />
            ) : (
              summary.recent_activity.map((ev, i) => (
                <Link
                  key={`${ev.type}-${i}`}
                  to={ev.href}
                  className="flex min-h-[48px] items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/60 px-3.5 py-2.5 text-sm transition-colors hover:border-brand/50"
                >
                  <span className="min-w-0 truncate font-semibold text-ink">{ev.title}</span>
                  <span className="shrink-0 tabular-nums text-[13px] text-ink-faint">
                    {ev.timestamp.slice(0, 10)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recently added jobs */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Recently added jobs</CardTitle>
            <CardDescription>Open roles synced from authorized job boards.</CardDescription>
          </div>
          <Link to="/candidate/job-discovery">
            <Button variant="secondary" size="sm">
              Explore jobs
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="space-y-2">
          {summary.recent_jobs.length === 0 ? (
            <EmptyState
              title="No jobs synced yet"
              description="Open Job Discovery to pull public roles or paste a job URL."
              action={
                <Link to="/candidate/job-discovery">
                  <Button size="sm">Find jobs</Button>
                </Link>
              }
            />
          ) : (
            summary.recent_jobs.map((job) => (
              <div
                key={job.id}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{job.title}</p>
                  <p className="truncate text-[13px] text-ink-muted">
                    {job.company_name}
                    {job.location ? ` · ${job.location}` : ''}
                    {job.work_mode ? ` · ${job.work_mode}` : ''}
                  </p>
                </div>
                <a
                  href={job.apply_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-clay-sm text-brand hover:bg-brand-soft"
                  aria-label={`Open ${job.title}`}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
