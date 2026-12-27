import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from './Button'
import { Card, CardContent } from './Card'

export interface StepBubbleProps {
  title: string
  description: string
  actionLabel: string
  href: string
  className?: string
}

export function StepBubble({ title, description, actionLabel, href, className }: StepBubbleProps) {
  return (
    <Card variant="standard" aria-live="polite" className={className}>
      <CardContent className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1">
          <h2 className="text-[20px] font-bold text-ink">{title}</h2>
          <p className="max-w-[60ch] text-[15px] text-ink-muted">{description}</p>
        </div>
        <Link to={href} className="w-full shrink-0 sm:w-auto">
          <Button className="w-full sm:w-auto">
            {actionLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}
