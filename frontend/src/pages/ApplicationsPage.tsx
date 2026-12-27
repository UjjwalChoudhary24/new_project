import { useState, type DragEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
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
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '@/components/ui'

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

const BOARD_COLUMNS = [
  { key: 'applied', label: 'Applied' },
  { key: 'screening', label: 'Review' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
  { key: 'rejected', label: 'Rejected' },
]

const ALL_STATUSES = [
  'saved',
  'applied',
  'screening',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
  'ghosted',
]

export function ApplicationsPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [appliedDate, setAppliedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [statusVal, setStatusVal] = useState('applied')
  const [dragOverCol, setDragOverCol] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AppEntry | null>(null)
  const [busy, setBusy] = useState(false)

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
      if (!res.ok) throw new Error('Unable to load application analytics.')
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
      if (!res.ok) throw new Error('Unable to load rejection patterns.')
      return (await res.json()) as PatternData
    },
    enabled: Boolean(user && accessToken),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to track applications"
        description="Move roles across stages, track response rates, and notice recurring rejection patterns."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['applications', user.id] })
    await queryClient.invalidateQueries({ queryKey: ['applications-analytics', user.id] })
  }

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!company.trim() || !role.trim()) return
    setBusy(true)
    try {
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
        toast.success('Application added.')
      } else {
        toast.error('Could not add application.')
      }
    } catch {
      toast.error('Network error while adding application.')
    } finally {
      setBusy(false)
    }
  }

  const handleStatusChange = async (id: string, nextStatus: string) => {
    try {
      const res = await apiFetch(`/api/v1/applications/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (res.ok) {
        await invalidateAll()
        toast.success(`Moved to ${nextStatus}.`)
      } else {
        toast.error('Could not update status.')
      }
    } catch {
      toast.error('Network error while updating status.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      const res = await apiFetch(`/api/v1/applications/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        await invalidateAll()
        toast.success('Application deleted.')
      } else {
        toast.error('Could not delete application.')
      }
    } catch {
      toast.error('Network error while deleting application.')
    } finally {
      setBusy(false)
      setDeleteTarget(null)
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>, colKey: string) => {
    e.preventDefault()
    setDragOverCol(null)
    const id = e.dataTransfer.getData('text/plain')
    if (id) void handleStatusChange(id, colKey)
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Applications</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Drag cards between stages or use the status menu on each card.
        </p>
      </div>

      {analytics && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card variant="flat">
            <CardContent className="flex items-baseline justify-between">
              <span className="text-[13px] font-semibold text-ink-muted">Total</span>
              <span className="font-display text-[28px] leading-none text-ink tabular-nums">
                {analytics.total_applications}
              </span>
            </CardContent>
          </Card>
          <Card variant="flat">
            <CardContent className="flex items-baseline justify-between">
              <span className="text-[13px] font-semibold text-ink-muted">Response rate</span>
              <span className="font-display text-[28px] leading-none text-ink tabular-nums">
                {analytics.response_rate_percent}%
              </span>
            </CardContent>
          </Card>
          <Card variant="flat">
            <CardContent className="flex items-baseline justify-between">
              <span className="text-[13px] font-semibold text-ink-muted">Interview rate</span>
              <span className="font-display text-[28px] leading-none text-brand tabular-nums">
                {analytics.interview_rate_percent}%
              </span>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Log an application</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void handleAdd(e)}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <Input
              label="Company"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Acme Corp"
            />
            <Input
              label="Role"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Backend Engineer"
            />
            <Input
              label="Date applied"
              type="date"
              value={appliedDate}
              onChange={(e) => setAppliedDate(e.target.value)}
            />
            <Select
              label="Stage"
              value={statusVal}
              onChange={(e) => setStatusVal(e.target.value)}
            >
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s} className="capitalize">
                  {s}
                </option>
              ))}
            </Select>
            <div className="flex items-end">
              <Button type="submit" className="w-full" loading={busy}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {isLoading ? (
        <Skeleton className="h-48 w-full rounded-clay-md" />
      ) : (apps ?? []).length === 0 ? (
        <EmptyState
          title="No applications tracked yet"
          description="Log your first application above to start your board."
        />
      ) : (
        <Tabs defaultValue="board">
          <TabsList>
            <TabsTrigger value="board">Board view</TabsTrigger>
            <TabsTrigger value="table">Table view</TabsTrigger>
          </TabsList>

          <TabsContent value="board">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {BOARD_COLUMNS.map((col) => {
                const colApps = (apps ?? []).filter((a) =>
                  col.key === 'applied'
                    ? a.status === 'applied' || a.status === 'saved'
                    : col.key === 'rejected'
                      ? a.status === 'rejected' || a.status === 'withdrawn' || a.status === 'ghosted'
                      : a.status === col.key,
                )
                return (
                  <div
                    key={col.key}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragOverCol(col.key)
                    }}
                    onDragLeave={() => setDragOverCol(null)}
                    onDrop={(e) => handleDrop(e, col.key)}
                    className={`flex min-h-[180px] flex-col gap-2.5 rounded-clay-md border p-3 transition-colors ${
                      dragOverCol === col.key
                        ? 'border-brand bg-brand-soft/40'
                        : 'border-line bg-canvas/55'
                    }`}
                  >
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-[13px] font-bold text-ink">{col.label}</h2>
                      <Badge tone="neutral" className="tabular-nums">
                        {colApps.length}
                      </Badge>
                    </div>
                    {colApps.map((app) => (
                      <div
                        key={app.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', app.id)}
                        className="cursor-grab space-y-2 rounded-clay-sm border border-line bg-surface p-3 shadow-clay-soft active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-bold text-ink">
                              {app.job_role}
                            </p>
                            <p className="truncate text-[13px] text-ink-muted">
                              {app.company_name}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete ${app.job_role}`}
                            onClick={() => setDeleteTarget(app)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="tabular-nums text-[13px] text-ink-faint">
                          {app.applied_date}
                        </p>
                        <Select
                          aria-label={`Move ${app.job_role} stage`}
                          value={app.status}
                          onChange={(e) => void handleStatusChange(app.id, e.target.value)}
                          className="min-h-[36px] py-1 text-[13px]"
                        >
                          {ALL_STATUSES.map((s) => (
                            <option key={s} value={s} className="capitalize">
                              {s}
                            </option>
                          ))}
                        </Select>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          </TabsContent>

          <TabsContent value="table">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Applied</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(apps ?? []).map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-semibold">{a.job_role}</TableCell>
                    <TableCell className="text-ink-muted">{a.company_name}</TableCell>
                    <TableCell className="tabular-nums text-ink-muted">{a.applied_date}</TableCell>
                    <TableCell>
                      <Select
                        aria-label={`Stage for ${a.job_role}`}
                        value={a.status}
                        onChange={(e) => void handleStatusChange(a.id, e.target.value)}
                        className="min-h-[36px] w-36 py-1 text-[13px]"
                      >
                        {ALL_STATUSES.map((s) => (
                          <option key={s} value={s} className="capitalize">
                            {s}
                          </option>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="quiet"
                        size="sm"
                        aria-label={`Delete ${a.job_role}`}
                        onClick={() => setDeleteTarget(a)}
                      >
                        <Trash2 className="h-4 w-4 text-status-err" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>
        </Tabs>
      )}

      {patterns && patterns.analyses_count > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Rejection patterns</CardTitle>
            <CardDescription>{patterns.note}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {patterns.recurring_confirmed_reasons.map((r) => (
              <Badge key={r.reason} tone="ok" className="border border-status-ok/50">
                Confirmed ({r.count}×): {r.reason}
              </Badge>
            ))}
            {patterns.recurring_possible_reasons.map((r) => (
              <Badge key={r.reason} tone="warn" className="border border-dashed border-status-warn/60">
                Possible ({r.count}×): {r.reason}
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete application?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.job_role}" at ${deleteTarget.company_name}?`
            : ''
        }
        confirmLabel="Delete"
        loading={busy}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
