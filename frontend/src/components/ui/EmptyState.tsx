import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

/**
 * Calm empty state: one small clay object, one clear sentence, one action.
 */
export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-clay-md border border-dashed border-line bg-surface/60 px-6 py-10 text-center',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-raw shadow-clay-raised"
      >
        <span className="h-5 w-5 rounded-full border-2 border-dashed border-raw-ink/40" />
      </div>
      <div className="max-w-sm space-y-1">
        <p className="text-base font-semibold text-ink">{title}</p>
        {description && <p className="text-[13px] text-ink-muted">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  )
}
