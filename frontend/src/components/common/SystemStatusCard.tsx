import { useQuery } from '@tanstack/react-query'
import { Database, FileDown, RefreshCw, Server, Sparkles } from 'lucide-react'
import { systemApi } from '@/lib/api'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'

function statusTone(status: string): 'ok' | 'warn' | 'err' | 'neutral' {
  if (status === 'ok' || status === 'configured' || status === 'ready') return 'ok'
  if (status === 'not_configured' || status === 'planned') return 'warn'
  if (status === 'unavailable' || status === 'degraded') return 'err'
  return 'neutral'
}

export function SystemStatusCard() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: systemApi.getReadiness,
  })

  return (
    <Card>
      <CardHeader className="flex-col items-start justify-between gap-3 space-y-0 sm:flex-row">
        <div className="min-w-0">
          <CardTitle>Live System &amp; Integration Status</CardTitle>
          <CardDescription>
            Fetched directly from <code className="inline-block whitespace-nowrap rounded bg-subtle px-1 py-0.5 text-[11px]">GET /api/v1/health/ready</code>. No mocked data.
          </CardDescription>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="shrink-0"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </CardHeader>

      <CardContent>
        {isLoading && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <Skeleton key={idx} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        )}

        {isError && (
          <div className="rounded-lg border border-status-err/25 bg-status-errSoft p-4 text-xs text-status-err">
            <p className="font-semibold">Backend API is currently unreachable</p>
            <p className="mt-1 opacity-90">
              {error instanceof Error ? error.message : 'Unable to reach FastAPI server.'}{' '}
              Start the backend server on <code className="font-mono">http://127.0.0.1:8000</code> and click Refresh.
            </p>
          </div>
        )}

        {data && !isLoading && !isError && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-line bg-canvas p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                  <Server className="h-3.5 w-3.5" />
                  Backend API
                </span>
                <Badge tone="ok">online</Badge>
              </div>
              <p className="mt-2 text-xs font-medium text-ink tabular-nums">
                {data.app_name} v{data.version}
              </p>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                  <Database className="h-3.5 w-3.5" />
                  PostgreSQL
                </span>
                <Badge tone={statusTone(data.database.status)}>{data.database.status}</Badge>
              </div>
              <p className="mt-2 text-xs text-ink-muted">{data.database.detail}</p>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                  <Sparkles className="h-3.5 w-3.5" />
                  LLM Provider
                </span>
                <Badge tone={statusTone(data.ai_provider.status)}>
                  {data.ai_provider.status.replace('_', ' ')}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-ink-muted">{data.ai_provider.detail}</p>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                  <FileDown className="h-3.5 w-3.5" />
                  PDF Engine
                </span>
                <Badge tone={statusTone(data.pdf_engine.status)}>{data.pdf_engine.status}</Badge>
              </div>
              <p className="mt-2 text-xs text-ink-muted">{data.pdf_engine.detail}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
