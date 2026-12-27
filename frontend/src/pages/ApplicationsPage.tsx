import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Briefcase, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface AppEntry {
  id: string
  company_name: string
  job_role: string
  applied_date: string
  status: string
  outcome_notes: string | null
}

interface AnalyticsData {
  total_applications: number
  response_rate_percent: number
  interview_rate_percent: number
  by_status: Record<string, number>
}

interface PatternData {
  analyses_count: number
  recurring_confirmed_reasons: Array<{ reason: string; count: number }>
  recurring_possible_reasons: Array<{ reason: string; count: number }>
  note: string
}

const STATUSES = ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn', 'ghosted']

export function ApplicationsPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [appliedDate, setAppliedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [statusVal, setStatusVal] = useState('applied')

  const { data: apps, isLoading } = useQuery({
    queryKey: ['applications', user?.id],
    queryFn: async (): Promise<AppEntry[]> => {
      const res = await apiFetch('/api/v1/applications', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as AppEntry[]) : []
    },
    enabled: Boolean(user && accessToken),
  })

  const { data: analytics } = useQuery({
    queryKey: ['applications-analytics', user?.id],
    queryFn: async (): Promise<AnalyticsData> => {
      const res = await apiFetch('/api/v1/applications/analytics', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return (await res.json()) as AnalyticsData
    },
    enabled: Boolean(user && accessToken),
  })

  const { data: patterns } = useQuery({
    queryKey: ['rejection-patterns', user?.id],
    queryFn: async (): Promise<PatternData> => {
      const res = await apiFetch('/api/v1/applications/rejection-patterns', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return (await res.json()) as PatternData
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
              <Briefcase className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to track job applications</h1>
            <p className="text-sm text-ink-muted">Track statuses, funnel rates, and cross-application rejection patterns.</p>
          </div>
          <Link to="/login"><Button size="sm">Sign In</Button></Link>
        </CardContent>
      </Card>
    )
  }

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['applications', user.id] })
    await queryClient.invalidateQueries({ queryKey: ['applications-analytics', user.id] })
  }

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!company.trim() || !role.trim()) return
    const res = await apiFetch('/api/v1/applications', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        company_name: company.trim(),
        job_role: role.trim(),
        applied_date: appliedDate,
        status: statusVal,
      }),
    })
    if (res.ok) {
      setCompany('')
      setRole('')
      await invalidateAll()
    }
  }

  const handleStatusChange = async (id: string, nextStatus: string) => {
    await apiFetch(`/api/v1/applications/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    })
    await invalidateAll()
  }

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/v1/applications/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    await invalidateAll()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Application Tracking System</h1>
        <p className="text-sm text-ink-muted">Track every application, response rate, interview conversion, and recurring rejection patterns.</p>
      </div>

      {analytics && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card><CardContent className="p-4"><p className="text-xs text-ink-muted">Total Applications</p><p className="mt-1 text-2xl font-bold tabular-nums">{analytics.total_applications}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-ink-muted">Response Rate</p><p className="mt-1 text-2xl font-bold tabular-nums">{analytics.response_rate_percent}%</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-ink-muted">Interview Rate</p><p className="mt-1 text-2xl font-bold text-brand tabular-nums">{analytics.interview_rate_percent}%</p></CardContent></Card>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>Log New Application</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <input required value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <input type="date" value={appliedDate} onChange={(e) => setAppliedDate(e.target.value)} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs" />
            <select value={statusVal} onChange={(e) => setStatusVal(e.target.value)} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs">
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" />Add</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Applications</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {isLoading && <Skeleton className="h-24 w-full rounded-lg" />}
          {apps && apps.length === 0 && <p className="text-xs text-ink-muted">No applications logged yet.</p>}
          {apps?.map((a) => (
            <div key={a.id} className="flex flex-col gap-2 rounded-lg border border-line bg-canvas p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="break-words font-semibold text-ink">{a.job_role} — {a.company_name}</p>
                <p className="text-ink-muted">Applied {a.applied_date}</p>
              </div>
              <div className="flex items-center gap-2">
                <select value={a.status} onChange={(e) => void handleStatusChange(a.id, e.target.value)} className="h-9 flex-1 rounded border border-line bg-surface px-2 text-xs sm:h-8 sm:flex-none">
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button type="button" aria-label={`Delete ${a.job_role}`} onClick={() => void handleDelete(a.id)} className="shrink-0 p-2 text-ink-faint hover:text-status-err">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {patterns && patterns.analyses_count > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Rejection Pattern Detection</CardTitle>
            <CardDescription>{patterns.note}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-xs">
            {patterns.recurring_confirmed_reasons.map((r) => (
              <Badge key={r.reason} tone="ok">Confirmed ({r.count}×): {r.reason}</Badge>
            ))}
            {patterns.recurring_possible_reasons.map((r) => (
              <Badge key={r.reason} tone="warn">Hypothesis ({r.count}×): {r.reason}</Badge>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
