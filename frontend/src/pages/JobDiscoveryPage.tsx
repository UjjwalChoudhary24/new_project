import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, ExternalLink, Plus, Search, Sparkles } from 'lucide-react'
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
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui'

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
  const toast = useToast()

  const [searchQ, setSearchQ] = useState('')
  const [manualTitle, setManualTitle] = useState('')
  const [manualCompany, setManualCompany] = useState('')
  const [manualPlatform, setManualPlatform] = useState('LinkedIn')
  const [manualUrl, setManualUrl] = useState('')
  const [manualDesc, setManualDesc] = useState('')
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [matchingId, setMatchingId] = useState<string | null>(null)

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

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to discover & match jobs"
        description="Browse open roles or save listings from LinkedIn, Indeed, Naukri, Wellfound, or Internshala."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const handleManual = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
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
      toast.success('Job listing saved.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submission failed.')
    } finally {
      setBusy(false)
    }
  }

  const toggleSave = async (job: DiscoveredJob) => {
    try {
      const res = await apiFetch(`/api/v1/discovery/jobs/${job.id}/save`, {
        method: job.is_saved ? 'DELETE' : 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        toast.error('Could not update bookmark.')
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['discovered-jobs', user.id] })
      toast.success(job.is_saved ? 'Removed bookmark.' : 'Job bookmarked.')
    } catch {
      toast.error('Network error while updating bookmark.')
    }
  }

  const handleMatch = async (jobId: string) => {
    setMatchingId(jobId)
    try {
      const res = await apiFetch(`/api/v1/discovery/jobs/${jobId}/match`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        toast.error('Could not score this job match.')
        return
      }
      setMatchResult((await res.json()) as MatchResult)
      toast.info('Match summary updated above.')
    } catch {
      toast.error('Network error while matching job.')
    } finally {
      setMatchingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Job discovery</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Browse discovered openings, match roles against your profile, or save links from your
          preferred job boards.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Save a job link</CardTitle>
          <CardDescription>
            Paste roles from LinkedIn, Indeed, Naukri, Wellfound, Internshala, or a company site.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleManual(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Job title"
                required
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Backend Engineer"
              />
              <Input
                label="Company"
                required
                value={manualCompany}
                onChange={(e) => setManualCompany(e.target.value)}
                placeholder="Acme Corp"
              />
              <Select
                label="Platform"
                value={manualPlatform}
                onChange={(e) => setManualPlatform(e.target.value)}
              >
                <option>LinkedIn</option>
                <option>Indeed</option>
                <option>Naukri</option>
                <option>Wellfound</option>
                <option>Internshala</option>
                <option>Company Site</option>
              </Select>
            </div>
            <Input
              label="Listing URL"
              required
              type="url"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://..."
            />
            <Textarea
              label="Job description"
              required
              rows={3}
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
              placeholder="Paste the job description..."
            />
            <Button type="submit" loading={busy}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Save job
            </Button>
          </form>
        </CardContent>
      </Card>

      {matchResult && (
        <Card className="border-2 border-brand/50">
          <CardHeader>
            <CardTitle>Profile match summary</CardTitle>
            <CardDescription>{matchResult.suitability_summary}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {matchResult.matching_skills.map((s) => (
              <Badge key={s} tone="ok">Matched: {s}</Badge>
            ))}
            {matchResult.missing_mandatory_skills.map((s) => (
              <Badge key={s} tone="err">Missing: {s}</Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-col items-stretch justify-between gap-3 space-y-0 sm:flex-row sm:items-end">
          <CardTitle>Discovered &amp; saved jobs</CardTitle>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Search jobs"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search title, company, location..."
              className="pl-10"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && <Skeleton className="h-24 w-full rounded-clay-sm" />}
          {!isLoading && jobs && jobs.length === 0 && (
            <EmptyState
              title="No jobs found"
              description="Save a job URL above or clear your search filter."
            />
          )}
          {jobs?.map((job) => (
            <div
              key={job.id}
              className="flex flex-col justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words text-base font-bold text-ink">{job.title}</span>
                  <Badge tone="neutral">{job.source_name}</Badge>
                  {job.work_mode && <Badge tone="brand">{job.work_mode}</Badge>}
                </div>
                <p className="text-[14px] text-ink-muted">
                  {job.company_name}
                  {job.location ? ` · ${job.location}` : ''}
                  {job.salary_text ? ` · ${job.salary_text}` : ''}
                </p>
                {job.extracted_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {job.extracted_skills.slice(0, 8).map((s) => (
                      <Badge key={s} tone="neutral">{s}</Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={matchingId === job.id}
                  onClick={() => void handleMatch(job.id)}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Match
                </Button>
                <Button
                  variant={job.is_saved ? 'primary' : 'quiet'}
                  size="sm"
                  aria-label={job.is_saved ? `Remove bookmark for ${job.title}` : `Bookmark ${job.title}`}
                  onClick={() => void toggleSave(job)}
                >
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                </Button>
                <a
                  href={job.apply_url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${job.title} listing`}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-pill text-brand hover:bg-brand-soft"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
