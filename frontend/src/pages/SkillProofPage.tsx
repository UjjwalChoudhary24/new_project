import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, FileCheck2, Link2, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Select,
  Skeleton,
  SkillPiece,
  useToast,
  type SkillClayState,
} from '@/components/ui'

interface EvidenceItem {
  id: string
  skill_name: string
  claim_alignment: string
  fact_type: string
  source_url: string | null
  evidence_excerpt: string
}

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
  evidence: EvidenceItem[]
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

function toClayState(alignment: string): SkillClayState {
  if (alignment === 'supported') return 'verified'
  if (alignment === 'partially_supported') return 'claimed'
  return 'missing'
}

export function SkillProofPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [provider, setProvider] = useState('github')
  const [handle, setHandle] = useState('')
  const [profileUrl, setProfileUrl] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [inlineError, setInlineError] = useState<string | null>(null)
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null)
  const [justChecked, setJustChecked] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['skill-proof-overview', user?.id],
    queryFn: async (): Promise<OverviewData> => {
      const res = await apiFetch('/api/v1/skill-proof/overview', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load skill proof overview.')
      return (await res.json()) as OverviewData
    },
    enabled: Boolean(user && accessToken),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to verify your skills"
        description="Connect GitHub, Hugging Face, Kaggle, or portfolio links to back up what you know with real evidence."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const callPost = async (actionKey: string, url: string, body?: unknown, successMsg = 'Done.') => {
    setBusyAction(actionKey)
    setInlineError(null)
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
      if (actionKey === 'crosscheck') setJustChecked(true)
      toast.success(successMsg)
      return true
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.'
      setInlineError(msg)
      toast.error(msg)
      return false
    } finally {
      setBusyAction(null)
    }
  }

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault()
    if (!handle.trim() || !profileUrl.trim()) return
    const ok = await callPost(
      'connect',
      '/api/v1/skill-proof/connect',
      { provider, external_handle: handle.trim(), profile_url: profileUrl.trim() },
      `Connected ${provider}.`,
    )
    if (ok) {
      setHandle('')
      setProfileUrl('')
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Skill proof</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          We check documentation, structure, and tests — never stars or commit counts alone. Click
          any piece on your shelf to inspect its evidence.
        </p>
      </div>

      {inlineError && (
        <div
          role="alert"
          className="rounded-clay-sm border border-status-err/40 bg-status-errSoft px-4 py-3 text-sm font-medium text-status-err"
        >
          {inlineError}
        </div>
      )}

      {/* Showcase shelf */}
      {data && (
        <Card variant="hero">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Your evidence shelf</CardTitle>
              <CardDescription>
                Fired green pieces are supported by public work. Click any piece to view details.
              </CardDescription>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === 'crosscheck'}
              onClick={() =>
                void callPost(
                  'crosscheck',
                  '/api/v1/skill-proof/cross-check',
                  undefined,
                  'Checked your claimed skills against linked evidence.',
                )
              }
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Check evidence
            </Button>
          </CardHeader>
          <CardContent>
            {data.evidence.length === 0 ? (
              <EmptyState
                title="Nothing checked yet"
                description="Connect a public profile, sync it, then click Check evidence."
              />
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {data.evidence.map((ev) => (
                  <SkillPiece
                    key={ev.id}
                    name={ev.skill_name}
                    state={toClayState(ev.claim_alignment)}
                    justVerified={justChecked && ev.claim_alignment === 'supported'}
                    onClick={() => setSelectedEvidence(ev)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Connect account form */}
      <Card>
        <CardHeader>
          <CardTitle>Connect a public profile</CardTitle>
          <CardDescription>Only public links are read. Private repositories are never accessed.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleConnect(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Platform"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            >
              <option value="github">GitHub</option>
              <option value="huggingface">Hugging Face</option>
              <option value="kaggle">Kaggle</option>
              <option value="portfolio">Portfolio website</option>
              <option value="blog">Technical blog</option>
            </Select>
            <Input
              label="Username or label"
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="e.g. aarav-dev"
            />
            <Input
              label="Profile URL"
              required
              type="url"
              value={profileUrl}
              onChange={(e) => setProfileUrl(e.target.value)}
              placeholder="https://github.com/username"
            />
            <div className="flex items-end">
              <Button type="submit" className="w-full" loading={busyAction === 'connect'}>
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Connect profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {isLoading && <Skeleton className="h-44 w-full rounded-clay-md" />}

      {data && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === 'sync-gh'}
              onClick={() =>
                void callPost(
                  'sync-gh',
                  '/api/v1/skill-proof/sync/github',
                  undefined,
                  'GitHub public repos synced.',
                )
              }
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Sync GitHub
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === 'sync-hf'}
              onClick={() =>
                void callPost(
                  'sync-hf',
                  '/api/v1/skill-proof/sync/huggingface',
                  undefined,
                  'Hugging Face public models synced.',
                )
              }
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Sync Hugging Face
            </Button>
            <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row sm:items-end">
              <Input
                label="Target role (optional)"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Backend Engineer"
                wrapperClassName="sm:w-52"
              />
              <Button
                loading={busyAction === 'report'}
                onClick={() =>
                  void callPost(
                    'report',
                    '/api/v1/skill-proof/reports/generate',
                    { target_role: targetRole || null },
                    'Shareable report generated.',
                  )
                }
              >
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                Generate report
              </Button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Connected accounts</CardTitle>
                <CardDescription>Public repositories and structural checks found.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.accounts.length === 0 ? (
                  <EmptyState
                    title="No accounts linked yet"
                    description="Add GitHub or Hugging Face above to import your public work."
                  />
                ) : (
                  data.accounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="space-y-2.5 rounded-clay-sm border border-line bg-canvas/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-bold capitalize text-ink">
                          <ShieldCheck className="h-4 w-4 text-brand" aria-hidden="true" />
                          {acc.provider}: {acc.external_handle}
                        </span>
                        <Badge tone={acc.status === 'synced' ? 'ok' : 'neutral'}>
                          {acc.status}
                        </Badge>
                      </div>
                      {acc.repositories.map((repo) => (
                        <div
                          key={repo.id}
                          className="rounded-clay-sm border border-line/70 bg-surface p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 break-all text-sm font-semibold text-ink">
                              {repo.repo_full_name}
                            </span>
                            <a
                              href={repo.repo_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm text-brand hover:bg-brand-soft"
                              aria-label={`Open ${repo.repo_full_name}`}
                            >
                              <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            </a>
                          </div>
                          <p className="mt-1 text-[13px] text-ink-muted">{repo.technical_summary}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {repo.has_readme && <Badge tone="ok">README</Badge>}
                            {repo.has_tests && <Badge tone="ok">Tests</Badge>}
                            {repo.primary_language && (
                              <Badge tone="neutral">{repo.primary_language}</Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {data.reports[0] ? (
              <Card className="border-brand/30">
                <CardHeader>
                  <CardTitle>Latest shareable report</CardTitle>
                  <CardDescription>{data.reports[0].summary}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {data.reports[0].suggested_interview_questions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-ink">Suggested interview questions</p>
                      <ul className="list-disc space-y-1 pl-5 text-ink-muted">
                        {data.reports[0].suggested_interview_questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-[13px] text-ink-faint">{data.reports[0].provenance_note}</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Shareable report</CardTitle>
                </CardHeader>
                <CardContent>
                  <EmptyState
                    title="No report generated yet"
                    description="Generate a summary you can share with recruiters under your consent controls."
                  />
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}

      <Dialog
        open={selectedEvidence !== null}
        onOpenChange={(open) => !open && setSelectedEvidence(null)}
      >
        <DialogContent className="max-w-md">
          {selectedEvidence && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedEvidence.skill_name}</DialogTitle>
                <DialogDescription>
                  {selectedEvidence.fact_type.replace(/_/g, ' ')}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <SkillPiece
                  name={selectedEvidence.skill_name}
                  state={toClayState(selectedEvidence.claim_alignment)}
                />
                <p className="rounded-clay-sm bg-canvas/70 p-3 text-sm text-ink">
                  {selectedEvidence.evidence_excerpt}
                </p>
                {selectedEvidence.source_url && (
                  <a
                    href={selectedEvidence.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
                  >
                    View source
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
