import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, HelpCircle, Quote, Sparkles, Trash2 } from 'lucide-react'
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
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui'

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
  const toast = useToast()

  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [emailText, setEmailText] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RejectionReport | null>(null)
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

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        hideBuddy
        title="Sign in to review rejection emails"
        description="We separate direct quotes from the email from possible AI suggestions."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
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
      toast.success('Email checked.')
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
      const res = await apiFetch(`/api/v1/rejections/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        if (activeId === deleteTarget.id) setActiveId(null)
        await queryClient.invalidateQueries({ queryKey: ['rejection-analyses', user.id] })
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
        <h1 className="font-display text-[31px] leading-tight text-ink">Rejection insights</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Rejections are hard to read. We calmly separate what the email actually said from
          possible guesses — and tell you honestly when an email is generic.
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
          <CardTitle>Check a rejection email</CardTitle>
          <CardDescription>Paste the full message or recruiter feedback below.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Company (optional)"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Corp"
              />
              <Input
                label="Role (optional)"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Backend Engineer"
              />
            </div>
            <Textarea
              label="Rejection email text"
              required
              minLength={15}
              rows={5}
              value={emailText}
              onChange={(e) => setEmailText(e.target.value)}
              placeholder="Paste the message here..."
            />
            <Button type="submit" loading={submitting}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Checking quotes...' : 'Analyze email'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Past checks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-20 w-full rounded-clay-sm" />}
            {reports && reports.length === 0 && (
              <EmptyState hideBuddy title="No emails checked yet" />
            )}
            {reports?.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-2 rounded-clay-sm border p-3 ${
                  selected?.id === r.id
                    ? 'border-brand bg-brand-soft/60'
                    : 'border-line bg-canvas/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(r.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p className="truncate text-sm font-semibold text-ink">
                    {r.company_name || 'Unknown company'}
                  </p>
                  <p className="truncate text-[13px] text-ink-muted">
                    {r.job_role || 'Role not specified'}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${r.company_name || 'analysis'}`}
                  onClick={() => setDeleteTarget(r)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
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
                  <CardTitle className="text-lg">
                    {selected.company_name || 'Rejection check'}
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
              <CardContent className="grid gap-4 sm:grid-cols-2">
                {/* Confirmed zone: solid border */}
                <div className="space-y-3 rounded-clay-md border-2 border-status-ok/60 bg-status-okSoft/45 p-4">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-status-ok">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Confirmed (quoted)
                  </p>
                  {selected.confirmed_reasons.length === 0 ? (
                    <p className="text-sm text-ink-muted">
                      No direct reason was stated in this email.
                    </p>
                  ) : (
                    selected.confirmed_reasons.map((c, i) => (
                      <div key={i} className="space-y-1">
                        <p className="text-sm font-semibold text-ink">{c.reason}</p>
                        <blockquote className="flex items-start gap-2 border-l-2 border-status-ok pl-2.5 text-[13px] italic text-ink-muted">
                          <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>&ldquo;{c.exact_quote}&rdquo;</span>
                        </blockquote>
                      </div>
                    ))
                  )}
                </div>

                {/* Possible zone: dashed border */}
                <div className="space-y-3 rounded-clay-md border-2 border-dashed border-status-warn/70 bg-status-warnSoft/40 p-4">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-status-warn">
                    <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    Possible (AI guess)
                  </p>
                  {selected.possible_reasons.length === 0 ? (
                    <p className="text-sm text-ink-muted">
                      Not enough context to suggest possibilities.
                    </p>
                  ) : (
                    selected.possible_reasons.map((p, i) => (
                      <div key={i} className="space-y-0.5">
                        <p className="text-sm font-semibold text-ink">{p.reason}</p>
                        <p className="text-[13px] text-ink-muted">{p.rationale}</p>
                      </div>
                    ))
                  )}
                </div>

                {selected.recommendations.length > 0 && (
                  <div className="sm:col-span-2 space-y-1.5">
                    <p className="text-sm font-bold text-ink">Next steps</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
                      {selected.recommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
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
        title="Delete rejection check?"
        description="This permanently removes this analysis from your history."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
