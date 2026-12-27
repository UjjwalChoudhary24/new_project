import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Briefcase, Building2, CheckCircle2, Scale, Share2, ShieldAlert, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

export type RecruiterSection =
  | 'dashboard'
  | 'candidates'
  | 'jobs'
  | 'compare'
  | 'company'
  | 'sharing'

interface RecruiterCompanyInfo {
  recruiter_user_id: string
  company_id: string | null
  company_name: string | null
  company_domain: string | null
  industry: string | null
  size_band: string | null
  is_verified: boolean
  job_title: string | null
}

export function RecruiterPage({ section }: { section?: RecruiterSection }) {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  // Candidate sharing form state
  const [recruiterEmail, setRecruiterEmail] = useState('')
  const [reportId, setReportId] = useState('')
  // Recruiter job & company form state
  const [companyName, setCompanyName] = useState('')
  const [companyIndustry, setCompanyIndustry] = useState('')
  const [companyDomain, setCompanyDomain] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [mandSkills, setMandSkills] = useState('')
  const [prefSkills, setPrefSkills] = useState('')
  const [compareResult, setCompareResult] = useState<{
    job_title: string
    decision_notice: string
    comparisons: Array<{
      candidate_name: string
      supported_mandatory: string[]
      unverified_or_missing_mandatory: string[]
      clarification_areas: string[]
    }>
  } | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null)

  const isRecruiter = user?.account_role === 'recruiter'
  const activeSection: RecruiterSection = section ?? (isRecruiter ? 'dashboard' : 'sharing')

  const { data: overview } = useQuery({
    queryKey: ['skill-proof-overview', user?.id],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/skill-proof/overview', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? await res.json() : { reports: [] }
    },
    enabled: Boolean(user && accessToken && !isRecruiter),
  })

  const { data: myGrants } = useQuery({
    queryKey: ['my-grants', user?.id],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/recruiter/my-grants', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok
        ? ((await res.json()) as Array<{
            id: string
            recruiter_email: string
            revoked_at: string | null
            expires_at: string
          }>)
        : []
    },
    enabled: Boolean(user && accessToken && !isRecruiter),
  })

  const { data: recruiterProfile } = useQuery({
    queryKey: ['recruiter-profile', user?.id],
    queryFn: async (): Promise<RecruiterCompanyInfo | null> => {
      const res = await apiFetch('/api/v1/recruiter/profile', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as RecruiterCompanyInfo | null) : null
    },
    enabled: Boolean(user && accessToken && isRecruiter),
  })

  const { data: consentedCandidates } = useQuery({
    queryKey: ['recruiter-candidates', user?.id],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/recruiter/candidates', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok
        ? ((await res.json()) as Array<{
            grant_id: string
            candidate_name: string
            target_role: string | null
            summary?: string
            strengths?: string[]
          }>)
        : []
    },
    enabled: Boolean(user && accessToken && isRecruiter),
  })

  const { data: recJobs } = useQuery({
    queryKey: ['recruiter-jobs', user?.id],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/recruiter/jobs', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok
        ? ((await res.json()) as Array<{
            id: string
            title: string
            mandatory_skills: string[]
            preferred_skills?: string[]
          }>)
        : []
    },
    enabled: Boolean(user && accessToken && isRecruiter),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Users className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to continue</h1>
            <p className="text-sm text-ink-muted">
              Candidates manage revocable report sharing; recruiters inspect only explicitly consented evidence.
            </p>
          </div>
          <Link to="/login"><Button size="sm">Sign In</Button></Link>
        </CardContent>
      </Card>
    )
  }

  const handleGrant = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    try {
      const res = await apiFetch('/api/v1/recruiter/grants', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ recruiter_email: recruiterEmail.trim(), report_id: reportId }),
      })
      const payload = await res.json()
      if (!res.ok) {
        setFeedback({ tone: 'err', text: payload?.error?.message || 'Unable to share report.' })
        return
      }
      setRecruiterEmail('')
      await queryClient.invalidateQueries({ queryKey: ['my-grants', user.id] })
      setFeedback({ tone: 'ok', text: `Shared report with ${payload.recruiter_email}.` })
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while sharing report.' })
    }
  }

  const confirmRevoke = async () => {
    if (!revokeTargetId) return
    try {
      const res = await apiFetch(`/api/v1/recruiter/grants/${revokeTargetId}/revoke`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        setFeedback({ tone: 'err', text: 'Unable to revoke access grant.' })
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['my-grants', user.id] })
      setFeedback({ tone: 'ok', text: 'Access grant revoked immediately.' })
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while revoking access.' })
    } finally {
      setRevokeTargetId(null)
    }
  }

  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    try {
      const res = await apiFetch('/api/v1/recruiter/profile', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          company_name: companyName.trim(),
          industry: companyIndustry.trim() || null,
          company_domain: companyDomain.trim() || null,
        }),
      })
      if (res.ok) {
        await queryClient.invalidateQueries({ queryKey: ['recruiter-profile', user.id] })
        setFeedback({ tone: 'ok', text: 'Company profile saved.' })
      } else {
        setFeedback({ tone: 'err', text: 'Unable to save company profile.' })
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while saving company profile.' })
    }
  }

  const handleCreateJob = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    try {
      const res = await apiFetch('/api/v1/recruiter/jobs', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          title: jobTitle.trim(),
          mandatory_skills: mandSkills.split(',').map((s) => s.trim()).filter(Boolean),
          preferred_skills: prefSkills.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      })
      if (res.ok) {
        setJobTitle('')
        setMandSkills('')
        setPrefSkills('')
        await queryClient.invalidateQueries({ queryKey: ['recruiter-jobs', user.id] })
        setFeedback({ tone: 'ok', text: 'Job requirement created.' })
      } else {
        setFeedback({ tone: 'err', text: 'Unable to create job requirement.' })
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while creating job requirement.' })
    }
  }

  const handleCompare = async (postingId: string) => {
    try {
      const res = await apiFetch('/api/v1/recruiter/compare', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ job_posting_id: postingId }),
      })
      if (!res.ok) {
        setFeedback({ tone: 'err', text: 'Unable to compare candidates right now.' })
        return
      }
      setCompareResult(await res.json())
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while comparing candidates.' })
    }
  }

  // Candidate Consent & Report Sharing View
  if (!isRecruiter) {
    return (
      <div className="space-y-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Consent &amp; Report Sharing
            </h1>
            <Badge tone="brand">Candidate Controls</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Explicitly share selected Candidate Intelligence Reports with recruiters and revoke access anytime.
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

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Share a Candidate Intelligence Report</CardTitle>
              <CardDescription>
                Generate a report on the{' '}
                <Link to="/candidate/skill-proof" className="text-brand underline">
                  Skill Proof Engine
                </Link>{' '}
                page first.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleGrant} className="space-y-3">
                <select
                  required
                  value={reportId}
                  onChange={(e) => setReportId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs sm:h-9"
                >
                  <option value="">Select report to share…</option>
                  {(overview?.reports ?? []).map((r: { id: string; target_role: string | null }) => (
                    <option key={r.id} value={r.id}>
                      {r.target_role || 'General Report'} ({r.id.slice(0, 8)})
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="email"
                  value={recruiterEmail}
                  onChange={(e) => setRecruiterEmail(e.target.value)}
                  placeholder="Recruiter account email"
                  className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm sm:h-9"
                />
                <Button type="submit" size="sm">
                  <Share2 className="h-3.5 w-3.5" />
                  Grant Access
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your Active &amp; Revoked Grants</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(!myGrants || myGrants.length === 0) && (
                <p className="text-ink-muted">No reports shared yet.</p>
              )}
              {myGrants?.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-col gap-2 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="break-all font-semibold text-ink">{g.recruiter_email}</p>
                    <p className="text-ink-muted">Expires {g.expires_at.slice(0, 10)}</p>
                  </div>
                  {g.revoked_at ? (
                    <Badge tone="neutral" className="w-fit shrink-0">revoked</Badge>
                  ) : (
                    <Button
                      variant="danger"
                      size="sm"
                      className="w-full shrink-0 sm:w-auto"
                      onClick={() => setRevokeTargetId(g.id)}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <ConfirmDialog
          open={revokeTargetId !== null}
          onOpenChange={(open) => !open && setRevokeTargetId(null)}
          title="Revoke access grant?"
          description="This recruiter will immediately lose access to your shared report."
          confirmLabel="Revoke access"
          onConfirm={confirmRevoke}
        />
      </div>
    )
  }

  // Dedicated Recruiter Portal Views
  const pageMeta: Record<Exclude<RecruiterSection, 'sharing'>, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Recruiter Dashboard',
      subtitle: 'Review consented candidate evidence, manage job requirements, and compare fairly.',
    },
    candidates: {
      title: 'Consented Candidates',
      subtitle: 'Only candidates with active, non-expired, non-revoked consent grants appear here.',
    },
    jobs: {
      title: 'Job Postings & Requirements',
      subtitle: 'Define mandatory and preferred skills for structured evidence comparisons.',
    },
    compare: {
      title: 'Evidence-Based Comparison',
      subtitle: 'OpportuneX never automatically selects or rejects candidates — human evaluation is mandatory.',
    },
    company: {
      title: 'Company Profile',
      subtitle: 'Keep your organization details accurate for platform verification.',
    },
  }
  const heading = pageMeta[activeSection === 'sharing' ? 'dashboard' : activeSection]

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">{heading.title}</h1>
          <Badge tone="ok">Recruiter Account</Badge>
        </div>
        <p className="text-sm text-ink-muted">{heading.subtitle}</p>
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

      {activeSection === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4 sm:p-5">
                <p className="text-xs text-ink-muted">Company Profile</p>
                <p className="mt-1 truncate text-base font-semibold text-ink">
                  {recruiterProfile?.company_name || 'Not configured'}
                </p>
                {recruiterProfile?.is_verified ? (
                  <Badge tone="ok" className="mt-1.5">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified
                  </Badge>
                ) : (
                  <Badge tone="neutral" className="mt-1.5">
                    {recruiterProfile?.company_name ? 'Pending verification' : 'Action needed'}
                  </Badge>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-ink-muted">Active Job Postings</p>
                <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                  {recJobs?.length ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-ink-muted">Consented Candidates</p>
                <p className="mt-1 text-2xl font-bold text-status-ok tabular-nums">
                  {consentedCandidates?.length ?? 0}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link to="/recruiter/company" className="block">
              <Card className="h-full transition-colors hover:border-status-ok/50">
                <CardContent className="p-4 text-xs sm:p-5">
                  <Building2 className="h-4 w-4 text-status-ok" />
                  <p className="mt-2 font-semibold text-ink">Company Profile</p>
                  <p className="mt-0.5 text-ink-muted">Set company name &amp; domain.</p>
                </CardContent>
              </Card>
            </Link>
            <Link to="/recruiter/jobs" className="block">
              <Card className="h-full transition-colors hover:border-status-ok/50">
                <CardContent className="p-4 text-xs sm:p-5">
                  <Briefcase className="h-4 w-4 text-status-ok" />
                  <p className="mt-2 font-semibold text-ink">Job Postings</p>
                  <p className="mt-0.5 text-ink-muted">Create role requirements.</p>
                </CardContent>
              </Card>
            </Link>
            <Link to="/recruiter/candidates" className="block">
              <Card className="h-full transition-colors hover:border-status-ok/50">
                <CardContent className="p-4 text-xs sm:p-5">
                  <Users className="h-4 w-4 text-status-ok" />
                  <p className="mt-2 font-semibold text-ink">Consented Candidates</p>
                  <p className="mt-0.5 text-ink-muted">Review shared reports.</p>
                </CardContent>
              </Card>
            </Link>
            <Link to="/recruiter/compare" className="block">
              <Card className="h-full transition-colors hover:border-status-ok/50">
                <CardContent className="p-4 text-xs sm:p-5">
                  <Scale className="h-4 w-4 text-status-ok" />
                  <p className="mt-2 font-semibold text-ink">Evidence Compare</p>
                  <p className="mt-0.5 text-ink-muted">Compare skills transparently.</p>
                </CardContent>
              </Card>
            </Link>
          </div>
        </>
      )}

      {(activeSection === 'company' || activeSection === 'dashboard') && (
        <Card>
          <CardHeader>
            <CardTitle>Company Profile</CardTitle>
            {recruiterProfile?.company_name && (
              <CardDescription>
                Current: {recruiterProfile.company_name}
                {recruiterProfile.industry ? ` • ${recruiterProfile.industry}` : ''}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveCompany} className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company name"
                className="h-10 min-w-0 rounded-lg border border-line bg-canvas px-3 text-sm sm:h-9"
              />
              <input
                value={companyIndustry}
                onChange={(e) => setCompanyIndustry(e.target.value)}
                placeholder="Industry (optional)"
                className="h-10 min-w-0 rounded-lg border border-line bg-canvas px-3 text-sm sm:h-9"
              />
              <input
                value={companyDomain}
                onChange={(e) => setCompanyDomain(e.target.value)}
                placeholder="Domain (optional)"
                className="h-10 min-w-0 rounded-lg border border-line bg-canvas px-3 text-sm sm:h-9"
              />
              <Button type="submit" size="sm" className="shrink-0">
                <Building2 className="h-3.5 w-3.5" />
                Save Company
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {activeSection === 'jobs' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Create Job Requirement</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateJob} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Job Title"
                  className="h-10 rounded-lg border border-line bg-canvas px-3 text-sm sm:h-9"
                />
                <input
                  value={mandSkills}
                  onChange={(e) => setMandSkills(e.target.value)}
                  placeholder="Mandatory skills (comma)"
                  className="h-10 rounded-lg border border-line bg-canvas px-3 text-xs sm:h-9"
                />
                <input
                  value={prefSkills}
                  onChange={(e) => setPrefSkills(e.target.value)}
                  placeholder="Preferred skills (comma)"
                  className="h-10 rounded-lg border border-line bg-canvas px-3 text-xs sm:h-9"
                />
                <Button type="submit" size="sm">Create Job</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Your Active Job Postings</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(!recJobs || recJobs.length === 0) && (
                <p className="text-ink-muted">No job postings created yet.</p>
              )}
              {recJobs?.map((j) => (
                <div key={j.id} className="rounded-lg border border-line bg-canvas p-3">
                  <p className="font-semibold text-ink">{j.title}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {j.mandatory_skills.map((s) => (
                      <Badge key={s} tone="ok">Required: {s}</Badge>
                    ))}
                    {(j.preferred_skills ?? []).map((s) => (
                      <Badge key={s} tone="neutral">Preferred: {s}</Badge>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {(activeSection === 'candidates' || activeSection === 'dashboard') && (
        <Card>
          <CardHeader><CardTitle>Consented Candidates</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!consentedCandidates || consentedCandidates.length === 0) && (
              <p className="text-ink-muted">No candidates have shared reports with you yet.</p>
            )}
            {consentedCandidates?.map((c) => (
              <div key={c.grant_id} className="rounded-lg border border-line bg-canvas p-3">
                <p className="font-semibold text-ink">
                  {c.candidate_name} — {c.target_role || 'Candidate'}
                </p>
                {c.summary && <p className="mt-1 text-ink-muted">{c.summary}</p>}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {(c.strengths ?? []).map((s) => <Badge key={s} tone="ok">{s}</Badge>)}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeSection === 'compare' && (
        <Card>
          <CardHeader><CardTitle>Evidence-Based Candidate Comparison</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            {(!recJobs || recJobs.length === 0) && (
              <p className="text-ink-muted">
                Create a job posting in{' '}
                <Link to="/recruiter/jobs" className="text-brand underline">
                  Job Postings
                </Link>{' '}
                before comparing candidates.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {recJobs?.map((j) => (
                <Button key={j.id} variant="secondary" size="sm" onClick={() => void handleCompare(j.id)}>
                  Compare for {j.title}
                </Button>
              ))}
            </div>
            {compareResult && (
              <div className="space-y-2">
                <p className="flex items-start gap-1.5 text-status-warn">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{compareResult.decision_notice}</span>
                </p>
                {compareResult.comparisons.length === 0 && (
                  <p className="text-ink-muted">No consented candidates available to compare yet.</p>
                )}
                {compareResult.comparisons.map((cmp, idx) => (
                  <div key={idx} className="rounded-lg border border-line bg-canvas p-3">
                    <p className="font-semibold text-ink">{cmp.candidate_name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {cmp.supported_mandatory.map((s) => <Badge key={s} tone="ok">Supported: {s}</Badge>)}
                      {cmp.unverified_or_missing_mandatory.map((s) => <Badge key={s} tone="warn">Clarify: {s}</Badge>)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
