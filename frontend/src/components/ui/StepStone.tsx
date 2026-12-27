import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StepStoneState = 'done' | 'now' | 'ahead'

export interface StepStoneProps {
  label: string
  state: StepStoneState
  selected?: boolean
  onClick?: () => void
  className?: string
  compact?: boolean
}

/**
 * Organic puffy clay stepping stone matching the preview's shape, soft highlight,
 * and thick ink selection ring.
 */
export function StepStone({
  label,
  state,
  selected = false,
  onClick,
  className,
  compact = false,
}: StepStoneProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      style={{ borderRadius: '50% 46% 52% 48%' }}
      className={cn(
        'relative inline-flex flex-col items-center justify-center gap-0.5 text-center font-extrabold text-clay-ink shadow-clay-raised transition-transform duration-150',
        'hover:-translate-y-1.5 active:scale-[0.93]',
        compact
          ? 'min-h-[60px] min-w-[84px] px-3.5 py-2 text-[14px]'
          : 'h-[90px] w-[112px] px-2.5 text-[16px]',
        state === 'done' && 'bg-clay-mint',
        state === 'now' && 'bg-clay-sun',
        state === 'ahead' && 'bg-clay-pink',
        selected && 'outline outline-[5px] outline-ink outline-offset-2',
        className,
      )}
    >
      {/* Subtle clay sheen dot */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-2.5 h-2 w-7 -rotate-6 rounded-pill bg-white/35"
      />
      <span className="relative z-10 flex items-center gap-1 leading-tight">
        {state === 'done' && <Check className="h-4 w-4 shrink-0 stroke-[3]" aria-hidden="true" />}
        <span>{label}</span>
      </span>
      <span className="relative z-10 text-[13px] font-bold opacity-80">
        {state === 'done' ? 'Done' : state === 'now' ? 'Now' : 'Ahead'}
      </span>
    </button>
  )
}
