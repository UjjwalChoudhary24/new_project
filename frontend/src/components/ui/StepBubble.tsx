import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from './Button'

export interface StepBubbleProps {
  title: string
  description: string
  actionLabel: string
  href: string
  className?: string
}

/**
 * Centered puffy pill card (#say) directly beneath the winding clay path.
 */
export function StepBubble({ title, description, actionLabel, href, className }: StepBubbleProps) {
  return (
    <div
      aria-live="polite"
      className={`mx-auto max-w-[520px] rounded-[44px] bg-surface px-7 py-6 text-center shadow-clay-soft ${className ?? ''}`}
    >
      <h2 className="font-display text-[28px] leading-tight text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-[44ch] text-[16px] text-ink-muted">{description}</p>
      <div className="mt-5 flex justify-center">
        <Link to={href}>
          <Button size="lg">
            {actionLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
      </div>
    </div>
  )
}
