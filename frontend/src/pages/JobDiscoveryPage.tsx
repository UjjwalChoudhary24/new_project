import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, ExternalLink, Globe, Plus, Sparkles } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface DiscoveredJob {
  id: string
  source_name: string
  source_slug: string
  title: string
  company_name: string
  location: string | null
  work_mode: string | null
  salary_text: string | null
  apply_url: string
  extracted_skills: string[]
  is_saved: boolean
}

interface MatchResult {
  job_listing_id: string
  matching_skills: string[]
  missing_mandatory_skills: string[]
  suitability_summary: string
}

export function JobDiscoveryPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const [searchQ, setSearchQ] = useState('')
  const [manualTitle, setManualTitle] = useState('')
  const [manualCompany, setManualCompany] = useState('')
  const [manualPlatform, setManualPlatform] = useState('LinkedIn')
  const [manualUrl, setManualUrl] = useState('')
  const [manualDesc, setManualDesc] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: jobs, isLoading } = useQuery({
    queryKey: ['discovered-jobs', user?.id, searchQ],
    queryFn: async (): Promise<DiscoveredJob[]> => {
      const qs = searchQ.trim() ? `?q=${encodeURIComponent(searchQ.trim())}` : ''
      const res = await apiFetch(`/api/v1/discovery/jobs${qs}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load jobs.')
      return (await res.json()) as DiscoveredJob[]
    },
    enabled: Boolean(user && accessToken),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Globe className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to discover &amp; match jobs</h1>
            <p className="text-sm text-ink-muted">
              Browse curated job listings or save opportunities from LinkedIn, Indeed, Naukri, Wellfound, or Internshala.
            </p>
          </div>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const handleManual = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setFeedback(null)
    try {
      const res = await apiFetch('/api/v1/discovery/manual', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          platform_label: manualPlatform,
          title: manualTitle.trim(),
          company_name: manualCompany.trim(),
          apply_url: manualUrl.trim(),
          raw_description: manualDesc.trim(),
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Submission failed.')
      setManualTitle('')
      setManualCompany('')
      setManualUrl('')
      setManualDesc('')
      await queryClient.invalidateQueries({ queryKey: ['discovered-jobs', user.id] })
      setFeedback({ tone: 'ok', text: 'Saved candidate-submitted job listing.' })
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Submission failed.' })
    } finally {
      setBusy(false)
    }
  }

  const toggleSave = async (job: DiscoveredJob) => {
    await apiFetch(`/api/v1/discovery/jobs/${job.id}/save`, {
      method: job.is_saved ? 'DELETE' : 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    await queryClient.invalidateQueries({ queryKey: ['discovered-jobs', user.id] })
  }

  const handleMatch = async (jobId: string) => {
    const res = await apiFetch(`/api/v1/discovery/jobs/${jobId}/match`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) setMatchResult((await res.json()) as MatchResult)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">AI Job Discovery</h1>
        <p className="text-sm text-ink-muted">
          Browse discovered openings, match roles against your profile, or save job links from your preferred boards.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-status-ok/30 bg-status-okSoft text-status-ok'
              : 'border-status-err/30 bg-status-errSoft text-status-err'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Submit Job URL (LinkedIn / Indeed / Naukri / Wellfound / Internshala)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleManual} className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-3">
              <input required value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} placeholder="Job Title" className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs" />
              <input required value={manualCompany} onChange={(e) => setManualCompany(e.target.value)} placeholder="Company" className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs" />
              <select value={manualPlatform} onChange={(e) => setManualPlatform(e.target.value)} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs">
                <option>LinkedIn</option>
                <option>Indeed</option>
                <option>Naukri</option>
                <option>Wellfound</option>
                <option>Internshala</option>
                <option>Company Site</option>
              </select>
            </div>
            <input required type="url" value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="https://..." className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-xs" />
            <textarea required rows={2} value={manualDesc} onChange={(e) => setManualDesc(e.target.value)} placeholder="Paste job description..." className="w-full rounded-lg border border-line bg-canvas p-2 text-xs" />
            <Button type="submit" size="sm" disabled={busy}>
              <Plus className="h-3.5 w-3.5" />
              Save Job
            </Button>
          </form>
        </CardContent>
      </Card>

      {matchResult && (
        <Card className="border-brand/40">
          <CardHeader>
            <CardTitle>Profile Match Summary</CardTitle>
            <CardDescription>{matchResult.suitability_summary}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-xs">
            {matchResult.matching_skills.map((s) => <Badge key={s} tone="ok">Matched: {s}</Badge>)}
            {matchResult.missing_mandatory_skills.map((s) => <Badge key={s} tone="err">Missing: {s}</Badge>)}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-col items-stretch justify-between gap-2 space-y-0 sm:flex-row sm:items-center">
          <CardTitle>Discovered &amp; Submitted Jobs</CardTitle>
          <input
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search title, company, location…"
            className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-xs sm:h-8 sm:w-64"
          />
        </CardHeader>
        <CardContent className="space-y-2.5">
          {isLoading && <Skeleton className="h-24 w-full rounded-lg" />}
          {jobs && jobs.length === 0 && (
            <p className="text-xs text-ink-muted">No jobs yet — submit a job URL above or check back once new roles are synced.</p>
          )}
          {jobs?.map((job) => (
            <div key={job.id} className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-canvas p-3.5 text-xs sm:flex-row sm:items-center">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words text-sm font-semibold text-ink">{job.title}</span>
                  <Badge tone="neutral">{job.source_name}</Badge>
                  {job.work_mode && <Badge tone="brand">{job.work_mode}</Badge>}
                </div>
                <p className="text-ink-muted">
                  {job.company_name}{job.location ? ` • ${job.location}` : ''}{job.salary_text ? ` • ${job.salary_text}` : ''}
                </p>
                {job.extracted_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {job.extracted_skills.slice(0, 8).map((s) => <Badge key={s} tone="neutral">{s}</Badge>)}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => void handleMatch(job.id)}>
                  <Sparkles className="h-3.5 w-3.5" />
                  Match
                </Button>
                <Button variant={job.is_saved ? 'primary' : 'ghost'} size="sm" onClick={() => void toggleSave(job)}>
                  <Bookmark className="h-3.5 w-3.5" />
                </Button>
                <a href={job.apply_url} target="_blank" rel="noreferrer">
                  <Button variant="ghost" size="sm">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </a>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
