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
          'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 disabled:pointer-events-none disabled:opacity-50',
          'touch-manipulation',
          variant === 'primary' && 'bg-brand text-brand-foreground hover:bg-brand-hover shadow-subtle',
          variant === 'secondary' && 'border border-line bg-surface text-ink hover:bg-subtle',
          variant === 'ghost' && 'text-ink-muted hover:bg-subtle hover:text-ink',
          variant === 'danger' && 'bg-status-err text-white hover:opacity-90',
          size === 'sm' && 'min-h-[36px] px-3 text-xs sm:h-8 sm:min-h-0',
          size === 'md' && 'min-h-[40px] px-4 text-sm sm:h-9 sm:min-h-0',
          size === 'lg' && 'min-h-[44px] px-5 text-sm sm:h-11 sm:min-h-0',
          className,
        )}
        {...props}
      />
    )
  },
)

Button.displayName = 'Button'
