import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface StepItem {
  label: string
  description?: string
}

export interface StepperProps {
  steps: StepItem[]
  currentStep: number
  className?: string
}

export function Stepper({ steps, currentStep, className }: StepperProps) {
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label="Progress steps">
      {steps.map((step, idx) => {
        const done = idx < currentStep
        const active = idx === currentStep
        return (
          <li key={step.label} className="flex flex-1 items-center gap-2 last:flex-none">
            <div className="flex items-center gap-2">
              <span
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold transition-colors',
                  done && 'bg-status-ok text-status-okForeground shadow-clay-soft',
                  active && 'bg-brand text-brand-foreground shadow-clay-raised',
                  !done && !active && 'border border-dashed border-line bg-raw text-raw-ink',
                )}
              >
                {done ? <Check className="h-4 w-4" aria-hidden="true" /> : idx + 1}
              </span>
              <div className="hidden min-w-0 sm:block">
                <p
                  className={cn(
                    'truncate text-[13px] font-semibold',
                    active ? 'text-ink' : 'text-ink-muted',
                  )}
                >
                  {step.label}
                </p>
                {step.description && (
                  <p className="truncate text-[13px] text-ink-faint">{step.description}</p>
                )}
              </div>
            </div>
            {idx < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'h-0.5 flex-1 rounded-full',
                  done ? 'bg-status-ok' : 'bg-line',
                )}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
