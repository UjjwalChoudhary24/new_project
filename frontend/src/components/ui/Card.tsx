import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'hero' | 'standard' | 'flat'
}

export function Card({ className, variant = 'standard', ...props }: CardProps) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-clay-md bg-surface',
        variant === 'hero' && 'rounded-clay-lg border border-line/50 shadow-clay-raised',
        variant === 'standard' && 'border border-line/70 shadow-clay-soft',
        variant === 'flat' && 'rounded-clay-sm border border-line shadow-none',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 p-4 pb-0 sm:p-5 sm:pb-0', className)} {...props} />
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('break-words text-base font-semibold tracking-tight text-ink', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('break-words text-[13px] text-ink-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('min-w-0 p-4 sm:p-5', className)} {...props} />
}
