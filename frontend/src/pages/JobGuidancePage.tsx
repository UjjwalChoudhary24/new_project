import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Compass, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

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

  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [industry, setIndustry] = useState('')
  const [level, setLevel] = useState('fresher')
  const [rawDesc, setRawDesc] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [rerunning, setRerunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Compass className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">
              Sign in to run AI Job Requirement Guidance
            </h1>
            <p className="text-sm text-ink-muted">
              Compare target roles or pasted job descriptions directly against your real Candidate Profile.
            </p>
          </div>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.')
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh failed.')
    } finally {
      setRerunning(false)
    }
  }

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/v1/jobs/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) {
      if (selectedId === id) setSelectedId(null)
      await queryClient.invalidateQueries({ queryKey: ['target-jobs', user.id] })
    }
  }

  const latestReport = detail?.guidance_reports?.[0]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          AI Job Requirement Guidance
        </h1>
        <p className="text-sm text-ink-muted">
          Enter a target job role, company, or paste a job description to separate mandatory
          requirements from optional recommendations and spot real skill gaps.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-status-err/30 bg-status-errSoft p-3.5 text-xs text-status-err"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Analyze a Target Role or Job Description</CardTitle>
          <CardDescription>
            Analysis is grounded in your Candidate Profile and never invents requirements or skills.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAnalyze} className="space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Job Role (e.g. Backend Engineer)"
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm text-ink outline-none focus:border-brand"
              />
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Target Company (optional)"
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm text-ink outline-none focus:border-brand"
              />
              <input
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="Industry (optional)"
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm text-ink outline-none focus:border-brand"
              />
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
              >
                <option value="student">Student / Intern</option>
                <option value="fresher">Fresher (0–1 yr)</option>
                <option value="entry">Entry-Level (1–2 yrs)</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
                <option value="career_switcher">Career Switcher</option>
              </select>
            </div>
            <textarea
              rows={4}
              value={rawDesc}
              onChange={(e) => setRawDesc(e.target.value)}
              placeholder="Paste the job description here (optional — leave blank for standard role expectations)..."
              className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink outline-none focus:border-brand"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              <Sparkles className="h-3.5 w-3.5" />
              {submitting ? 'Analyzing requirements…' : 'Analyze Requirements & Skill Gaps'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Saved Target Jobs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {jobsLoading && <Skeleton className="h-20 w-full rounded-lg" />}
            {jobs && jobs.length === 0 && (
              <p className="text-xs text-ink-muted">No target jobs analyzed yet.</p>
            )}
            {jobs?.map((job) => (
              <div
                key={job.id}
                className={`flex items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                  activeId === job.id ? 'border-brand bg-brand-soft/40' : 'border-line bg-canvas'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(job.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-semibold text-ink">{job.title}</p>
                  <p className="truncate text-ink-muted">
                    {job.company_name || 'General role'} • {job.source_type === 'pasted_jd' ? 'Pasted JD' : 'Role only'}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${job.title}`}
                  onClick={() => void handleDelete(job.id)}
                  className="text-ink-faint hover:text-status-err"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {detailLoading && <Skeleton className="h-64 w-full rounded-xl" />}
          {detail && latestReport && (
            <>
              <Card>
                <CardHeader className="flex-col items-start justify-between gap-3 space-y-0 sm:flex-row">
                  <div className="min-w-0">
                    <CardTitle className="text-base">{detail.title}</CardTitle>
                    <CardDescription>{latestReport.readiness_summary}</CardDescription>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="shrink-0"
                    disabled={rerunning}
                    onClick={() => void handleRerun(detail.id)}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? 'animate-spin' : ''}`} />
                    Re-run with Profile
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div>
                    <p className="mb-1.5 font-semibold text-ink">Skills You Already Have</p>
                    <div className="flex flex-wrap gap-1.5">
                      {latestReport.possessed_skills.length === 0 && (
                        <span className="text-ink-muted">None matched yet — update your Profile skills.</span>
                      )}
                      {latestReport.possessed_skills.map((s) => (
                        <Badge key={s} tone="ok">
                          <CheckCircle2 className="h-3 w-3" />
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-status-err/25 bg-status-errSoft/40 p-3">
                      <p className="mb-1.5 font-semibold text-status-err">
                        Missing — Mandatory Requirements
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {latestReport.missing_mandatory_skills.length === 0 ? (
                          <span className="text-status-ok">No mandatory skill gaps!</span>
                        ) : (
                          latestReport.missing_mandatory_skills.map((s) => (
                            <Badge key={s} tone="err">{s}</Badge>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-status-warn/25 bg-status-warnSoft/40 p-3">
                      <p className="mb-1.5 font-semibold text-status-warn">
                        Missing — Optional / Preferred
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {latestReport.missing_preferred_skills.length === 0 ? (
                          <span className="text-ink-muted">All preferred skills covered.</span>
                        ) : (
                          latestReport.missing_preferred_skills.map((s) => (
                            <Badge key={s} tone="warn">{s}</Badge>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {latestReport.recommended_projects.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-ink">Recommended Projects</p>
                      <div className="space-y-2">
                        {latestReport.recommended_projects.map((p, idx) => (
                          <div key={idx} className="rounded-lg border border-line bg-canvas p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink">{p.title}</span>
                              <Badge tone="neutral">{p.priority}</Badge>
                            </div>
                            <p className="mt-1 text-ink-muted">{p.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {latestReport.action_items.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-ink">Action Plan</p>
                      <div className="space-y-2">
                        {latestReport.action_items.map((a, idx) => (
                          <div key={idx} className="rounded-lg border border-line bg-canvas p-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink">{a.title}</span>
                              <Badge tone={a.is_mandatory ? 'err' : 'neutral'}>
                                {a.is_mandatory ? 'Mandatory' : 'Optional'}
                              </Badge>
                            </div>
                            <p className="mt-1 text-ink-muted">{a.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
