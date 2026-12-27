import { type ButtonHTMLAttributes, forwardRef } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'quiet' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      type = 'button',
      loading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const isQuiet = variant === 'quiet' || variant === 'ghost'
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-clay-sm font-semibold transition-all duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
          'active:translate-y-px disabled:pointer-events-none disabled:opacity-55',
          'touch-manipulation',
          variant === 'primary' &&
            'bg-brand text-brand-foreground shadow-clay-raised hover:bg-brand-hover active:shadow-clay-pressed',
          variant === 'secondary' &&
            'border border-line bg-surface text-ink shadow-clay-soft hover:bg-subtle active:shadow-clay-pressed',
          isQuiet && 'text-ink-muted hover:bg-subtle hover:text-ink',
          variant === 'danger' &&
            'bg-status-err text-status-errForeground shadow-clay-raised hover:opacity-90 active:shadow-clay-pressed',
          size === 'sm' && 'min-h-[38px] px-3 text-[13px] sm:h-9 sm:min-h-0',
          size === 'md' && 'min-h-[44px] px-4 text-sm sm:h-10 sm:min-h-0',
          size === 'lg' && 'min-h-[44px] px-5 text-base sm:h-12 sm:min-h-0',
          className,
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    )
  },
)

Button.displayName = 'Button'
