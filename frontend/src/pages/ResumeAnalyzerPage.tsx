import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Sparkles, Trash2 } from 'lucide-react'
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
  ScoreRing,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui'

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
  const toast = useToast()

  const [documentId, setDocumentId] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [jobDesc, setJobDesc] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AnalysisReport | null>(null)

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

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to analyze your resume"
        description="Get an honest compatibility estimate with clear sub-score breakdowns and priority fixes."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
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
      toast.success('Resume compatibility estimate ready.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analysis failed.'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await apiFetch(`/api/v1/analyses/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        if (activeId === deleteTarget.id) setActiveId(null)
        await queryClient.invalidateQueries({ queryKey: ['resume-analyses', user.id] })
        toast.success('Analysis deleted.')
      } else {
        toast.error('Could not delete analysis.')
      }
    } catch {
      toast.error('Network error while deleting analysis.')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Resume analyzer</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Compare a parsed resume against a job description for an honest compatibility estimate —
          never claiming to be an employer&apos;s internal ATS score.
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
          <CardTitle>Run compatibility estimate</CardTitle>
          <CardDescription>
            Upload a resume on the{' '}
            <Link to="/candidate/documents" className="font-bold text-brand hover:underline">
              Documents
            </Link>{' '}
            page first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Parsed resume"
                required
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
              >
                <option value="">Select a parsed resume...</option>
                {parsedDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.original_filename}
                  </option>
                ))}
              </Select>
              <Input
                label="Target job title"
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Backend Engineer"
              />
            </div>
            <Textarea
              label="Target job description"
              required
              minLength={20}
              rows={4}
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Paste the full job description here (at least 20 characters)..."
            />
            <Button type="submit" loading={submitting}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Analyzing resume...' : 'Analyze resume'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-20 w-full rounded-clay-sm" />}
            {analyses && analyses.length === 0 && (
              <EmptyState title="No analyses yet" />
            )}
            {analyses?.map((a) => (
              <div
                key={a.id}
                className={`flex items-center justify-between gap-2 rounded-clay-sm border p-3 ${
                  selected?.id === a.id
                    ? 'border-brand bg-brand-soft/50'
                    : 'border-line bg-canvas/55'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(a.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p className="truncate text-sm font-bold text-ink">{a.job_title}</p>
                  <p className="tabular-nums text-[13px] text-ink-muted">
                    Estimate: {a.compatibility_score}/100
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${a.job_title} analysis`}
                  onClick={() => setDeleteTarget(a)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          {!selected ? (
            <EmptyState
              title="Select an analysis to view details"
              description="Sub-scores, matching skills, and priority fixes appear here."
            />
          ) : (
            <Card>
              <CardHeader className="flex-col items-start justify-between gap-4 space-y-0 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="font-display text-[22px]">{selected.job_title}</CardTitle>
                  <CardDescription>{selected.score_disclaimer}</CardDescription>
                </div>
                <ScoreRing
                  value={selected.compatibility_score}
                  size={96}
                  stroke={12}
                  tone={selected.compatibility_score >= 75 ? 'ok' : 'brand'}
                  label="Estimate"
                />
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  {Object.entries(selected.sub_scores).map(([key, val]) => (
                    <div key={key} className="space-y-1.5">
                      <div className="flex justify-between text-[14px]">
                        <span className="capitalize text-ink-muted">{key.replace(/_/g, ' ')}</span>
                        <span className="font-bold text-ink tabular-nums">{val}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-pill bg-clay-raw shadow-clay-pressed">
                        <div
                          className="h-full rounded-pill bg-brand transition-all duration-300"
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-bold text-ink">Matching skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.matching_skills.length === 0 ? (
                      <span className="text-[14px] text-ink-muted">No matching skills detected.</span>
                    ) : (
                      selected.matching_skills.map((s) => (
                        <Badge key={s} tone="ok">{s}</Badge>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-bold text-status-err">Missing mandatory skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.missing_mandatory_skills.length === 0 ? (
                      <span className="text-[14px] text-status-ok">No mandatory gaps found.</span>
                    ) : (
                      selected.missing_mandatory_skills.map((s) => (
                        <Badge key={s} tone="err">{s}</Badge>
                      ))
                    )}
                  </div>
                </div>

                {selected.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-bold text-ink">Priority recommendations</p>
                    {selected.recommendations.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink">{r.title}</span>
                          <Badge
                            tone={
                              r.priority === 'high'
                                ? 'err'
                                : r.priority === 'medium'
                                  ? 'warn'
                                  : 'neutral'
                            }
                          >
                            {r.priority}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[14px] text-ink-muted">{r.detail}</p>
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
        title="Delete analysis?"
        description={
          deleteTarget ? `Remove the compatibility check for "${deleteTarget.job_title}"?` : ''
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
