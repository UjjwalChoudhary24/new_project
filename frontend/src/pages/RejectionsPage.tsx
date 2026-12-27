import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Sparkles, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface RejectionReport {
  id: string
  company_name: string | null
  job_role: string | null
  determination_status: 'confirmed_reasons_found' | 'possible_only' | 'insufficient_evidence'
  confirmed_reasons: Array<{ reason: string; exact_quote: string }>
  possible_reasons: Array<{ reason: string; rationale: string; source?: string }>
  recommendations: string[]
  confidence_note: string
  model_version: string
  created_at: string
}

export function RejectionsPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [emailText, setEmailText] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: reports, isLoading } = useQuery({
    queryKey: ['rejection-analyses', user?.id],
    queryFn: async (): Promise<RejectionReport[]> => {
      const res = await apiFetch('/api/v1/rejections', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load rejection analyses.')
      return (await res.json()) as RejectionReport[]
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
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to analyze rejection emails</h1>
            <p className="text-sm text-ink-muted">
              Every confirmed reason is programmatically verified against verbatim quotes in your email — never fabricated.
            </p>
          </div>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const selected = reports?.find((r) => r.id === activeId) ?? reports?.[0] ?? null

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault()
    if (emailText.trim().length < 15) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/v1/rejections/analyze-email', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          company_name: company.trim() || null,
          job_role: role.trim() || null,
          raw_email_text: emailText.trim(),
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Analysis failed.')
      setActiveId(payload.id)
      setCompany('')
      setRole('')
      setEmailText('')
      await queryClient.invalidateQueries({ queryKey: ['rejection-analyses', user.id] })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/v1/rejections/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) {
      if (activeId === id) setActiveId(null)
      await queryClient.invalidateQueries({ queryKey: ['rejection-analyses', user.id] })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          AI Rejection Intelligence
        </h1>
        <p className="text-sm text-ink-muted">
          Strictly separates quote-verified confirmed reasons from AI possibilities. If an email is
          generic, HireProof honestly reports that the actual reason cannot be determined.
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
          <CardTitle>Analyze Rejection Email</CardTitle>
          <CardDescription>Paste the full rejection email or recruiter feedback text.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAnalyze} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company (optional)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role (optional)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            </div>
            <textarea
              required
              minLength={15}
              rows={5}
              value={emailText}
              onChange={(e) => setEmailText(e.target.value)}
              placeholder="Paste the rejection email content here…"
              className="w-full rounded-lg border border-line bg-canvas p-3 text-sm"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              <Sparkles className="h-3.5 w-3.5" />
              {submitting ? 'Verifying quotes & analyzing…' : 'Analyze Rejection Email'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Analysis History</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-20 w-full rounded-lg" />}
            {reports && reports.length === 0 && (
              <p className="text-xs text-ink-muted">No rejection analyses yet.</p>
            )}
            {reports?.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                  selected?.id === r.id ? 'border-brand bg-brand-soft/40' : 'border-line bg-canvas'
                }`}
              >
                <button type="button" onClick={() => setActiveId(r.id)} className="min-w-0 flex-1 text-left">
                  <p className="truncate font-semibold text-ink">{r.company_name || 'Unknown Company'}</p>
                  <p className="truncate text-ink-muted">{r.job_role || 'Role not specified'}</p>
                </button>
                <button type="button" onClick={() => void handleDelete(r.id)} className="text-ink-faint hover:text-status-err">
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
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">
                    {selected.company_name || 'Rejection Analysis'}
                    {selected.job_role ? ` — ${selected.job_role}` : ''}
                  </CardTitle>
                  <Badge
                    tone={
                      selected.determination_status === 'confirmed_reasons_found'
                        ? 'ok'
                        : selected.determination_status === 'possible_only'
                          ? 'warn'
                          : 'neutral'
                    }
                  >
                    {selected.determination_status.replace(/_/g, ' ')}
                  </Badge>
                </div>
                <CardDescription>{selected.confidence_note}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-status-ok/30 bg-status-okSoft/40 p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 font-semibold text-status-ok">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmed Reasons (Verified Quotes)
                  </p>
                  {selected.confirmed_reasons.length === 0 ? (
                    <p className="text-ink-muted">None verified verbatim in this email.</p>
                  ) : (
                    selected.confirmed_reasons.map((c, i) => (
                      <div key={i} className="mb-2 space-y-1">
                        <p className="font-medium text-ink">{c.reason}</p>
                        <blockquote className="break-words border-l-2 border-status-ok pl-2 italic text-ink-muted">
                          &ldquo;{c.exact_quote}&rdquo;
                        </blockquote>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-lg border border-status-warn/30 bg-status-warnSoft/40 p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 font-semibold text-status-warn">
                    <HelpCircle className="h-3.5 w-3.5" />
                    AI-Generated Possibilities
                  </p>
                  {selected.possible_reasons.length === 0 ? (
                    <p className="text-ink-muted">Insufficient evidence for hypotheses.</p>
                  ) : (
                    selected.possible_reasons.map((p, i) => (
                      <div key={i} className="mb-2 space-y-0.5">
                        <p className="font-medium text-ink">{p.reason}</p>
                        <p className="text-ink-muted">{p.rationale}</p>
                      </div>
                    ))
                  )}
                </div>

                {selected.recommendations.length > 0 && (
                  <div className="sm:col-span-2">
                    <p className="mb-1.5 font-semibold text-ink">Next Steps</p>
                    <ul className="list-disc space-y-1 pl-4 text-ink-muted">
                      {selected.recommendations.map((rec, idx) => <li key={idx}>{rec}</li>)}
                    </ul>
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
