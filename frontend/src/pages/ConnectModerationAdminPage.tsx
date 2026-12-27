import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface ModReport {
  id: string
  target_type: string
  target_id: string
  reason: string
  status: string
  created_at: string
}

export function ConnectModerationAdminPage() {
  const { accessToken } = useAuth()
  const qc = useQueryClient()

  const { data: reports, isLoading } = useQuery({
    queryKey: ['connect-admin-reports'],
    queryFn: async (): Promise<ModReport[]> => {
      const res = await apiFetch('/api/v1/connect/admin/reports', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as ModReport[]) : []
    },
    enabled: Boolean(accessToken),
  })

  const resolve = async (id: string, statusVal: string, hideContent: boolean) => {
    const res = await apiFetch(`/api/v1/connect/admin/reports/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ status: statusVal, hide_content: hideContent }),
    })
    if (res.ok) {
      await qc.invalidateQueries({ queryKey: ['connect-admin-reports'] })
    }
  }

  if (isLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Connect Moderation Queue
        </h1>
        <p className="text-sm text-ink-muted">
          Review reported posts, comments, and accounts. Private DMs are never exposed here.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Abuse &amp; Spam Reports</CardTitle>
          <CardDescription>All moderation actions are written to the audit log.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {(!reports || reports.length === 0) && (
            <p className="text-ink-muted">No moderation reports submitted.</p>
          )}
          {reports?.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-2 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="warn">{r.target_type}</Badge>
                  <Badge tone={r.status === 'open' ? 'err' : 'ok'}>{r.status}</Badge>
                </div>
                <p className="mt-1 break-words text-ink">{r.reason}</p>
              </div>
              {r.status === 'open' && (
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" variant="danger" onClick={() => void resolve(r.id, 'action_taken', true)}>
                    Hide Content
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void resolve(r.id, 'dismissed', false)}>
                    Dismiss
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
