import { cn } from '@/lib/utils'

export type BuddyFace = 'hello' | 'happy' | 'thinking'

export interface BuddyProps {
  face?: BuddyFace
  size?: 'sm' | 'md' | 'lg'
  /** Gentle 3s bob animation — use on welcome page only */
  bob?: boolean
  className?: string
}

/**
 * OpportuneX clay buddy: a friendly lavender blob (#C9B6FF) drawn in SVG.
 * Never place on admin pages, rejection insights, errors, or delete dialogs.
 */
export function Buddy({ face = 'hello', size = 'md', bob = false, className }: BuddyProps) {
  const px = size === 'sm' ? 56 : size === 'lg' ? 116 : 84

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 120 112"
      aria-hidden="true"
      className={cn('shrink-0 select-none', bob && 'animate-buddy-bob', className)}
    >
      <defs>
        <radialGradient id="opp-buddy-grad" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#E1D5FF" />
          <stop offset="60%" stopColor="#C9B6FF" />
          <stop offset="100%" stopColor="#A992F0" />
        </radialGradient>
        <filter id="opp-buddy-shadow" x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#35244A" floodOpacity="0.18" />
        </filter>
      </defs>
      {/* Organic clay body */}
      <path
        d="M60 12C88 12 106 32 106 60C106 86 88 100 60 100C32 100 14 86 14 60C14 32 32 12 60 12Z"
        fill="url(#opp-buddy-grad)"
        filter="url(#opp-buddy-shadow)"
      />
      {/* Top specular highlight */}
      <ellipse cx="44" cy="30" rx="14" ry="7" fill="#FFFFFF" opacity="0.55" transform="rotate(-18 44 30)" />
      {/* Soft cheek blush */}
      <ellipse cx="36" cy="64" rx="7" ry="4.5" fill="#FF9FB2" opacity="0.6" />
      <ellipse cx="84" cy="64" rx="7" ry="4.5" fill="#FF9FB2" opacity="0.6" />

      {/* Eyes */}
      {face === 'happy' ? (
        <>
          <path d="M39 54 Q46 47 53 54" fill="none" stroke="#35244A" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M67 54 Q74 47 81 54" fill="none" stroke="#35244A" strokeWidth="4.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="46" cy={face === 'thinking' ? 50 : 53} r="5.5" fill="#35244A" />
          <circle cx="74" cy={face === 'thinking' ? 50 : 53} r="5.5" fill="#35244A" />
          <circle cx="48" cy={face === 'thinking' ? 48 : 51} r="1.8" fill="#FFFFFF" />
          <circle cx="76" cy={face === 'thinking' ? 48 : 51} r="1.8" fill="#FFFFFF" />
        </>
      )}

      {/* Mouth */}
      {face === 'hello' && (
        <path d="M49 69 Q60 79 71 69" fill="none" stroke="#35244A" strokeWidth="4.2" strokeLinecap="round" />
      )}
      {face === 'happy' && (
        <path d="M46 67 Q60 84 74 67 Z" fill="#35244A" />
      )}
      {face === 'thinking' && (
        <>
          <path d="M51 71 Q60 67 69 72" fill="none" stroke="#35244A" strokeWidth="4" strokeLinecap="round" />
          <circle cx="94" cy="24" r="5" fill="#FFFFFF" opacity="0.9" />
          <circle cx="104" cy="14" r="8" fill="#FFFFFF" opacity="0.9" />
        </>
      )}
    </svg>
  )
}
