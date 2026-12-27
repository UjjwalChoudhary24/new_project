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
          'inline-flex items-center justify-center gap-2 rounded-pill font-extrabold transition-all duration-150',
          'hover:-translate-y-0.5 active:scale-95 active:translate-y-0',
          'disabled:pointer-events-none disabled:opacity-55 touch-manipulation',
          variant === 'primary' &&
            'bg-clay-sun text-clay-ink shadow-clay-raised hover:brightness-[1.03]',
          variant === 'secondary' &&
            'border border-line bg-surface text-ink shadow-clay-raised hover:bg-subtle',
          isQuiet && 'shadow-none hover:translate-y-0 text-ink-muted hover:bg-subtle hover:text-ink',
          variant === 'danger' &&
            'bg-status-err text-status-errForeground shadow-clay-raised hover:opacity-90',
          size === 'sm' && 'min-h-[44px] px-4 text-[14px] sm:min-h-[40px]',
          size === 'md' && 'min-h-[48px] px-5 text-[15px]',
          size === 'lg' && 'min-h-[52px] px-7 text-[16px]',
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
