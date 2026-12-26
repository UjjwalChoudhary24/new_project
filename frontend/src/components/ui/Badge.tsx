import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'brand' | 'ok' | 'warn' | 'err'
}

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 break-words rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-tight',
        tone === 'neutral' && 'bg-subtle text-ink-muted',
        tone === 'brand' && 'bg-brand-soft text-brand',
        tone === 'ok' && 'bg-status-okSoft text-status-ok',
        tone === 'warn' && 'bg-status-warnSoft text-status-warn',
        tone === 'err' && 'bg-status-errSoft text-status-err',
        className,
      )}
      {...props}
    />
  )
}
