import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

export function MatchAIAdminPage() {
  const { accessToken } = useAuth()
  const { data, isLoading } = useQuery({
    queryKey: ['matchai-admin-metrics'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/matchai/admin/metrics', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load MatchAI metrics.')
      return (await res.json()) as Record<string, string | number>
    },
    enabled: Boolean(accessToken),
  })

  if (isLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">MatchAI Monitoring</h1>
          <Badge tone="ok">{String(data?.engine_status ?? 'ok')}</Badge>
        </div>
        <p className="text-sm text-ink-muted">
          Aggregate matching &amp; feedback telemetry — zero private candidate documents or
          confidential recruiter notes exposed.
        </p>
      </div>

      {data && (
        <Card>
          <CardHeader>
            <CardTitle>Deterministic Engine Formula</CardTitle>
            <CardDescription>{String(data.formula_version)}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(data)
              .filter(([k]) => !['engine_status', 'formula_version'].includes(k))
              .map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5"
                >
                  <span className="capitalize text-ink-muted">{k.replace(/_/g, ' ')}</span>
                  <span className="font-semibold text-ink tabular-nums">{String(v)}</span>
                </div>
              ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
