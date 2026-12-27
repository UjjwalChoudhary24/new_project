import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { Button } from './Button'
import type { StepStoneState } from './StepStone'

export interface StepBubbleProps {
  title: string
  description: string
  actionLabel: string
  href: string
  state?: StepStoneState
  className?: string
}

/**
 * Centered puffy pill card (#say) directly beneath the winding clay path.
 * Smoothly pops content when switching stones without shifting surrounding layout.
 */
export function StepBubble({
  title,
  description,
  actionLabel,
  href,
  state,
  className,
}: StepBubbleProps) {
  return (
    <div
      aria-live="polite"
      className={cn(
        'mx-auto max-w-[540px] rounded-[44px] bg-surface px-7 py-6 text-center shadow-clay-soft',
        className,
      )}
    >
      <motion.div
        key={title}
        initial={{ opacity: 0.35, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="space-y-2.5"
      >
        {state && (
          <span
            className={cn(
              'inline-flex items-center rounded-pill px-3 py-1 text-[13px] font-extrabold text-clay-ink',
              state === 'done' && 'bg-clay-mint',
              state === 'now' && 'bg-clay-sun',
              state === 'ahead' && 'bg-clay-pink',
            )}
          >
            {state === 'done' ? '✓ Step done' : state === 'now' ? 'Do this today' : 'Coming up'}
          </span>
        )}
        <h2 className="font-display text-[28px] leading-tight text-ink">{title}</h2>
        <p className="mx-auto max-w-[44ch] text-[16px] text-ink-muted">{description}</p>
        <div className="pt-2.5 flex justify-center">
          <Link to={href}>
            <Button size="lg">
              {actionLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
