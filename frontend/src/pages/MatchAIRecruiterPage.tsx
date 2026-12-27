import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquarePlus, Save, ShieldAlert, Sparkles, Star } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface RecJob {
  id: string
  title: string
  mandatory_skills: string[]
  preferred_skills: string[]
}

interface CandidateMatch {
  match_id: string
  candidate_user_id: string
  candidate_name: string
  headline: string | null
  consent_status: string
  is_shortlisted: boolean
  invitation_status: string
  overall_score: number
  matching_mandatory: string[]
  missing_mandatory: string[]
  matching_preferred: string[]
  explanation_text: string
  disclaimer: string
}

interface JobReqData {
  mandatory_skills: string[]
  preferred_skills: string[]
  min_years_experience: number | null
  location: string | null
  work_mode: string | null
  salary_range: string | null
  extraction_source: string
  reviewed_by_recruiter: boolean
}

interface RecruiterFeedbackRow {
  id: string
  job_title: string
  candidate_name: string
  target_requirement: string
  category: string
  explanation: string
  confidential_internal_note: string | null
  shared_with_candidate: boolean
  candidate_status: string
  created_at: string
}

export function MatchAIRecruiterPage() {
  const { user, accessToken } = useAuth()
  const qc = useQueryClient()

  const [selectedJobId, setSelectedJobId] = useState('')
  const [mandText, setMandText] = useState('')
  const [prefText, setPrefText] = useState('')
  const [minYears, setMinYears] = useState('')
  const [workMode, setWorkMode] = useState('')
  const [fbTarget, setFbTarget] = useState<CandidateMatch | null>(null)
  const [fbReq, setFbReq] = useState('')
  const [fbCategory, setFbCategory] = useState('missing_mandatory_skill')
  const [fbExplanation, setFbExplanation] = useState('')
  const [fbSuggestion, setFbSuggestion] = useState('')
  const [fbPrivateNote, setFbPrivateNote] = useState('')
  const [fbShare, setFbShare] = useState(true)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const { data: jobs } = useQuery({
    queryKey: ['recruiter-jobs', user?.id],
    queryFn: async (): Promise<RecJob[]> => {
      const res = await apiFetch('/api/v1/recruiter/jobs', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as RecJob[]) : []
    },
    enabled: Boolean(user && accessToken),
  })

  const activeJobId = selectedJobId || jobs?.[0]?.id || ''

  const { data: jobReq } = useQuery({
    queryKey: ['matchai-job-req', activeJobId],
    queryFn: async (): Promise<JobReqData> => {
      const res = await apiFetch(`/api/v1/matchai/recruiter/jobs/${activeJobId}/requirements`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load job requirements.')
      return (await res.json()) as JobReqData
    },
    enabled: Boolean(accessToken && activeJobId),
  })

  // Sync requirement fields cleanly when switching jobs (even on cached React Query hits)
  useEffect(() => {
    if (!jobReq) return
    setMandText((jobReq.mandatory_skills ?? []).join(', '))
    setPrefText((jobReq.preferred_skills ?? []).join(', '))
    setMinYears(jobReq.min_years_experience ? String(jobReq.min_years_experience) : '')
    setWorkMode(jobReq.work_mode ?? '')
  }, [activeJobId, jobReq])

  const { data: matches, isLoading: matchesLoading } = useQuery({
    queryKey: ['matchai-rec-matches', activeJobId],
    queryFn: async (): Promise<CandidateMatch[]> => {
      const res = await apiFetch(`/api/v1/matchai/recruiter/jobs/${activeJobId}/candidates`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as CandidateMatch[]) : []
    },
    enabled: Boolean(accessToken && activeJobId),
  })

  const { data: fbHistory } = useQuery({
    queryKey: ['matchai-rec-feedback'],
    queryFn: async (): Promise<RecruiterFeedbackRow[]> => {
      const res = await apiFetch('/api/v1/matchai/recruiter/feedback', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as RecruiterFeedbackRow[]) : []
    },
    enabled: Boolean(accessToken),
  })

  const saveRequirements = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeJobId) return
    try {
      const res = await apiFetch(`/api/v1/matchai/recruiter/jobs/${activeJobId}/requirements`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          mandatory_skills: mandText.split(',').map((s) => s.trim()).filter(Boolean),
          preferred_skills: prefText.split(',').map((s) => s.trim()).filter(Boolean),
          min_years_experience: minYears ? Number(minYears) : null,
          work_mode: workMode || null,
        }),
      })
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ['matchai-job-req', activeJobId] })
        await qc.invalidateQueries({ queryKey: ['matchai-rec-matches', activeJobId] })
        setMsg({ tone: 'ok', text: 'Requirements saved and candidate matches refreshed.' })
      } else {
        setMsg({ tone: 'err', text: 'Could not save requirements.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while saving requirements.' })
    }
  }

  const doAction = async (
    matchId: string,
    body: { is_shortlisted?: boolean; invitation_status?: string },
  ) => {
    try {
      const res = await apiFetch(`/api/v1/matchai/recruiter/matches/${matchId}/action`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ['matchai-rec-matches', activeJobId] })
        setMsg({ tone: 'ok', text: 'Candidate action updated.' })
      } else {
        setMsg({ tone: 'err', text: 'Could not update candidate action.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while updating candidate action.' })
    }
  }

  const submitFeedback = async (e: FormEvent) => {
    e.preventDefault()
    if (!fbTarget || !activeJobId) return
    setMsg(null)
    try {
      const res = await apiFetch('/api/v1/matchai/recruiter/feedback', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          recruiter_job_id: activeJobId,
          candidate_user_id: fbTarget.candidate_user_id,
          target_requirement: fbReq.trim(),
          category: fbCategory,
          explanation: fbExplanation.trim(),
          suggested_improvement: fbSuggestion.trim() || null,
          confidential_internal_note: fbPrivateNote.trim() || null,
          shared_with_candidate: fbShare,
          skill_name: fbReq.trim(),
        }),
      })
      const payload = await res.json()
      if (!res.ok) {
        setMsg({ tone: 'err', text: payload?.error?.message || 'Feedback rejected.' })
        return
      }
      setFbTarget(null)
      setFbReq('')
      setFbExplanation('')
      setFbSuggestion('')
      setFbPrivateNote('')
      await qc.invalidateQueries({ queryKey: ['matchai-rec-feedback'] })
      setMsg({ tone: 'ok', text: 'Structured job-related feedback saved.' })
    } catch {
      setMsg({ tone: 'err', text: 'Network error while saving feedback.' })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            OpportuneX MatchAI — Recruiter Intelligence
          </h1>
          <Badge tone="ok">Consent-First Matching</Badge>
        </div>
        <p className="text-sm text-ink-muted">
          Refine extracted job requirements, review consented candidates with consistent scoring,
          and share factual skill-gap feedback.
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

      {(!jobs || jobs.length === 0) ? (
        <Card className="border-dashed">
          <CardContent className="p-6 text-xs text-ink-muted">
            Create a job posting in{' '}
            <Link to="/recruiter/jobs" className="text-brand underline">
              Job Postings
            </Link>{' '}
            first to run MatchAI candidate intelligence.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="matchai-job-select" className="text-xs font-medium text-ink-muted">
              Active Job:
            </label>
            <select
              id="matchai-job-select"
              value={activeJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>{j.title}</option>
              ))}
            </select>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Company Requirement Intelligence</CardTitle>
              <CardDescription>
                {jobReq?.reviewed_by_recruiter
                  ? 'Reviewed and edited by recruiter.'
                  : 'Auto-extracted from the job post — review and edit anytime.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void saveRequirements(e)} className="grid gap-3 sm:grid-cols-2">
                <input
                  value={mandText}
                  onChange={(e) => setMandText(e.target.value)}
                  placeholder="Mandatory skills (comma-separated)"
                  className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs"
                />
                <input
                  value={prefText}
                  onChange={(e) => setPrefText(e.target.value)}
                  placeholder="Preferred skills (comma-separated)"
                  className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={minYears}
                  onChange={(e) => setMinYears(e.target.value)}
                  placeholder="Min years experience"
                  className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs"
                />
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs"
                >
                  <option value="">Work mode (optional)</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </select>
                <div className="sm:col-span-2">
                  <Button type="submit" size="sm">
                    <Save className="h-3.5 w-3.5" /> Save Requirements
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recommended Consented Candidates</CardTitle>
              <CardDescription className="flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-status-warn" />
                Only candidates with active consent grants appear. Never auto-rejects.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {matchesLoading && <Skeleton className="h-28 w-full rounded-lg" />}
              {matches && matches.length === 0 && (
                <p className="text-ink-muted">No consented candidates yet for this role.</p>
              )}
              {matches?.map((c) => (
                <div key={c.match_id} className="space-y-2.5 rounded-clay-sm border border-line bg-canvas p-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-semibold text-ink">{c.candidate_name}</p>
                      <p className="text-ink-muted">{c.headline || 'Candidate'}</p>
                    </div>
                    <Badge tone="brand" className="w-fit tabular-nums">
                      <Sparkles className="h-3 w-3" /> {c.overall_score}% estimate
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {c.matching_mandatory.map((s) => (
                      <Badge key={s} tone="ok">Matched: {s}</Badge>
                    ))}
                    {c.missing_mandatory.map((s) => (
                      <Badge key={s} tone="warn">Gap: {s}</Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant={c.is_shortlisted ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => void doAction(c.match_id, { is_shortlisted: !c.is_shortlisted })}
                    >
                      <Star className="h-3.5 w-3.5" />
                      {c.is_shortlisted ? 'Shortlisted' : 'Shortlist'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void doAction(c.match_id, { invitation_status: 'invited_to_interview' })
                      }
                    >
                      Invite Interview
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setFbTarget(c)
                        setFbReq(c.missing_mandatory[0] || '')
                      }}
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" /> Give Feedback
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {fbTarget && (
            <Card className="border-brand/40">
              <CardHeader>
                <CardTitle>Submit Factual Feedback for {fbTarget.candidate_name}</CardTitle>
                <CardDescription>
                  Keep feedback strictly job-related. Protected personal traits are rejected.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void submitFeedback(e)} className="space-y-3 text-xs">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      required
                      value={fbReq}
                      onChange={(e) => setFbReq(e.target.value)}
                      placeholder="Missing requirement / skill (e.g. FastAPI)"
                      className="h-9 rounded-lg border border-line bg-canvas px-3"
                    />
                    <select
                      value={fbCategory}
                      onChange={(e) => setFbCategory(e.target.value)}
                      className="h-9 rounded-lg border border-line bg-canvas px-3"
                    >
                      <option value="missing_mandatory_skill">Missing mandatory skill</option>
                      <option value="missing_preferred_skill">Missing preferred skill</option>
                      <option value="insufficient_project_evidence">Insufficient project evidence</option>
                      <option value="experience_gap">Experience gap</option>
                      <option value="missing_certification">Missing certification</option>
                      <option value="technical_knowledge_gap">Technical knowledge gap</option>
                      <option value="other_job_requirement">Other job-related requirement</option>
                    </select>
                  </div>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={fbExplanation}
                    onChange={(e) => setFbExplanation(e.target.value)}
                    placeholder="Concise, factual, job-related explanation…"
                    className="w-full rounded-lg border border-line bg-canvas p-2.5"
                  />
                  <input
                    value={fbSuggestion}
                    onChange={(e) => setFbSuggestion(e.target.value)}
                    placeholder="Suggested improvement (optional)"
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-3"
                  />
                  <input
                    value={fbPrivateNote}
                    onChange={(e) => setFbPrivateNote(e.target.value)}
                    placeholder="Confidential internal note (never shown to candidate or admin)"
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-3"
                  />
                  <label className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      checked={fbShare}
                      onChange={(e) => setFbShare(e.target.checked)}
                    />
                    Share feedback with candidate (creates Skill Gap improvement item)
                  </label>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm">Submit Feedback</Button>
                    <Button variant="ghost" size="sm" onClick={() => setFbTarget(null)}>Cancel</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Feedback History</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(!fbHistory || fbHistory.length === 0) && (
                <p className="text-ink-muted">No feedback submitted yet.</p>
              )}
              {fbHistory?.map((fb) => (
                <div key={fb.id} className="rounded-lg border border-line bg-canvas p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-ink">
                      {fb.candidate_name} • {fb.job_title} ({fb.target_requirement})
                    </span>
                    <Badge tone={fb.shared_with_candidate ? 'ok' : 'neutral'}>
                      {fb.shared_with_candidate ? 'Shared' : 'Private'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-ink-muted">{fb.explanation}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
