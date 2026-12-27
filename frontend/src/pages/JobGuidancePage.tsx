import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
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
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui'

interface RequirementItem {
  name: string
  reason?: string
}

interface GuidanceReport {
  id: string
  readiness_summary: string
  possessed_skills: string[]
  missing_mandatory_skills: string[]
  missing_preferred_skills: string[]
  skills_to_improve: string[]
  experience_gaps: string[]
  recommended_projects: Array<{ title: string; description: string; priority: string }>
  recommended_certifications: Array<{ name: string; issuer?: string; reason?: string }>
  action_items: Array<{ title: string; detail: string; priority: string; is_mandatory: boolean }>
  model_version: string
  created_at: string
}

interface TargetJobSummary {
  id: string
  title: string
  company_name: string | null
  industry: string | null
  source_type: string
  created_at: string
}

interface TargetJobDetail extends TargetJobSummary {
  parsed_requirements: {
    role_summary?: string
    mandatory_skills?: RequirementItem[]
    preferred_skills?: RequirementItem[]
    tools_and_technologies?: string[]
    education_qualifications?: string[]
    experience_requirements?: string[]
    responsibilities?: string[]
    important_keywords?: string[]
  }
  guidance_reports: GuidanceReport[]
}

export function JobGuidancePage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [industry, setIndustry] = useState('')
  const [level, setLevel] = useState('fresher')
  const [rawDesc, setRawDesc] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [rerunning, setRerunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TargetJobSummary | null>(null)

  const { data: jobs, isLoading: jobsLoading } = useQuery({
    queryKey: ['target-jobs', user?.id],
    queryFn: async (): Promise<TargetJobSummary[]> => {
      const res = await apiFetch('/api/v1/jobs', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load saved target jobs.')
      return (await res.json()) as TargetJobSummary[]
    },
    enabled: Boolean(user && accessToken),
  })

  const activeId = selectedId ?? jobs?.[0]?.id ?? null

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['target-job-detail', activeId],
    queryFn: async (): Promise<TargetJobDetail> => {
      const res = await apiFetch(`/api/v1/jobs/${activeId}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load job guidance report.')
      return (await res.json()) as TargetJobDetail
    },
    enabled: Boolean(user && accessToken && activeId),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in for job requirement guidance"
        description="Compare target roles or pasted job descriptions directly against your real profile."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/v1/jobs/analyze', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          company_name: company.trim() || null,
          industry: industry.trim() || null,
          experience_level: level,
          raw_description: rawDesc.trim() || null,
        }),
      })
      const payload = await res.json()
      if (!res.ok) {
        throw new Error(payload?.error?.message || 'Unable to analyze job requirements.')
      }
      setSelectedId(payload.id)
      setTitle('')
      setCompany('')
      setIndustry('')
      setRawDesc('')
      await queryClient.invalidateQueries({ queryKey: ['target-jobs', user.id] })
      await queryClient.invalidateQueries({ queryKey: ['target-job-detail', payload.id] })
      toast.success('Job requirements analyzed.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analysis failed.'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleRerun = async (id: string) => {
    setError(null)
    setRerunning(true)
    try {
      const res = await apiFetch(`/api/v1/jobs/${id}/guidance`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Unable to refresh guidance.')
      await queryClient.invalidateQueries({ queryKey: ['target-job-detail', id] })
      toast.success('Guidance refreshed with your latest profile.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Refresh failed.'
      setError(msg)
      toast.error(msg)
    } finally {
      setRerunning(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await apiFetch(`/api/v1/jobs/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        if (selectedId === deleteTarget.id) setSelectedId(null)
        await queryClient.invalidateQueries({ queryKey: ['target-jobs', user.id] })
        toast.success('Target job deleted.')
      } else {
        toast.error('Could not delete target job.')
      }
    } catch {
      toast.error('Network error while deleting target job.')
    } finally {
      setDeleteTarget(null)
    }
  }

  const latestReport = detail?.guidance_reports?.[0]

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Job guidance</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Enter a target role or paste a job description to separate mandatory requirements from
          optional nice-to-haves and spot real skill gaps.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-clay-sm border border-status-err/40 bg-status-errSoft p-3.5 text-sm font-medium text-status-err"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Analyze a target role</CardTitle>
          <CardDescription>
            Grounded in your saved profile and never invents requirements or skills.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Job role"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Backend Engineer"
              />
              <Input
                label="Company (optional)"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Corp"
              />
              <Input
                label="Industry (optional)"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="SaaS / FinTech"
              />
              <Select
                label="Experience level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              >
                <option value="student">Student / Intern</option>
                <option value="fresher">Fresher (0–1 yr)</option>
                <option value="entry">Entry-Level (1–2 yrs)</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
                <option value="career_switcher">Career Switcher</option>
              </Select>
            </div>
            <Textarea
              label="Job description (optional)"
              rows={4}
              value={rawDesc}
              onChange={(e) => setRawDesc(e.target.value)}
              placeholder="Paste the job description here — or leave blank for standard role expectations..."
            />
            <Button type="submit" loading={submitting}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Analyzing...' : 'Analyze requirements & gaps'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Saved target jobs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {jobsLoading && <Skeleton className="h-20 w-full rounded-clay-sm" />}
            {jobs && jobs.length === 0 && (
              <EmptyState title="No target jobs yet" />
            )}
            {jobs?.map((job) => (
              <div
                key={job.id}
                className={`flex items-center justify-between gap-2 rounded-clay-sm border p-3 ${
                  activeId === job.id
                    ? 'border-brand bg-brand-soft/50'
                    : 'border-line bg-canvas/55'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(job.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p className="truncate text-sm font-bold text-ink">{job.title}</p>
                  <p className="truncate text-[13px] text-ink-muted">
                    {job.company_name || 'General role'} ·{' '}
                    {job.source_type === 'pasted_jd' ? 'Pasted JD' : 'Role only'}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${job.title}`}
                  onClick={() => setDeleteTarget(job)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {detailLoading && <Skeleton className="h-64 w-full rounded-clay-md" />}
          {!detailLoading && (!detail || !latestReport) && (
            <EmptyState
              title="Select a target job"
              description="Requirement breakdowns and recommended projects will show up here."
            />
          )}
          {detail && latestReport && (
            <Card>
              <CardHeader className="flex-col items-start justify-between gap-3 space-y-0 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="font-display text-[22px]">{detail.title}</CardTitle>
                  <CardDescription>{latestReport.readiness_summary}</CardDescription>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  loading={rerunning}
                  onClick={() => void handleRerun(detail.id)}
                >
                  <RefreshCw className={`h-4 w-4 ${rerunning ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Refresh
                </Button>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <p className="text-sm font-bold text-ink">Skills you already have</p>
                  <div className="flex flex-wrap gap-1.5">
                    {latestReport.possessed_skills.length === 0 ? (
                      <span className="text-[14px] text-ink-muted">
                        None matched yet — update your profile skills.
                      </span>
                    ) : (
                      latestReport.possessed_skills.map((s) => (
                        <Badge key={s} tone="ok">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {s}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-clay-sm border border-status-err/40 bg-status-errSoft/45 p-3.5">
                    <p className="mb-2 text-sm font-bold text-status-err">
                      Missing · mandatory
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {latestReport.missing_mandatory_skills.length === 0 ? (
                        <span className="text-[14px] text-status-ok">No mandatory skill gaps!</span>
                      ) : (
                        latestReport.missing_mandatory_skills.map((s) => (
                          <Badge key={s} tone="err">{s}</Badge>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-clay-sm border border-dashed border-status-warn/50 bg-status-warnSoft/45 p-3.5">
                    <p className="mb-2 text-sm font-bold text-status-warn">
                      Missing · preferred
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {latestReport.missing_preferred_skills.length === 0 ? (
                        <span className="text-[14px] text-ink-muted">All preferred skills covered.</span>
                      ) : (
                        latestReport.missing_preferred_skills.map((s) => (
                          <Badge key={s} tone="warn">{s}</Badge>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {latestReport.recommended_projects.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-bold text-ink">Recommended projects</p>
                    {latestReport.recommended_projects.map((p, idx) => (
                      <div
                        key={idx}
                        className="rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-ink">{p.title}</span>
                          <Badge tone="neutral">{p.priority}</Badge>
                        </div>
                        <p className="mt-1 text-[14px] text-ink-muted">{p.description}</p>
                      </div>
                    ))}
                  </div>
                )}

                {latestReport.action_items.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-bold text-ink">Action plan</p>
                    {latestReport.action_items.map((a, idx) => (
                      <div
                        key={idx}
                        className="rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink">{a.title}</span>
                          <Badge tone={a.is_mandatory ? 'err' : 'neutral'}>
                            {a.is_mandatory ? 'Mandatory' : 'Optional'}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[14px] text-ink-muted">{a.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete target job?"
        description={
          deleteTarget ? `Remove "${deleteTarget.title}" and its guidance reports?` : ''
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
