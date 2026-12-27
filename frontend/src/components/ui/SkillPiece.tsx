import { BadgeCheck, CircleDashed } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { ClayIconPlaceholder } from './skillIcons'

export type SkillClayState = 'missing' | 'claimed' | 'verified'

export interface SkillPieceProps {
  name: string
  state: SkillClayState
  meta?: string
  onClick?: () => void
  justVerified?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const STATE_LABEL: Record<SkillClayState, string> = {
  missing: 'Missing',
  claimed: 'Claimed',
  verified: 'Verified',
}

/**
 * Only verified skills receive glossy mint glaze (#8FE0BD) and a check stamp.
 * Claimed skills stay matte grey-lilac (#E4DEEC). Missing skills are hollow dashed moulds.
 */
export function SkillPiece({
  name,
  state,
  meta,
  onClick,
  justVerified = false,
  size = 'md',
  className,
}: SkillPieceProps) {
  const interactive = Boolean(onClick)
  const content = (
    <>
      <span className="inline-flex shrink-0 items-center" aria-hidden="true">
        {state === 'verified' && <BadgeCheck className="h-4 w-4 stroke-[2.5]" />}
        {state === 'claimed' && <ClayIconPlaceholder className="h-3.5 w-3.5 opacity-75" />}
        {state === 'missing' && <CircleDashed className="h-4 w-4" />}
      </span>
      <span className="truncate font-extrabold">{name}</span>
      <span
        className={cn(
          'shrink-0 rounded-pill px-2 py-0.5 text-[13px] font-bold leading-none',
          state === 'verified' && 'bg-black/10 text-clay-ink',
          state === 'claimed' && 'bg-white/60 text-clay-ink',
          state === 'missing' && 'bg-status-errSoft text-status-err',
          size === 'sm' && 'sr-only sm:not-sr-only',
        )}
      >
        {meta ?? STATE_LABEL[state]}
      </span>
    </>
  )

  const classes = cn(
    'relative inline-flex max-w-full items-center gap-2 rounded-clay-sm border transition-all duration-150',
    size === 'sm' && 'min-h-[36px] px-2.5 py-1 text-[13px]',
    size === 'md' && 'min-h-[42px] px-3.5 py-1.5 text-[14px]',
    size === 'lg' && 'min-h-[48px] px-4 py-2 text-[15px]',
    state === 'missing' &&
      'border-dashed border-edge bg-transparent text-status-err shadow-none',
    state === 'claimed' &&
      'border-transparent bg-clay-raw text-clay-ink shadow-clay-raised',
    state === 'verified' &&
      'border-transparent bg-clay-mint text-clay-ink shadow-clay-raised',
    interactive &&
      'cursor-pointer hover:-translate-y-0.5 active:scale-95',
    className,
  )

  const inner = (
    <motion.span
      initial={justVerified ? { rotateY: 90, scale: 0.92 } : false}
      animate={{ rotateY: 0, scale: 1 }}
      transition={{ duration: 0.55, type: 'spring', stiffness: 260, damping: 20 }}
      className={classes}
    >
      {state === 'verified' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2.5 top-1 h-2 rounded-pill bg-white/45 blur-[1px]"
        />
      )}
      {content}
    </motion.span>
  )

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${name} (${STATE_LABEL[state]}${meta ? `, ${meta}` : ''})`}
        className="inline-flex max-w-full rounded-clay-sm text-left"
      >
        {inner}
      </button>
    )
  }

  return inner
}
