import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  Map,
  MessageSquare,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface MatchItem {
  match_id: string
  source_type: string
  job_title: string
  company_name: string
  location: string | null
  work_mode: string | null
  salary_range: string | null
  apply_url: string | null
  overall_score: number
  dimension_scores: Record<
    string,
    { score: number; base_weight: number; effective_weight: number; detail: string }
  >
  matching_mandatory: string[]
  matching_preferred: string[]
  missing_mandatory: string[]
  missing_preferred: string[]
  evidence_summary: Array<{
    skill: string
    evidence_status: string
    evidence_source: string
    evidence_url: string | null
  }>
  missing_data_notes: string[]
  explanation_text: string
  score_formula_version: string
  disclaimer: string
}

interface SkillGapItem {
  id: string
  skill_name: string
  already_in_profile: boolean
  already_in_roadmap: boolean
  suggested_priority: string
  suggested_actions: string[]
  candidate_decision: string
  roadmap_item_id: string | null
}

interface CandidateFeedbackItem {
  id: string
  job_title: string
  company_name: string
  target_requirement: string
  category: string
  explanation: string
  suggested_improvement: string | null
  candidate_status: string
  is_reported: boolean
  created_at: string
  skill_gaps: SkillGapItem[]
  evidence_submissions: Array<{
    id: string
    evidence_title: string
    evidence_url: string | null
    description: string
    verification_status: string
    created_at: string
  }>
}

export function MatchAICandidatePage({
  defaultTab = 'matches',
}: {
  defaultTab?: 'matches' | 'feedback'
}) {
  const { accessToken } = useAuth()
  const qc = useQueryClient()
  const [tab, setTab] = useState<'matches' | 'feedback'>(defaultTab)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [evidenceFor, setEvidenceFor] = useState<string | null>(null)
  const [evTitle, setEvTitle] = useState('')
  const [evUrl, setEvUrl] = useState('')
  const [evDesc, setEvDesc] = useState('')

  const { data: recs, isLoading: recsLoading } = useQuery({
    queryKey: ['matchai-cand-recs'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/matchai/candidate/recommendations', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load job matches.')
      return (await res.json()) as {
        formula_version: string
        disclaimer: string
        total: number
        items: MatchItem[]
      }
    },
    enabled: Boolean(accessToken),
  })

  const { data: feedbackItems, isLoading: fbLoading } = useQuery({
    queryKey: ['matchai-cand-feedback'],
    queryFn: async (): Promise<CandidateFeedbackItem[]> => {
      const res = await apiFetch('/api/v1/matchai/candidate/feedback', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as CandidateFeedbackItem[]) : []
    },
    enabled: Boolean(accessToken),
  })

  const rateRec = async (matchId: string, helpful: boolean) => {
    try {
      const res = await apiFetch(`/api/v1/matchai/candidate/recommendations/${matchId}/feedback`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ helpful }),
      })
      if (res.ok) {
        setMsg({ tone: 'ok', text: 'Thanks — recommendation feedback recorded.' })
      } else {
        setMsg({ tone: 'err', text: 'Could not save recommendation feedback.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while saving feedback.' })
    }
  }

  const updateStatus = async (fbId: string, statusVal: string) => {
    try {
      const res = await apiFetch(`/api/v1/matchai/candidate/feedback/${fbId}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ candidate_status: statusVal }),
      })
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ['matchai-cand-feedback'] })
        setMsg({ tone: 'ok', text: `Updated status to ${statusVal.replace(/_/g, ' ')}.` })
      } else {
        setMsg({ tone: 'err', text: 'Could not update status.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while updating status.' })
    }
  }

  const decideGap = async (gapId: string, decision: 'accepted' | 'dismissed') => {
    try {
      const res = await apiFetch(`/api/v1/matchai/candidate/skill-gaps/${gapId}/decide`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ decision }),
      })
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ['matchai-cand-feedback'] })
        await qc.invalidateQueries({ queryKey: ['roadmaps'] })
        setMsg({
          tone: 'ok',
          text:
            decision === 'accepted'
              ? 'Added skill gap directly to your Career Roadmap!'
              : 'Recommendation dismissed.',
        })
      } else {
        setMsg({ tone: 'err', text: 'Could not update skill gap decision.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while saving decision.' })
    }
  }

  const handleSubmitEvidence = async (e: FormEvent, fbId: string, gapId?: string) => {
    e.preventDefault()
    try {
      const res = await apiFetch(`/api/v1/matchai/candidate/feedback/${fbId}/evidence`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          skill_gap_id: gapId || null,
          evidence_title: evTitle.trim(),
          evidence_url: evUrl.trim() || null,
          description: evDesc.trim(),
        }),
      })
      if (res.ok) {
        setEvidenceFor(null)
        setEvTitle('')
        setEvUrl('')
        setEvDesc('')
        await qc.invalidateQueries({ queryKey: ['matchai-cand-feedback'] })
        setMsg({
          tone: 'ok',
          text: 'Evidence submitted for review (not automatically marked verified).',
        })
      } else {
        setMsg({ tone: 'err', text: 'Could not submit evidence.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while submitting evidence.' })
    }
  }

  const reportFeedback = async (fbId: string) => {
    try {
      const res = await apiFetch(`/api/v1/matchai/candidate/feedback/${fbId}/report`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ reason: 'Flagged by candidate for review' }),
      })
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ['matchai-cand-feedback'] })
        setMsg({ tone: 'ok', text: 'Feedback reported for admin review.' })
      } else {
        setMsg({ tone: 'err', text: 'Could not report feedback.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while reporting feedback.' })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">OpportuneX MatchAI</h1>
          <Badge tone="brand">Two-Way Skill Improvement</Badge>
        </div>
        <p className="text-sm text-ink-muted">
          See what you already have, what requirements you are missing, and turn factual recruiter
          feedback directly into Career Roadmap actions.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            msg.tone === 'ok'
              ? 'border-status-ok/30 bg-status-okSoft text-status-ok'
              : 'border-status-err/30 bg-status-errSoft text-status-err'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="no-scrollbar flex flex-nowrap gap-1 overflow-x-auto border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setTab('matches')}
          className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium sm:py-1.5 ${
            tab === 'matches' ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-subtle'
          }`}
        >
          <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />
          Recommended Jobs
        </button>
        <button
          type="button"
          onClick={() => setTab('feedback')}
          className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium sm:py-1.5 ${
            tab === 'feedback' ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-subtle'
          }`}
        >
          <MessageSquare className="mr-1.5 inline h-3.5 w-3.5" />
          Skill Gap Feedback ({feedbackItems?.length ?? 0})
        </button>
      </div>

      {tab === 'matches' && (
        <div className="space-y-4">
          {recs?.disclaimer && (
            <div className="rounded-lg border border-line bg-subtle/60 px-3.5 py-2.5 text-xs text-ink-muted">
              {recs.disclaimer}
            </div>
          )}
          {recsLoading && <Skeleton className="h-44 w-full rounded-xl" />}
          {recs && recs.items.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="p-6 text-xs text-ink-muted">
                No jobs matched yet. Add skills in your{' '}
                <Link to="/candidate/profile" className="text-brand underline">
                  Profile
                </Link>{' '}
                or sync boards in{' '}
                <Link to="/candidate/job-discovery" className="text-brand underline">
                  Job Discovery
                </Link>
                .
              </CardContent>
            </Card>
          )}
          {recs?.items.map((item) => (
            <Card key={item.match_id}>
              <CardHeader className="flex-col items-start justify-between gap-3 space-y-0 sm:flex-row">
                <div className="min-w-0">
                  <CardTitle className="text-base">{item.job_title}</CardTitle>
                  <CardDescription>
                    {item.company_name}
                    {item.location ? ` • ${item.location}` : ''}
                    {item.work_mode ? ` • ${item.work_mode}` : ''}
                  </CardDescription>
                </div>
                <div className="shrink-0 rounded-xl bg-brand-soft px-3.5 py-2 text-center">
                  <p className="text-[13px] font-medium uppercase text-brand">Estimate</p>
                  <p className="text-xl font-bold text-brand tabular-nums">{item.overall_score}%</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="text-ink-muted">{item.explanation_text}</p>
                <div className="flex flex-wrap gap-1.5">
                  {item.matching_mandatory.map((s) => (
                    <Badge key={`mm-${s}`} tone="ok">Matched: {s}</Badge>
                  ))}
                  {item.missing_mandatory.map((s) => (
                    <Badge key={`xm-${s}`} tone="err">Missing: {s}</Badge>
                  ))}
                  {item.matching_preferred.map((s) => (
                    <Badge key={`mp-${s}`} tone="brand">Preferred: {s}</Badge>
                  ))}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(item.dimension_scores).map(([k, d]) => (
                    <div key={k} className="rounded-clay-sm border border-line bg-canvas p-3">
                      <div className="flex justify-between gap-2">
                        <span className="capitalize text-ink-muted">{k.replace(/_/g, ' ')}</span>
                        <span className="font-semibold tabular-nums">{d.score}%</span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-ink-faint">{d.detail}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => void rateRec(item.match_id, true)}>
                      <ThumbsUp className="h-3.5 w-3.5" /> Helpful
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void rateRec(item.match_id, false)}>
                      <ThumbsDown className="h-3.5 w-3.5" /> Not relevant
                    </Button>
                  </div>
                  {item.apply_url && (
                    <a href={item.apply_url} target="_blank" rel="noreferrer">
                      <Button variant="secondary" size="sm">
                        Original Listing <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="space-y-4">
          {fbLoading && <Skeleton className="h-44 w-full rounded-xl" />}
          {feedbackItems && feedbackItems.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="p-6 text-xs text-ink-muted">
                No recruiter feedback has been shared with you yet. When you share a Skill Proof
                report, recruiters can send factual, job-related improvement feedback here.
              </CardContent>
            </Card>
          )}
          {feedbackItems?.map((fb) => (
            <Card key={fb.id}>
              <CardHeader className="flex-col items-start justify-between gap-2 space-y-0 sm:flex-row">
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    {fb.job_title} — {fb.company_name}
                  </CardTitle>
                  <CardDescription>
                    Requirement: {fb.target_requirement} • {fb.created_at.slice(0, 10)}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="warn">{fb.category.replace(/_/g, ' ')}</Badge>
                  <Badge tone="brand">{fb.candidate_status.replace(/_/g, ' ')}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="text-ink">{fb.explanation}</p>
                {fb.suggested_improvement && (
                  <p className="rounded-lg bg-subtle p-2.5 text-ink-muted">
                    <strong>Suggested improvement:</strong> {fb.suggested_improvement}
                  </p>
                )}

                {fb.skill_gaps.map((g) => (
                  <div key={g.id} className="space-y-2 rounded-lg border border-line bg-canvas p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">Skill Gap: {g.skill_name}</span>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone="neutral">{g.suggested_priority} priority</Badge>
                        {g.roadmap_item_id && (
                          <Badge tone="ok">
                            <CheckCircle2 className="h-3 w-3" /> In Roadmap
                          </Badge>
                        )}
                      </div>
                    </div>
                    <ul className="list-disc space-y-0.5 pl-4 text-ink-muted">
                      {g.suggested_actions.map((act, idx) => (
                        <li key={idx}>{act}</li>
                      ))}
                    </ul>
                    {g.candidate_decision === 'pending' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" onClick={() => void decideGap(g.id, 'accepted')}>
                          <Map className="h-3.5 w-3.5" /> Add to Career Roadmap
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void decideGap(g.id, 'dismissed')}
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))}

                {fb.evidence_submissions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-semibold text-ink">Submitted Evidence</p>
                    {fb.evidence_submissions.map((e) => (
                      <div
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-canvas px-3 py-2"
                      >
                        <span className="min-w-0 truncate">{e.evidence_title}</span>
                        <Badge tone="warn">{e.verification_status.replace(/_/g, ' ')}</Badge>
                      </div>
                    ))}
                  </div>
                )}

                {evidenceFor === fb.id ? (
                  <form
                    onSubmit={(e) =>
                      void handleSubmitEvidence(e, fb.id, fb.skill_gaps[0]?.id)
                    }
                    className="space-y-2.5 rounded-clay-sm border border-brand/30 bg-canvas p-4"
                  >
                    <input
                      required
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                      placeholder="Evidence title (e.g. FastAPI REST API Repo)"
                      className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-xs"
                    />
                    <input
                      type="url"
                      value={evUrl}
                      onChange={(e) => setEvUrl(e.target.value)}
                      placeholder="https://github.com/..."
                      className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-xs"
                    />
                    <textarea
                      required
                      rows={2}
                      value={evDesc}
                      onChange={(e) => setEvDesc(e.target.value)}
                      placeholder="Brief description of what this proves..."
                      className="w-full rounded-lg border border-line bg-surface p-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm">Submit Evidence</Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEvidenceFor(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void updateStatus(fb.id, 'understood')}
                    >
                      Mark Understood
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setEvidenceFor(fb.id)}
                    >
                      <Upload className="h-3.5 w-3.5" /> Submit Evidence
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void updateStatus(fb.id, 'completed')}
                    >
                      Mark Completed
                    </Button>
                    {!fb.is_reported && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void reportFeedback(fb.id)}
                      >
                        <Flag className="h-3.5 w-3.5" /> Report
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
