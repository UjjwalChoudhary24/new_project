import { cn } from '@/lib/utils'

export interface ScoreRingProps {
  /** Percentage from 0 to 100 */
  value: number
  size?: number
  stroke?: number
  label?: string
  sublabel?: string
  tone?: 'brand' | 'ok' | 'pending' | 'err'
  className?: string
}

export function ScoreRing({
  value,
  size = 112,
  stroke = 14,
  label,
  sublabel,
  tone = 'brand',
  className,
}: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (clamped / 100) * circumference

  const strokeColor =
    tone === 'ok'
      ? 'rgb(var(--status-ok))'
      : tone === 'pending'
        ? 'rgb(var(--status-pending))'
        : tone === 'err'
          ? 'rgb(var(--status-err))'
          : 'rgb(var(--accent))'

  return (
    <div
      className={cn('inline-flex flex-col items-center gap-1.5', className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={label ?? 'Score'}
    >
      <div
        className="relative flex items-center justify-center rounded-full shadow-clay-soft"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgb(var(--clay-raw))"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={cn(
              'tabular-nums font-display leading-none text-ink',
              size >= 120 ? 'text-[31px]' : size >= 96 ? 'text-[28px]' : 'text-xl',
            )}
          >
            {clamped}%
          </span>
        </div>
      </div>
      {(label || sublabel) && (
        <div className="text-center leading-tight">
          {label && <p className="text-[13px] font-semibold text-ink">{label}</p>}
          {sublabel && <p className="text-[13px] text-ink-muted">{sublabel}</p>}
        </div>
      )}
    </div>
  )
}
