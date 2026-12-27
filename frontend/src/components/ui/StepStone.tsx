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

const STATE_WORD: Record<StepStoneState, string> = {
  done: 'Done',
  now: 'Now',
  ahead: 'Ahead',
}

/**
 * Tactile clay stepping stone (matte finish — NOT glossy like verified skills).
 * Fixed clay fills with #35244A ink text in both light & dark themes.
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
      style={{ borderRadius: '50% 46% 52% 48% / 48% 52% 46% 50%' }}
      className={cn(
        'group inline-flex flex-col items-center justify-center gap-0.5 text-center font-extrabold text-clay-ink shadow-clay-raised transition-all duration-150',
        'hover:-translate-y-1 active:scale-95',
        compact ? 'min-h-[60px] min-w-[78px] px-3 py-2 text-[13px]' : 'h-[88px] w-[108px] px-3 text-[15px]',
        state === 'done' && 'bg-clay-mint',
        state === 'now' && 'bg-clay-sun ring-[3px] ring-ink ring-offset-2 ring-offset-canvas',
        state === 'ahead' && 'bg-clay-pink',
        selected && state !== 'now' && 'ring-[3px] ring-brand ring-offset-2 ring-offset-canvas',
        className,
      )}
    >
      <span className="flex items-center gap-1 leading-tight">
        {state === 'done' && <Check className="h-4 w-4 shrink-0 stroke-[3]" aria-hidden="true" />}
        <span>{label}</span>
      </span>
      <span className="text-[13px] font-bold opacity-85">{STATE_WORD[state]}</span>
    </button>
  )
}
