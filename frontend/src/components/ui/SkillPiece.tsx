import { BadgeCheck, CircleDashed, ClayIconPlaceholder } from './skillIcons'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

export type SkillClayState = 'missing' | 'claimed' | 'verified'

export interface SkillPieceProps {
  name: string
  state: SkillClayState
  /** Optional subtitle shown inside/next to larger pieces (e.g. "1 repo") */
  meta?: string
  /** Optional click handler to inspect evidence or take action */
  onClick?: () => void
  /** Trigger the one-shot flip & glaze verification animation */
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
 * Core brand visual:
 * - missing: hollow dashed mould with coral label
 * - claimed: matte grey-lilac raw clay, unpainted
 * - verified: glossy glazed leaf-green fired clay with a check stamp
 * Always pairs colour with an icon + state word (never colour alone).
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
        {state === 'verified' && <BadgeCheck className={cn(size === 'sm' ? 'h-4 w-4' : 'h-4.5 w-4.5')} />}
        {state === 'claimed' && <ClayIconPlaceholder className="h-3.5 w-3.5 opacity-80" />}
        {state === 'missing' && <CircleDashed className="h-4 w-4" />}
      </span>
      <span className="truncate font-semibold">{name}</span>
      <span
        className={cn(
          'shrink-0 rounded-full px-1.5 py-0.5 text-[13px] font-medium leading-none',
          state === 'verified' && 'bg-black/10 text-status-okForeground dark:bg-black/15',
          state === 'claimed' && 'bg-surface/70 text-raw-ink',
          state === 'missing' && 'bg-status-errSoft text-status-err',
          size === 'sm' && 'sr-only sm:not-sr-only',
        )}
      >
        {meta ?? STATE_LABEL[state]}
      </span>
    </>
  )

  const classes = cn(
    'relative inline-flex max-w-full items-center gap-2 rounded-clay-sm border transition-all duration-200',
    size === 'sm' && 'min-h-[34px] px-2.5 py-1 text-[13px]',
    size === 'md' && 'min-h-[40px] px-3.5 py-1.5 text-sm',
    size === 'lg' && 'min-h-[48px] px-4 py-2 text-base',
    // Three physical clay states
    state === 'missing' &&
      'border-dashed border-status-err/75 bg-transparent text-status-err shadow-none',
    state === 'claimed' &&
      'border-line bg-raw text-raw-ink shadow-clay-soft',
    state === 'verified' &&
      'border-transparent bg-status-ok text-status-okForeground shadow-clay-raised',
    state === 'verified' && 'skill-piece-glazed',
    interactive &&
      'cursor-pointer hover:-translate-y-0.5 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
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
          className="pointer-events-none absolute inset-x-2 top-0.5 h-2 rounded-full bg-white/30 blur-[1px]"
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
        className="inline-flex max-w-full rounded-clay-sm text-left focus-visible:outline-none"
      >
        {inner}
      </button>
    )
  }

  return inner
}
