import { Link } from 'react-router-dom'
import { ArrowLeft, Layers } from 'lucide-react'
import type { NavItem } from '@/config/navigation'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'

export function ModulePlannedPage({ item }: { item: NavItem }) {
  const Icon = item.icon

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{item.label}</h1>
        <Badge tone="neutral">{item.slice}</Badge>
      </div>

      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Icon className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-ink">
              Scheduled for {item.slice} — Not Yet Implemented
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">{item.description}</p>
            <p className="flex items-center gap-1.5 pt-1 text-xs text-ink-faint">
              <Layers className="h-3.5 w-3.5" />
              We intentionally avoid displaying fake data or placeholder AI results before this
              module is wired to PostgreSQL and the backend API.
            </p>
          </div>

          <Link to="/dashboard">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
