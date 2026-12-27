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
 * Friendly lavender clay blob matching the preview's organic puffy shape & inset lighting.
 * Features a subtle specular clay highlight and occasional blink (disabled under reduced-motion).
 * Never place on admin pages, rejection insights, errors, or delete dialogs.
 */
export function Buddy({ face = 'hello', size = 'md', bob = false, className }: BuddyProps) {
  const scale = size === 'sm' ? 0.56 : size === 'lg' ? 1 : 0.78

  return (
    <div
      aria-hidden="true"
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: 150 * scale, height: 135 * scale }}
    >
      <div
        className={cn('relative', bob && 'animate-buddy-bob')}
        style={{
          width: 150,
          height: 135,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          borderRadius: '48% 52% 45% 55% / 58% 56% 44% 42%',
          background: 'rgb(var(--clay-lavender))',
          boxShadow:
            'inset -10px -12px 20px rgb(31 36 64 / 0.18), inset 10px 12px 20px rgb(255 255 255 / 0.52), 0 18px 28px rgb(0 0 0 / 0.18)',
        }}
      >
        {/* Soft specular clay highlight */}
        <span
          className="absolute left-[28px] top-[18px] h-[18px] w-[46px] -rotate-12 rounded-full bg-white/40"
        />
        <span
          className="absolute left-[78px] top-[16px] h-[9px] w-[14px] rotate-6 rounded-full bg-white/35"
        />

        {/* Left & right eyes */}
        <span
          className={cn(
            'absolute rounded-full',
            face === 'happy'
              ? 'left-[42px] top-[54px] h-[10px] w-[18px] rounded-t-full border-[4.5px] border-b-0 border-clay-ink bg-transparent'
              : 'animate-buddy-blink left-[45px] top-[52px] h-[18px] w-[14px] bg-clay-ink',
          )}
        >
          {face !== 'happy' && (
            <span className="absolute left-[3px] top-[3px] h-[5px] w-[5px] rounded-full bg-white/90" />
          )}
        </span>
        <span
          className={cn(
            'absolute rounded-full',
            face === 'happy'
              ? 'left-[90px] top-[54px] h-[10px] w-[18px] rounded-t-full border-[4.5px] border-b-0 border-clay-ink bg-transparent'
              : 'animate-buddy-blink left-[92px] top-[52px] h-[18px] w-[14px] bg-clay-ink',
          )}
        >
          {face !== 'happy' && (
            <span className="absolute left-[3px] top-[3px] h-[5px] w-[5px] rounded-full bg-white/90" />
          )}
        </span>

        {/* Soft cheeks */}
        <span className="absolute left-[26px] top-[72px] h-[11px] w-[18px] rounded-full bg-clay-pink/65" />
        <span className="absolute left-[106px] top-[72px] h-[11px] w-[18px] rounded-full bg-clay-pink/65" />

        {/* Smile / thinking dots */}
        {face === 'thinking' ? (
          <>
            <span className="absolute left-[63px] top-[86px] h-[6px] w-[24px] rounded-full bg-clay-ink" />
            <span className="absolute -right-2 top-3 h-3 w-3 rounded-full bg-surface shadow-clay-soft" />
            <span className="absolute -right-6 -top-2 h-5 w-5 rounded-full bg-surface shadow-clay-soft" />
          </>
        ) : (
          <i
            className="absolute left-[58px] top-[80px] block h-[17px] w-[34px]"
            style={{
              border: '5px solid rgb(var(--clay-ink))',
              borderTop: 0,
              borderRadius: '0 0 40px 40px',
              background: face === 'happy' ? 'rgb(var(--clay-ink))' : 'transparent',
            }}
          />
        )}
      </div>
    </div>
  )
}
