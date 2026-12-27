import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, FileCheck2, Link2, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface OverviewData {
  accounts: Array<{
    id: string
    provider: string
    external_handle: string
    profile_url: string
    status: string
    repositories: Array<{
      id: string
      repo_full_name: string
      repo_url: string
      primary_language: string | null
      has_readme: boolean
      has_tests: boolean
      technical_summary: string
    }>
  }>
  evidence: Array<{
    id: string
    skill_name: string
    claim_alignment: string
    fact_type: string
    source_url: string | null
    evidence_excerpt: string
  }>
  reports: Array<{
    id: string
    target_role: string | null
    summary: string
    strengths: string[]
    missing_evidence: string[]
    clarification_areas: string[]
    suggested_interview_questions: string[]
    provenance_note: string
  }>
}

function alignmentTone(val: string): 'ok' | 'warn' | 'neutral' {
  if (val === 'supported') return 'ok'
  if (val === 'partially_supported') return 'warn'
  return 'neutral'
}

export function SkillProofPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const [provider, setProvider] = useState('github')
  const [handle, setHandle] = useState('')
  const [profileUrl, setProfileUrl] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['skill-proof-overview', user?.id],
    queryFn: async (): Promise<OverviewData> => {
      const res = await apiFetch('/api/v1/skill-proof/overview', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load Skill Proof overview.')
      return (await res.json()) as OverviewData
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
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to verify skill evidence</h1>
            <p className="text-sm text-ink-muted">
              Connect GitHub, Hugging Face, Kaggle, or portfolio links to build an honest, evidence-backed profile.
            </p>
          </div>
          <Link to="/login"><Button size="sm">Sign In</Button></Link>
        </CardContent>
      </Card>
    )
  }

  const callPost = async (url: string, body?: unknown, successMsg = 'Done.') => {
    setBusy(true)
    setFeedback(null)
    try {
      const res = await apiFetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Request failed.')
      await queryClient.invalidateQueries({ queryKey: ['skill-proof-overview', user.id] })
      setFeedback({ tone: 'ok', text: successMsg })
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Failed.' })
    } finally {
      setBusy(false)
    }
  }

  const handleConnect = (e: FormEvent) => {
    e.preventDefault()
    if (!handle.trim() || !profileUrl.trim()) return
    void callPost(
      '/api/v1/skill-proof/connect',
      { provider, external_handle: handle.trim(), profile_url: profileUrl.trim() },
      `Connected ${provider}.`,
    ).then(() => {
      setHandle('')
      setProfileUrl('')
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Skill Proof &amp; Candidate Intelligence
        </h1>
        <p className="text-sm text-ink-muted">
          We analyze structure, documentation, and tests — never stars or commit count alone.
          Missing public evidence is marked for clarification, never dishonesty.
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
          <CardTitle>Connect Professional Profile</CardTitle>
          <CardDescription>Public profiles only — private repositories are never accessed without permission.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleConnect} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <select value={provider} onChange={(e) => setProvider(e.target.value)} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs">
              <option value="github">GitHub</option>
              <option value="huggingface">Hugging Face</option>
              <option value="kaggle">Kaggle</option>
              <option value="portfolio">Portfolio Website</option>
              <option value="blog">Technical Blog</option>
            </select>
            <input required value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Username / label" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <input required type="url" value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder="https://github.com/username" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <Button type="submit" size="sm" disabled={busy}>
              <Link2 className="h-3.5 w-3.5" />
              Connect
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading && <Skeleton className="h-40 w-full rounded-xl" />}

      {data && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void callPost('/api/v1/skill-proof/sync/github', undefined, 'GitHub public repos synced.')}>
              <RefreshCw className="h-3.5 w-3.5" />
              Sync GitHub
            </Button>
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void callPost('/api/v1/skill-proof/sync/huggingface', undefined, 'Hugging Face public models synced.')}>
              <RefreshCw className="h-3.5 w-3.5" />
              Sync Hugging Face
            </Button>
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void callPost('/api/v1/skill-proof/cross-check', undefined, 'Cross-checked claimed skills against evidence.')}>
              <Sparkles className="h-3.5 w-3.5" />
              Cross-Check Evidence
            </Button>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} placeholder="Target role (optional)" className="h-9 w-full rounded-lg border border-line bg-canvas px-2.5 text-xs sm:h-8 sm:w-48" />
              <Button size="sm" className="shrink-0" disabled={busy} onClick={() => void callPost('/api/v1/skill-proof/reports/generate', { target_role: targetRole || null }, 'Candidate Intelligence Report generated.')}>
                <FileCheck2 className="h-3.5 w-3.5" />
                Generate Report
              </Button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Connected Accounts &amp; Analyzed Repos</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-xs">
                {data.accounts.length === 0 && <p className="text-ink-muted">No accounts connected yet.</p>}
                {data.accounts.map((acc) => (
                  <div key={acc.id} className="space-y-2 rounded-lg border border-line bg-canvas p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-ink">{acc.provider}: {acc.external_handle}</span>
                      <Badge tone={acc.status === 'synced' ? 'ok' : 'neutral'}>{acc.status}</Badge>
                    </div>
                    {acc.repositories.map((repo) => (
                      <div key={repo.id} className="rounded border border-line bg-surface p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 break-all font-medium text-ink">{repo.repo_full_name}</span>
                          <a href={repo.repo_url} target="_blank" rel="noreferrer" className="shrink-0 text-brand"><ExternalLink className="h-3.5 w-3.5" /></a>
                        </div>
                        <p className="mt-1 break-words text-ink-muted">{repo.technical_summary}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {repo.has_readme && <Badge tone="ok">README</Badge>}
                          {repo.has_tests && <Badge tone="ok">Tests</Badge>}
                          {repo.primary_language && <Badge tone="neutral">{repo.primary_language}</Badge>}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Resume-to-Evidence Consistency</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.evidence.length === 0 && <p className="text-ink-muted">Run &ldquo;Cross-Check Evidence&rdquo; after adding profile skills.</p>}
                {data.evidence.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-line bg-canvas p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{ev.skill_name}</span>
                      <div className="flex gap-1">
                        <Badge tone={alignmentTone(ev.claim_alignment)}>{ev.claim_alignment.replace(/_/g, ' ')}</Badge>
                        <Badge tone="neutral">{ev.fact_type.replace(/_/g, ' ')}</Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-ink-muted">{ev.evidence_excerpt}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {data.reports[0] && (
            <Card className="border-brand/30">
              <CardHeader>
                <CardTitle>Latest Candidate Intelligence Report</CardTitle>
                <CardDescription>{data.reports[0].summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {data.reports[0].suggested_interview_questions.length > 0 && (
                  <div>
                    <p className="mb-1 font-semibold text-ink">Suggested Technical Interview Questions</p>
                    <ul className="list-disc space-y-1 pl-4 text-ink-muted">
                      {data.reports[0].suggested_interview_questions.map((q, i) => <li key={i}>{q}</li>)}
                    </ul>
                  </div>
                )}
                <p className="text-[11px] text-ink-faint">{data.reports[0].provenance_note}</p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
