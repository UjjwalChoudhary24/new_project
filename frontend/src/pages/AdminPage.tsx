import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Building2,
  CheckCircle2,
  Lock,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { SystemStatusCard } from '@/components/common/SystemStatusCard'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

type AdminTab = 'overview' | 'system' | 'development' | 'users' | 'companies' | 'jobs' | 'audit'

interface OverviewResp {
  users: {
    total: number
    candidates: number
    recruiters: number
    admins: number
    active: number
    suspended: number
  }
  activity: Record<string, number>
  system_health: {
    database: { status: string; detail: string }
    ai_provider: { status: string; detail: string }
    pdf_engine: { status: string; detail: string }
    backend_version?: string
    migration_revision?: string
    environment: string
  }
  integrations: Array<{ name: string; status: string; model?: string }>
}

interface DevProgressResp {
  phases: Array<{
    phase: string
    slices: Array<{
      id: string
      title: string
      implemented: boolean
      tested: boolean
      configured: boolean
      live_verified: boolean
    }>
  }>
}

interface JobSourceInfo {
  slug: string
  name: string
  source_type: string
  configured: boolean
  notes: string
}

interface AdminUserRow {
  id: string
  email: string
  full_name: string
  account_role: string
  is_active: boolean
  suspended_at: string | null
  suspended_reason: string | null
  created_at: string
}

interface AdminCompanyRow {
  id: string
  name: string
  domain: string | null
  industry: string | null
  is_verified: boolean
}

interface AdminJobRow {
  id: string
  title: string
  company_name: string
  location: string | null
  created_at: string
}

interface AuditLogRow {
  id: string
  action: string
  target_type: string
  target_id: string | null
  summary: string
  ip_address: string | null
  created_at: string
}

const TAB_PATHS: Record<AdminTab, string> = {
  overview: '/admin',
  system: '/admin/system',
  development: '/admin/development',
  users: '/admin/users',
  companies: '/admin/companies',
  jobs: '/admin/jobs',
  audit: '/admin/audit-logs',
}

export function AdminPage({ section }: { section?: AdminTab }) {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [tab, setTab] = useState<AdminTab>(section ?? 'overview')

  useEffect(() => {
    if (section) setTab(section)
  }, [section])
  const [userSearch, setUserSearch] = useState('')
  const [jobSearch, setJobSearch] = useState('')
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRow | null>(null)
  const [deleteJobTarget, setDeleteJobTarget] = useState<AdminJobRow | null>(null)
  const [suspendReason, setSuspendReason] = useState('Policy violation / review')
  const [syncSource, setSyncSource] = useState('greenhouse')
  const [syncTarget, setSyncTarget] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const isAdmin = Boolean(user && accessToken && user.account_role === 'admin')

  const { data: overview, isLoading } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: async (): Promise<OverviewResp> => {
      const res = await apiFetch('/api/v1/admin/overview', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load admin overview.')
      return (await res.json()) as OverviewResp
    },
    enabled: isAdmin,
  })

  const { data: users } = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: async (): Promise<AdminUserRow[]> => {
      const qs = userSearch.trim() ? `?q=${encodeURIComponent(userSearch.trim())}` : ''
      const res = await apiFetch(`/api/v1/admin/users${qs}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as AdminUserRow[]) : []
    },
    enabled: isAdmin && tab === 'users',
  })

  const { data: companies } = useQuery({
    queryKey: ['admin-companies'],
    queryFn: async (): Promise<AdminCompanyRow[]> => {
      const res = await apiFetch('/api/v1/admin/companies', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as AdminCompanyRow[]) : []
    },
    enabled: isAdmin && tab === 'companies',
  })

  const { data: jobs } = useQuery({
    queryKey: ['admin-jobs', jobSearch],
    queryFn: async (): Promise<AdminJobRow[]> => {
      const qs = jobSearch.trim() ? `?q=${encodeURIComponent(jobSearch.trim())}` : ''
      const res = await apiFetch(`/api/v1/admin/jobs${qs}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as AdminJobRow[]) : []
    },
    enabled: isAdmin && tab === 'jobs',
  })

  const { data: logs } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async (): Promise<AuditLogRow[]> => {
      const res = await apiFetch('/api/v1/admin/audit-logs', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as AuditLogRow[]) : []
    },
    enabled: isAdmin && tab === 'audit',
  })

  const { data: devProgress } = useQuery({
    queryKey: ['admin-dev-progress'],
    queryFn: async (): Promise<DevProgressResp> => {
      const res = await apiFetch('/api/v1/admin/development-progress', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load development progress.')
      return (await res.json()) as DevProgressResp
    },
    enabled: isAdmin && tab === 'development',
  })

  const { data: discoverySources } = useQuery({
    queryKey: ['discovery-sources'],
    queryFn: async (): Promise<JobSourceInfo[]> => {
      const res = await apiFetch('/api/v1/discovery/sources')
      return res.ok ? ((await res.json()) as JobSourceInfo[]) : []
    },
    enabled: isAdmin && tab === 'system',
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Admin Sign-In Required</h1>
            <p className="text-sm text-ink-muted">
              Sign in with your bootstrapped platform administrator account to continue.
            </p>
          </div>
          <Link to="/login"><Button size="sm">Sign In</Button></Link>
        </CardContent>
      </Card>
    )
  }

  if (user.account_role !== 'admin') {
    return (
      <Card className="border-status-err/30">
        <CardContent className="p-6 text-center sm:p-8">
          <Shield className="mx-auto h-8 w-8 text-status-err" />
          <h1 className="mt-3 text-base font-semibold text-ink">Access Denied (403)</h1>
          <p className="mt-1 text-xs text-ink-muted">
            This dashboard is restricted to platform administrators.
          </p>
        </CardContent>
      </Card>
    )
  }

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-overview'] })
    await queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    await queryClient.invalidateQueries({ queryKey: ['admin-companies'] })
    await queryClient.invalidateQueries({ queryKey: ['admin-jobs'] })
    await queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] })
  }

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!suspendTarget || suspendReason.trim().length < 3) return
    try {
      const res = await apiFetch(`/api/v1/admin/users/${suspendTarget.id}/suspend`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ reason: suspendReason.trim() }),
      })
      const body = await res.json()
      if (!res.ok) {
        setFeedback({ tone: 'err', text: body?.error?.message || 'Suspend failed.' })
        return
      }
      const email = suspendTarget.email
      setSuspendTarget(null)
      setSuspendReason('Policy violation / review')
      await refreshAll()
      setFeedback({ tone: 'ok', text: `Suspended ${email} and revoked active sessions.` })
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while suspending account.' })
    }
  }

  const handleReactivate = async (u: AdminUserRow) => {
    try {
      const res = await apiFetch(`/api/v1/admin/users/${u.id}/reactivate`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        setFeedback({ tone: 'err', text: 'Reactivation failed.' })
        return
      }
      await refreshAll()
      setFeedback({ tone: 'ok', text: `Reactivated ${u.email}.` })
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while reactivating account.' })
    }
  }

  const handleToggleCompany = async (c: AdminCompanyRow) => {
    try {
      const res = await apiFetch(`/api/v1/admin/companies/${c.id}/verify`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ is_verified: !c.is_verified }),
      })
      if (!res.ok) {
        setFeedback({ tone: 'err', text: `Unable to update verification for ${c.name}.` })
        return
      }
      await refreshAll()
      setFeedback({ tone: 'ok', text: `Updated verification status for ${c.name}.` })
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while updating company status.' })
    }
  }

  const handleSyncBoard = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!syncTarget.trim()) return
    setSyncing(true)
    setFeedback(null)
    try {
      const res = await apiFetch('/api/v1/admin/discovery/sync', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          source_slug: syncSource,
          target_identifier: syncTarget.trim(),
          query: syncSource === 'adzuna' ? syncTarget.trim() : undefined,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error?.message || 'Job board sync failed.')
      setSyncTarget('')
      await refreshAll()
      setFeedback({
        tone: 'ok',
        text: `Synced ${body.synced_count} listing(s) from ${body.source}.`,
      })
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Sync failed.' })
    } finally {
      setSyncing(false)
    }
  }

  const handleDeleteJob = (j: AdminJobRow) => {
    setDeleteJobTarget(j)
  }

  const confirmDeleteJob = async () => {
    if (!deleteJobTarget) return
    const j = deleteJobTarget
    try {
      const res = await apiFetch(`/api/v1/admin/jobs/${j.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        await refreshAll()
        setFeedback({ tone: 'ok', text: `Deleted job listing '${j.title}'.` })
      } else {
        setFeedback({ tone: 'err', text: `Could not delete job listing '${j.title}'.` })
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while deleting job listing.' })
    } finally {
      setDeleteJobTarget(null)
    }
  }

  const TABS: Array<{ key: AdminTab; label: string }> = [
    { key: 'overview', label: 'Overview' },
    { key: 'system', label: 'System & Dev Console' },
    { key: 'development', label: 'Development Progress' },
    { key: 'users', label: 'Users' },
    { key: 'companies', label: 'Companies' },
    { key: 'jobs', label: 'Job Listings' },
    { key: 'audit', label: 'Audit Logs' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">Admin Dashboard</h1>
            <Badge tone="brand">Platform Owner</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Safe aggregate governance view — never displays passwords, API keys, JWTs, or private candidate documents.
          </p>
        </div>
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

      <div className="no-scrollbar flex flex-nowrap gap-1 overflow-x-auto border-b border-line pb-2 lg:flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key)
              navigate(TAB_PATHS[t.key])
            }}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:py-1.5 ${
              tab === t.key ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-subtle hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading && <Skeleton className="h-44 w-full rounded-xl" />}

      {overview && tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Card><CardContent className="p-4 sm:p-5"><p className="text-xs text-ink-muted">Total Users</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.users.total}</p></CardContent></Card>
            <Card><CardContent className="p-4 sm:p-5"><p className="text-xs text-ink-muted">Candidates</p><p className="mt-1 text-2xl font-bold text-brand tabular-nums">{overview.users.candidates}</p></CardContent></Card>
            <Card><CardContent className="p-4 sm:p-5"><p className="text-xs text-ink-muted">Recruiters</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.users.recruiters}</p></CardContent></Card>
            <Card><CardContent className="p-4 sm:p-5"><p className="text-xs text-ink-muted">Companies</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.activity.companies ?? 0}</p></CardContent></Card>
            <Card><CardContent className="p-4 sm:p-5"><p className="text-xs text-ink-muted">Jobs</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.activity.job_listings ?? 0}</p></CardContent></Card>
            <Card><CardContent className="p-4 sm:p-5"><p className="text-xs text-ink-muted">Applications</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.activity.applications_logged ?? 0}</p></CardContent></Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Platform Activity</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(overview.activity).map(([key, val]) => (
                <div key={key} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2">
                  <span className="truncate capitalize text-ink-muted">{key.replace(/_/g, ' ')}</span>
                  <span className="shrink-0 font-semibold text-ink tabular-nums">{val}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {overview && tab === 'system' && (
        <div className="space-y-4">
          <SystemStatusCard />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Runtime &amp; Database Metadata</CardTitle>
                <CardDescription>Visible exclusively to platform administrators.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-ink">Backend Version</span>
                  <Badge tone="neutral">v{overview.system_health.backend_version ?? '0.1.0'}</Badge>
                </div>
                <div className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-ink">Environment</span>
                  <Badge tone="brand">{overview.system_health.environment}</Badge>
                </div>
                <div className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-ink">Alembic Migration Revision</span>
                  <Badge tone="ok">{overview.system_health.migration_revision ?? 'unknown'}</Badge>
                </div>
                <div className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-ink">PDF Engine</span>
                  <Badge tone="ok">{overview.system_health.pdf_engine.detail}</Badge>
                </div>
                <div className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-ink">Job Guidance AI Model</span>
                  <Badge tone={overview.system_health.ai_provider.status === 'configured' ? 'ok' : 'warn'}>
                    {overview.system_health.ai_provider.detail}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>API Integrations Status</CardTitle>
                <CardDescription>Zero credentials or keys are exposed here.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {overview.integrations.map((intg) => (
                  <div key={intg.name} className="flex flex-col gap-1.5 rounded-lg border border-line bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0 break-words">{intg.name}</span>
                    <Badge className="w-fit shrink-0" tone={intg.status === 'configured' || intg.status === 'public_ready' ? 'ok' : 'warn'}>
                      {intg.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Job Board Sync Console</CardTitle>
              <CardDescription>
                Developer &amp; admin sync for official public job board APIs (Greenhouse, Lever, Ashby) and Adzuna.
                Moved out of candidate Job Discovery.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {discoverySources && discoverySources.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {discoverySources.map((s) => (
                    <Badge key={s.slug} tone={s.configured ? 'ok' : 'warn'} title={s.notes}>
                      {s.name}: {s.configured ? 'ready' : 'key needed'}
                    </Badge>
                  ))}
                </div>
              )}
              <form onSubmit={(e) => void handleSyncBoard(e)} className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={syncSource}
                  onChange={(e) => setSyncSource(e.target.value)}
                  className="h-10 rounded-lg border border-line bg-canvas px-3 text-xs sm:h-9"
                >
                  <option value="greenhouse">Greenhouse</option>
                  <option value="lever">Lever</option>
                  <option value="ashby">Ashby</option>
                  <option value="adzuna">Adzuna API</option>
                </select>
                <input
                  required
                  value={syncTarget}
                  onChange={(e) => setSyncTarget(e.target.value)}
                  placeholder={syncSource === 'adzuna' ? 'Search query (e.g. Python)' : 'Board token / company slug'}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm sm:h-9"
                />
                <Button type="submit" size="sm" className="shrink-0" disabled={syncing}>
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Syncing…' : 'Sync Jobs'}
                </Button>
              </form>
              <p className="text-[13px] text-ink-faint">
                Note: Job Guidance requires <code className="rounded bg-subtle px-1 py-0.5">GEMINI_API_KEY</code> in{' '}
                <code className="rounded bg-subtle px-1 py-0.5">backend/.env</code>. Every sync action is written to Audit Logs.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'development' && (
        <div className="space-y-4">
          {!devProgress && <Skeleton className="h-44 w-full rounded-xl" />}
          {devProgress?.phases.map((phase) => (
            <Card key={phase.phase}>
              <CardHeader>
                <CardTitle>{phase.phase}</CardTitle>
                <CardDescription>
                  Status clearly separates implemented, tested, configured, and live-verified features.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {phase.slices.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col gap-2 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="min-w-0 font-medium text-ink">
                      Slice {s.id}: {s.title}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={s.implemented ? 'ok' : 'neutral'}>
                        {s.implemented ? 'Implemented' : 'Pending'}
                      </Badge>
                      <Badge tone={s.tested ? 'ok' : 'neutral'}>
                        {s.tested ? 'Tested' : 'Untested'}
                      </Badge>
                      <Badge tone={s.configured ? 'brand' : 'warn'}>
                        {s.configured ? 'Configured' : 'Key Needed'}
                      </Badge>
                      <Badge tone={s.live_verified ? 'ok' : 'neutral'}>
                        {s.live_verified ? 'Live Verified' : 'Not Live Verified'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <Card>
          <CardHeader className="flex-col items-stretch justify-between gap-2 space-y-0 sm:flex-row sm:items-center">
            <CardTitle>User Management</CardTitle>
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search name or email…"
              className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-xs sm:h-8 sm:w-64"
            />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {users?.map((u) => (
              <div key={u.id} className="flex flex-col gap-2.5 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-ink">{u.full_name}</p>
                  <p className="break-all text-ink-muted">{u.email}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={u.account_role === 'admin' ? 'brand' : 'neutral'}>{u.account_role}</Badge>
                    <Badge tone={u.is_active ? 'ok' : 'err'}>{u.is_active ? 'active' : 'suspended'}</Badge>
                    {u.suspended_reason && <span className="break-words text-status-err">{u.suspended_reason}</span>}
                  </div>
                </div>
                {u.id !== user.id && (
                  u.is_active ? (
                    <Button variant="danger" size="sm" className="w-full shrink-0 sm:w-auto" onClick={() => { setSuspendTarget(u); setSuspendReason('Policy violation / review') }}>
                      <UserX className="h-3.5 w-3.5" />
                      Suspend
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" className="w-full shrink-0 sm:w-auto" onClick={() => void handleReactivate(u)}>
                      <UserCheck className="h-3.5 w-3.5" />
                      Reactivate
                    </Button>
                  )
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={suspendTarget !== null} onOpenChange={(open) => !open && setSuspendTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Suspend Account</DialogTitle>
            <DialogDescription className="break-all">
              {suspendTarget
                ? `Suspending ${suspendTarget.email} will immediately revoke all active sessions.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSuspendSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="suspend-reason" className="text-[13px] font-semibold text-ink">
                Reason for suspension
              </label>
              <input
                id="suspend-reason"
                required
                minLength={3}
                maxLength={255}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                className="min-h-[44px] w-full rounded-clay-sm border border-edge bg-surface px-4 text-sm text-ink shadow-clay-pressed"
              />
            </div>
            <DialogFooter>
              <Button variant="secondary" size="sm" onClick={() => setSuspendTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" size="sm">
                Confirm Suspend
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {tab === 'companies' && (
        <Card>
          <CardHeader><CardTitle>Company Management</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!companies || companies.length === 0) && <p className="text-ink-muted">No companies registered yet.</p>}
            {companies?.map((c) => (
              <div key={c.id} className="flex flex-col gap-2.5 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 break-words font-semibold text-ink">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    {c.name}
                  </p>
                  <p className="break-words text-ink-muted">{c.industry || 'Industry unset'} • {c.domain || 'No domain'}</p>
                </div>
                <Button variant="secondary" size="sm" className="w-full shrink-0 sm:w-auto" onClick={() => void handleToggleCompany(c)}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {c.is_verified ? 'Verified (Undo)' : 'Mark Verified'}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'jobs' && (
        <Card>
          <CardHeader className="flex-col items-stretch justify-between gap-2 space-y-0 sm:flex-row sm:items-center">
            <CardTitle>Job Listings Management</CardTitle>
            <input
              value={jobSearch}
              onChange={(e) => setJobSearch(e.target.value)}
              placeholder="Search title or company…"
              className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-xs sm:h-8 sm:w-64"
            />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!jobs || jobs.length === 0) && <p className="text-ink-muted">No job listings stored yet.</p>}
            {jobs?.map((j) => (
              <div key={j.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-ink">{j.title}</p>
                  <p className="break-words text-ink-muted">{j.company_name}{j.location ? ` • ${j.location}` : ''}</p>
                </div>
                <Button variant="ghost" size="sm" className="shrink-0" aria-label={`Delete ${j.title}`} onClick={() => void handleDeleteJob(j)}>
                  <Trash2 className="h-4 w-4 text-status-err" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'audit' && (
        <Card>
          <CardHeader><CardTitle>Security &amp; Admin Audit Logs</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(!logs || logs.length === 0) && <p className="text-ink-muted">No audit events recorded yet.</p>}
            {logs?.map((l) => (
              <div key={l.id} className="flex flex-col gap-1.5 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <p className="flex items-center gap-1.5 break-all font-semibold text-ink">
                    <Activity className="h-3.5 w-3.5 shrink-0 text-brand" />
                    {l.action}
                  </p>
                  <p className="break-words text-ink-muted">{l.summary}</p>
                </div>
                <span className="shrink-0 text-[13px] text-ink-faint tabular-nums">
                  {l.created_at.slice(0, 19).replace('T', ' ')}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={deleteJobTarget !== null}
        onOpenChange={(open) => !open && setDeleteJobTarget(null)}
        title="Delete job listing?"
        description={
          deleteJobTarget
            ? `Remove "${deleteJobTarget.title}" (${deleteJobTarget.company_name}) from the platform?`
            : ''
        }
        confirmLabel="Delete listing"
        onConfirm={confirmDeleteJob}
      />
    </div>
  )
}
