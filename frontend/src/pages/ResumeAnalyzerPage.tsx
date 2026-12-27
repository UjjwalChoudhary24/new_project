import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, FileSearch, Sparkles, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface DocOption {
  id: string
  original_filename: string
  parse_status: string
}

interface AnalysisReport {
  id: string
  job_title: string
  compatibility_score: number
  score_disclaimer: string
  sub_scores: Record<string, number>
  matching_skills: string[]
  missing_mandatory_skills: string[]
  missing_preferred_skills: string[]
  weak_sections: string[]
  missing_information: string[]
  recommendations: Array<{ title: string; detail: string; priority: string; section: string }>
  readability_warnings: string[]
  model_version: string
  created_at: string
}

export function ResumeAnalyzerPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const [documentId, setDocumentId] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [jobDesc, setJobDesc] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)

  const { data: docs } = useQuery({
    queryKey: ['uploaded-documents', user?.id],
    queryFn: async (): Promise<DocOption[]> => {
      const res = await apiFetch('/api/v1/documents', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) return []
      return (await res.json()) as DocOption[]
    },
    enabled: Boolean(user && accessToken),
  })

  const { data: analyses, isLoading } = useQuery({
    queryKey: ['resume-analyses', user?.id],
    queryFn: async (): Promise<AnalysisReport[]> => {
      const res = await apiFetch('/api/v1/analyses', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load analyses.')
      return (await res.json()) as AnalysisReport[]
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
              <FileSearch className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to analyze your resume</h1>
            <p className="text-sm text-ink-muted">
              Get an honest OpportuneX Compatibility Estimate with sub-score breakdowns and priority fixes.
            </p>
          </div>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const parsedDocs = docs?.filter((d) => d.parse_status === 'parsed') ?? []
  const selected = analyses?.find((a) => a.id === activeId) ?? analyses?.[0] ?? null

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault()
    if (!documentId || !jobTitle.trim() || jobDesc.trim().length < 20) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/v1/analyses/resume', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          document_id: documentId,
          job_title: jobTitle.trim(),
          job_description: jobDesc.trim(),
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Resume analysis failed.')
      setActiveId(payload.id)
      await queryClient.invalidateQueries({ queryKey: ['resume-analyses', user.id] })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/v1/analyses/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) {
      if (activeId === id) setActiveId(null)
      await queryClient.invalidateQueries({ queryKey: ['resume-analyses', user.id] })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">AI Resume Analyzer</h1>
        <p className="text-sm text-ink-muted">
          Compare a parsed resume against a job description to get a transparent OpportuneX
          Compatibility Estimate — never claiming to be a company&apos;s internal ATS score.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-status-err/30 bg-status-errSoft p-3.5 text-xs text-status-err">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Run Compatibility Estimate</CardTitle>
          <CardDescription>
            Upload a resume on the <Link to="/candidate/documents" className="text-brand underline">Documents</Link> page first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAnalyze} className="space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <select
                required
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs"
              >
                <option value="">Select a parsed resume…</option>
                {parsedDocs.map((d) => (
                  <option key={d.id} value={d.id}>{d.original_filename}</option>
                ))}
              </select>
              <input
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Target Job Title"
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm"
              />
            </div>
            <textarea
              required
              minLength={20}
              rows={4}
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Paste the full target job description here (at least 20 characters)…"
              className="w-full rounded-lg border border-line bg-canvas p-3 text-sm"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              <Sparkles className="h-3.5 w-3.5" />
              {submitting ? 'Analyzing resume…' : 'Analyze Resume'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Analysis History</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-20 w-full rounded-lg" />}
            {analyses && analyses.length === 0 && (
              <p className="text-xs text-ink-muted">No analyses run yet.</p>
            )}
            {analyses?.map((a) => (
              <div
                key={a.id}
                className={`flex items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                  selected?.id === a.id ? 'border-brand bg-brand-soft/40' : 'border-line bg-canvas'
                }`}
              >
                <button type="button" onClick={() => setActiveId(a.id)} className="min-w-0 flex-1 text-left">
                  <p className="truncate font-semibold text-ink">{a.job_title}</p>
                  <p className="text-ink-muted tabular-nums">Estimate: {a.compatibility_score}/100</p>
                </button>
                <button type="button" onClick={() => void handleDelete(a.id)} className="text-ink-faint hover:text-status-err">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          {selected && (
            <Card>
              <CardHeader>
                <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
                  <div className="min-w-0">
                    <CardTitle className="text-base">{selected.job_title}</CardTitle>
                    <CardDescription>{selected.score_disclaimer}</CardDescription>
                  </div>
                  <div className="shrink-0 rounded-xl bg-brand-soft px-3.5 py-2 text-center">
                    <p className="text-[13px] font-medium uppercase text-brand">Estimate</p>
                    <p className="text-2xl font-bold text-brand tabular-nums">
                      {selected.compatibility_score}
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {Object.entries(selected.sub_scores).map(([key, val]) => (
                    <div key={key} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="capitalize text-ink-muted">{key.replace(/_/g, ' ')}</span>
                        <span className="font-semibold text-ink tabular-nums">{val}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="w-full font-semibold text-ink">Matching Skills</span>
                  {selected.matching_skills.map((s) => <Badge key={s} tone="ok">{s}</Badge>)}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="w-full font-semibold text-status-err">Missing Mandatory Skills</span>
                  {selected.missing_mandatory_skills.map((s) => <Badge key={s} tone="err">{s}</Badge>)}
                </div>

                {selected.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <span className="font-semibold text-ink">Priority Recommendations</span>
                    {selected.recommendations.map((r, i) => (
                      <div key={i} className="rounded-lg border border-line bg-canvas p-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">{r.title}</span>
                          <Badge tone={r.priority === 'high' ? 'err' : r.priority === 'medium' ? 'warn' : 'neutral'}>
                            {r.priority}
                          </Badge>
                        </div>
                        <p className="mt-1 text-ink-muted">{r.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
