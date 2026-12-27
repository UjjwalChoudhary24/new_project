import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Buddy } from './Buddy'

export interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
  /** Set true on admin pages, rejection insights, errors, or delete screens */
  hideBuddy?: boolean
  className?: string
}

export function EmptyState({
  title,
  description,
  action,
  hideBuddy = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-clay-md border border-dashed border-edge bg-surface/65 px-6 py-10 text-center',
        className,
      )}
    >
      {!hideBuddy && <Buddy face="hello" size="sm" />}
      <div className="max-w-sm space-y-1">
        <p className="text-[17px] font-bold text-ink">{title}</p>
        {description && <p className="text-[15px] text-ink-muted">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  )
}
