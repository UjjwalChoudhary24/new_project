import { useEffect, useRef, useState } from 'react'
import { List, Route } from 'lucide-react'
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
 * Thick rounded SVG winding track with recessed shadow depth and puffy clay stones
 * seated directly on the curve via `getPointAtLength`.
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

  const fallbackCoords = [
    { x: 112, y: 370 },
    { x: 409, y: 318 },
    { x: 252, y: 215 },
    { x: 442, y: 69 },
  ]
  const positions =
    coords.length === steps.length
      ? coords
      : steps.map((_, i) => fallbackCoords[i] ?? { x: 280, y: 360 - i * 80 })

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setAsList((v) => !v)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-pill bg-surface px-4 text-[13px] font-extrabold text-ink shadow-clay-raised transition-transform duration-150 hover:-translate-y-0.5 active:scale-95"
        >
          {asList ? <Route className="h-4 w-4" aria-hidden="true" /> : <List className="h-4 w-4" aria-hidden="true" />}
          {asList ? 'Show as path' : 'Show as list'}
        </button>
      </div>

      {asList ? (
        <ol className="mx-auto max-w-[560px] space-y-2.5">
          {steps.map((step) => (
            <li key={step.id}>
              <button
                type="button"
                aria-pressed={selectedId === step.id}
                onClick={() => onSelect(step.id)}
                className={cn(
                  'flex min-h-[58px] w-full items-center justify-between gap-3 rounded-pill px-5 py-3 text-left transition-all duration-150',
                  selectedId === step.id
                    ? 'bg-clay-lavender text-clay-ink shadow-clay-raised outline outline-[3px] outline-ink'
                    : 'bg-surface text-ink shadow-clay-soft hover:bg-subtle',
                )}
              >
                <span className="text-[16px] font-extrabold">{step.label}</span>
                <span
                  className={cn(
                    'rounded-pill px-3 py-1 text-[13px] font-bold text-clay-ink',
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
          <div className="relative mx-auto hidden h-[430px] w-full max-w-[560px] sm:block">
            <svg viewBox="0 0 560 430" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
              {/* Soft ground shadow beneath the clay track */}
              <path
                d={DESKTOP_PATH}
                fill="none"
                stroke="rgb(53 36 74 / 0.12)"
                strokeWidth="44"
                strokeLinecap="round"
                transform="translate(0, 7)"
              />
              {/* Main sculpted white clay road */}
              <path
                ref={pathRef}
                d={DESKTOP_PATH}
                fill="none"
                stroke="rgb(var(--bg-surface))"
                strokeWidth="34"
                strokeLinecap="round"
              />
              {/* Subtle dashed pebble center guide */}
              <path
                d={DESKTOP_PATH}
                fill="none"
                stroke="rgb(var(--edge))"
                strokeOpacity="0.28"
                strokeWidth="3"
                strokeDasharray="6 14"
                strokeLinecap="round"
              />
            </svg>
            {steps.map((step, i) => {
              const pos = positions[i]
              return (
                <div
                  key={step.id}
                  style={{ left: `${(pos.x / 560) * 100}%`, top: `${(pos.y / 430) * 100}%` }}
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

          <div className="flex flex-col gap-3 sm:hidden">
            {steps.map((step, i) => (
              <div key={step.id} className={cn('flex', i % 2 === 0 ? 'justify-start' : 'justify-end')}>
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
