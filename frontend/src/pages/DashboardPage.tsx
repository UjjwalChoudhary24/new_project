import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, ExternalLink, Map, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { apiFetch } from '@/lib/api'
import {
  Badge,
  Buddy,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ClayPath,
  EmptyState,
  ScoreRing,
  Skeleton,
  SkillPiece,
  StepBubble,
  type PathStep,
  type StepStoneState,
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

const FUNNEL_STAGES = [
  { key: 'applied', label: 'Applied' },
  { key: 'screening', label: 'Review' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
]

export function DashboardPage() {
  const { user, accessToken } = useAuth()
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null)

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
        <Skeleton className="h-64 w-full rounded-clay-md" />
        <Skeleton className="h-28 w-full rounded-clay-md" />
      </div>
    )
  }

  if (isError || !summary) {
    return (
      <EmptyState
        hideBuddy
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

  const rawSteps = [
    {
      id: 'you',
      label: 'You',
      done: summary.skills_count > 0,
      title: 'Tell us what you can do',
      description:
        summary.profile_suggestions[0] ||
        'Add your skills and one project so we can match you honestly.',
      actionLabel: 'Open profile',
      href: '/candidate/profile',
    },
    {
      id: 'resume',
      label: 'Resume',
      done: summary.resumes_count > 0 || summary.documents_count > 0,
      title: 'Build or upload a resume',
      description: 'Turn your profile into a clean, single-column PDF ready for applications.',
      actionLabel: 'Open resume builder',
      href: '/candidate/resumes',
    },
    {
      id: 'skills',
      label: 'Skills',
      done: summary.skill_proof_accounts_count > 0,
      title: 'Back up your skills with proof',
      description: 'Connect public GitHub or Hugging Face work to fire claimed skills.',
      actionLabel: 'Open skill proof',
      href: '/candidate/skill-proof',
    },
    {
      id: 'jobs',
      label: 'Jobs',
      done: summary.applications_count > 0 || summary.target_jobs_count > 0,
      title: 'Find roles that fit you',
      description: 'Browse open jobs or check a job description against your skill shelf.',
      actionLabel: 'Explore jobs',
      href: '/candidate/job-discovery',
    },
  ]

  const firstOpenIdx = rawSteps.findIndex((s) => !s.done)
  const pathSteps: PathStep[] = rawSteps.map((s, idx) => {
    const state: StepStoneState = s.done ? 'done' : idx === firstOpenIdx ? 'now' : 'ahead'
    return {
      id: s.id,
      label: s.label,
      state,
      title: s.title,
      description: s.description,
      actionLabel: s.actionLabel,
      href: s.href,
    }
  })

  const defaultStepId = firstOpenIdx >= 0 ? pathSteps[firstOpenIdx].id : 'jobs'
  const activeStep = pathSteps.find((s) => s.id === (selectedStepId ?? defaultStepId)) ?? pathSteps[0]

  const statusCounts = summary.application_status_counts ?? {}
  const rejectedCount = statusCounts.rejected ?? 0
  const hasSkills = summary.existing_skills.length > 0 || summary.missing_skills.length > 0
  const displayName = user?.full_name || 'there'

  return (
    <div className="mx-auto max-w-[980px] space-y-6">
      {/* Greeting + single ScoreRing */}
      <Card variant="hero">
        <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Buddy face={firstOpenIdx === -1 ? 'happy' : 'hello'} size="sm" className="hidden sm:block" />
            <div className="min-w-0 space-y-1.5">
              <h1 className="font-display text-[clamp(30px,5vw,42px)] leading-[1.1] tracking-tight text-ink">
                Hi {displayName}, one step today
              </h1>
              <p className="max-w-[55ch] text-[15px] text-ink-muted">
                {firstOpenIdx === -1
                  ? 'Every step on your path is done. Keep exploring roles that fit.'
                  : 'Pick a stone on your path below to see what to do next.'}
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
          </div>

          <div className="flex shrink-0 items-center sm:justify-end">
            <Link
              to="/candidate/profile"
              className="rounded-full"
              aria-label={`Profile completion ${summary.profile_completion}%. Open profile.`}
            >
              <ScoreRing
                value={summary.profile_completion}
                size={116}
                stroke={14}
                tone={summary.profile_completion >= 80 ? 'ok' : 'brand'}
                label="Profile ready"
              />
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* ClayPath + StepBubble */}
      <section className="space-y-4">
        <ClayPath
          steps={pathSteps}
          selectedId={activeStep.id}
          onSelect={setSelectedStepId}
        />
        <StepBubble
          title={activeStep.title}
          description={activeStep.description}
          actionLabel={activeStep.actionLabel}
          href={activeStep.href}
          state={activeStep.state}
        />
      </section>

      {/* Skill shelf */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Skill shelf</CardTitle>
            <CardDescription>
              Glossy mint means verified by evidence. Raw lilac is claimed. Dashed moulds are gaps.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasSkills && (
              <div className="flex items-center gap-1.5 text-[13px] font-bold">
                <Badge tone="ok" className="tabular-nums">
                  {summary.existing_skills.filter((s) => s.proof_status === 'verified').length} verified
                </Badge>
                {summary.missing_skills.length > 0 && (
                  <Badge tone="err" className="tabular-nums">
                    {summary.missing_skills.length} missing
                  </Badge>
                )}
              </div>
            )}
            <Link to="/candidate/skill-proof">
              <Button variant="secondary" size="sm">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Skill proof
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {!hasSkills ? (
            <EmptyState
              title="No skills on your shelf yet"
              description="Add skills in your profile or check a job description."
              action={
                <Link to="/candidate/profile">
                  <Button variant="secondary" size="sm">
                    Add skills
                  </Button>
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
              {summary.applications_count} tracked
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
                <div className="flex min-w-[100px] items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 px-3.5 py-2.5">
                  <span className="text-[14px] font-bold text-ink-muted">{stage.label}</span>
                  <span className="tabular-nums text-[18px] font-extrabold text-ink">
                    {statusCounts[stage.key] ?? 0}
                  </span>
                </div>
                {idx < FUNNEL_STAGES.length - 1 && (
                  <ChevronRight className="hidden h-4 w-4 text-ink-muted sm:block" aria-hidden="true" />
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
              <CardDescription>Small weekly steps to close skill gaps.</CardDescription>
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
                  <span className="text-[15px] font-bold text-ink">Active roadmap</span>
                  <span className="font-display text-[28px] leading-none text-brand tabular-nums">
                    {summary.active_roadmap_progress}%
                  </span>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-pill bg-clay-raw shadow-clay-pressed">
                  <div
                    className="h-full rounded-pill bg-clay-mint transition-all duration-500"
                    style={{ width: `${summary.active_roadmap_progress}%` }}
                  />
                </div>
              </div>
            ) : (
              <EmptyState
                title="No active roadmap"
                description="Create a weekly plan tailored to your missing skills."
                action={
                  <Link to="/candidate/roadmap">
                    <Button variant="secondary" size="sm">
                      Create roadmap
                    </Button>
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
              <EmptyState title="Nothing yet — pick your first stone above" />
            ) : (
              summary.recent_activity.map((ev, i) => (
                <Link
                  key={`${ev.type}-${i}`}
                  to={ev.href}
                  className="flex min-h-[48px] items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 px-3.5 py-2.5 text-[14px] transition-colors hover:bg-subtle"
                >
                  <span className="min-w-0 truncate font-bold text-ink">{ev.title}</span>
                  <span className="shrink-0 tabular-nums text-[13px] text-ink-muted">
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
            <CardDescription>Open roles synced from authorized boards.</CardDescription>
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
              description="Open Discovery to pull public roles or paste a job URL."
            />
          ) : (
            summary.recent_jobs.map((job) => (
              <div
                key={job.id}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-ink">{job.title}</p>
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
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-pill text-brand hover:bg-brand-soft"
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
