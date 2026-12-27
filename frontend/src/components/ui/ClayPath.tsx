import { useEffect, useRef, useState } from 'react'
import { List } from 'lucide-react'
import { StepStone, type StepStoneState } from './StepStone'
import { cn } from '@/lib/utils'

export interface PathStep {
  id: string
  label: string
  state: StepStoneState
  title: string
  description: string
  actionLabel: string
  href: string
}

export interface ClayPathProps {
  steps: PathStep[]
  selectedId: string
  onSelect: (id: string) => void
  className?: string
}

const DESKTOP_PATH = 'M110 370C380 380 450 300 300 240S130 110 440 65'

/**
 * Winding SVG stone path on desktop (stones positioned with getPointAtLength so they
 * never drift off the track), vertical zigzag below 480px, plus a "Show as list" switch.
 */
export function ClayPath({ steps, selectedId, onSelect, className }: ClayPathProps) {
  const pathRef = useRef<SVGPathElement>(null)
  const [coords, setCoords] = useState<Array<{ x: number; y: number }>>([])
  const [asList, setAsList] = useState(false)

  useEffect(() => {
    const el = pathRef.current
    if (!el || typeof el.getTotalLength !== 'function' || steps.length === 0) return
    const total = el.getTotalLength()
    const pts = steps.map((_, i) => {
      const ratio = steps.length === 1 ? 0.5 : i / (steps.length - 1)
      const pt = el.getPointAtLength(total * (0.04 + ratio * 0.92))
      return { x: pt.x, y: pt.y }
    })
    setCoords(pts)
  }, [steps.length])

  // Deterministic fallback coordinates for JSDOM/SSR where getTotalLength is unavailable.
  const fallbackCoords = steps.map((_, i) => {
    const t = steps.length === 1 ? 0.5 : i / (steps.length - 1)
    const x = 110 + (440 - 110) * t + (i % 2 === 1 ? 95 : i === 2 ? -65 : 0)
    const y = 370 - (370 - 65) * t
    return { x: Math.max(70, Math.min(490, x)), y }
  })

  const positions = coords.length === steps.length ? coords : fallbackCoords

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setAsList((v) => !v)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-pill border border-line bg-surface px-3.5 text-[13px] font-bold text-ink shadow-clay-soft transition-colors hover:bg-subtle"
        >
          <List className="h-4 w-4" aria-hidden="true" />
          {asList ? 'Show as path' : 'Show as list'}
        </button>
      </div>

      {asList ? (
        <ol className="space-y-2.5">
          {steps.map((step) => (
            <li key={step.id}>
              <button
                type="button"
                aria-pressed={selectedId === step.id}
                onClick={() => onSelect(step.id)}
                className={cn(
                  'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-clay-sm border p-3.5 text-left transition-all',
                  selectedId === step.id
                    ? 'border-ink bg-clay-lavender text-clay-ink shadow-clay-raised'
                    : 'border-line bg-surface text-ink shadow-clay-soft hover:bg-subtle',
                )}
              >
                <span className="text-[15px] font-extrabold">{step.label}</span>
                <span
                  className={cn(
                    'rounded-pill px-2.5 py-0.5 text-[13px] font-bold text-clay-ink',
                    step.state === 'done' && 'bg-clay-mint',
                    step.state === 'now' && 'bg-clay-sun',
                    step.state === 'ahead' && 'bg-clay-pink',
                  )}
                >
                  {step.state === 'done' ? '✓ Done' : step.state === 'now' ? 'Now' : 'Ahead'}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <>
          {/* Desktop / tablet winding SVG path */}
          <div className="relative mx-auto hidden aspect-[560/430] w-full max-w-[560px] sm:block">
            <svg viewBox="0 0 560 430" className="h-full w-full" aria-hidden="true">
              <path
                d={DESKTOP_PATH}
                fill="none"
                stroke="var(--bg-surface)"
                strokeWidth="42"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                ref={pathRef}
                d={DESKTOP_PATH}
                fill="none"
                stroke="var(--edge)"
                strokeWidth="3"
                strokeDasharray="6 10"
                strokeLinecap="round"
                opacity="0.55"
              />
            </svg>
            {steps.map((step, i) => {
              const pos = positions[i]
              return (
                <div
                  key={step.id}
                  style={{
                    left: `${(pos.x / 560) * 100}%`,
                    top: `${(pos.y / 430) * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <StepStone
                    label={step.label}
                    state={step.state}
                    selected={selectedId === step.id}
                    onClick={() => onSelect(step.id)}
                  />
                </div>
              )
            })}
          </div>

          {/* Mobile (< 480px) vertical zigzag */}
          <div className="flex flex-col gap-3 sm:hidden">
            {steps.map((step, i) => (
              <div
                key={step.id}
                className={cn('flex', i % 2 === 0 ? 'justify-start' : 'justify-end')}
              >
                <StepStone
                  label={step.label}
                  state={step.state}
                  selected={selectedId === step.id}
                  onClick={() => onSelect(step.id)}
                  compact
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
