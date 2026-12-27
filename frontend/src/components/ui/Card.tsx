import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'hero' | 'standard' | 'flat'
}

export function Card({ className, variant = 'standard', ...props }: CardProps) {
  return (
    <div
      className={cn(
        'min-w-0 bg-surface text-ink',
        variant === 'hero' && 'rounded-clay-lg shadow-clay-soft',
        variant === 'standard' && 'rounded-clay-md shadow-clay-soft',
        variant === 'flat' && 'rounded-clay-sm border border-line shadow-none',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-card-header=""
      className={cn('flex flex-col gap-1.5 p-5 pb-0 sm:p-6 sm:pb-0', className)}
      {...props}
    />
  )
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('break-words text-[17px] font-bold tracking-tight text-ink', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('break-words text-[15px] text-ink-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('min-w-0 p-5 sm:p-6 [[data-card-header]+&]:pt-4 sm:[[data-card-header]+&]:pt-5', className)}
      {...props}
    />
  )
}
