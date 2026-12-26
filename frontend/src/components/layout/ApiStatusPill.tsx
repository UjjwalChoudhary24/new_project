import { useQuery } from '@tanstack/react-query'
import { systemApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/Badge'

export function ApiStatusPill() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['system-readiness'],
    queryFn: systemApi.getReadiness,
    refetchInterval: 30_000,
  })

  if (isLoading) {
    return (
      <Badge tone="neutral" className="whitespace-nowrap px-2 sm:px-2.5" aria-label="Checking API status">
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-ink-faint" />
        <span className="hidden sm:inline">Checking API…</span>
      </Badge>
    )
  }
  if (isError || !data) {
    return (
      <Badge
        tone="err"
        className="whitespace-nowrap px-2 sm:px-2.5"
        aria-label="API Offline"
        title="Start the FastAPI backend on port 8000"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-status-err" />
        <span className="hidden sm:inline">API Offline</span>
        <span className="hidden min-[380px]:inline sm:hidden">Offline</span>
      </Badge>
    )
  }

  const dbOk = data.database.status === 'ok'
  return (
    <Badge
      tone={dbOk ? 'ok' : 'warn'}
      className="whitespace-nowrap px-2 sm:px-2.5"
      aria-label={dbOk ? 'API and database ready' : 'API online, database pending'}
      title={`API online • DB: ${data.database.detail} • AI: ${data.ai_provider.status}`}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          dbOk ? 'bg-status-ok' : 'bg-status-warn',
        )}
      />
      <span className="hidden sm:inline">{dbOk ? 'API & DB Ready' : 'API Online • DB Pending'}</span>
      <span className="hidden min-[380px]:inline sm:hidden">{dbOk ? 'Ready' : 'DB Wait'}</span>
    </Badge>
  )
}
