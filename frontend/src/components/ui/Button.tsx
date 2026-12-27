import { type ButtonHTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-clay-sm font-semibold transition-all duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
          'active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
          'touch-manipulation',
          variant === 'primary' &&
            'bg-brand text-brand-foreground shadow-clay-raised hover:bg-brand-hover active:shadow-clay-pressed',
          variant === 'secondary' &&
            'border border-line bg-surface text-ink shadow-clay-soft hover:bg-subtle active:shadow-clay-pressed',
          variant === 'ghost' && 'text-ink-muted hover:bg-subtle hover:text-ink',
          variant === 'danger' &&
            'bg-status-err text-status-errForeground shadow-clay-raised hover:opacity-90 active:shadow-clay-pressed',
          size === 'sm' && 'min-h-[36px] px-3 text-[13px] sm:h-9 sm:min-h-0',
          size === 'md' && 'min-h-[44px] px-4 text-sm sm:h-10 sm:min-h-0',
          size === 'lg' && 'min-h-[44px] px-5 text-base sm:h-12 sm:min-h-0',
          className,
        )}
        {...props}
      />
    )
  },
)

Button.displayName = 'Button'
