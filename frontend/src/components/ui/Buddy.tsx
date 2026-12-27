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
 * Friendly lavender clay blob matching the preview's exact organic puffy shape & inset lighting.
 * Never place on admin pages, rejection insights, errors, or delete dialogs.
 */
export function Buddy({ face = 'hello', size = 'md', bob = false, className }: BuddyProps) {
  const scale = size === 'sm' ? 0.56 : size === 'lg' ? 1 : 0.78

  return (
    <div
      aria-hidden="true"
      className={cn('relative inline-flex items-center justify-center shrink-0', className)}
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
          background: 'var(--clay-lavender)',
          boxShadow:
            'inset -10px -12px 20px rgb(53 36 74 / 0.18), inset 10px 12px 20px rgb(255 255 255 / 0.52), 0 18px 28px rgb(53 36 74 / 0.15)',
        }}
      >
        {/* Left & right eyes */}
        <span
          className={cn(
            'absolute rounded-full',
            face === 'happy'
              ? 'left-[42px] top-[54px] h-[10px] w-[18px] rounded-t-full border-[4.5px] border-b-0 border-clay-ink bg-transparent'
              : 'left-[45px] top-[52px] h-[18px] w-[14px] bg-clay-ink',
          )}
        />
        <span
          className={cn(
            'absolute rounded-full',
            face === 'happy'
              ? 'left-[90px] top-[54px] h-[10px] w-[18px] rounded-t-full border-[4.5px] border-b-0 border-clay-ink bg-transparent'
              : 'left-[92px] top-[52px] h-[18px] w-[14px] bg-clay-ink',
          )}
        />

        {/* Soft cheeks */}
        <span className="absolute left-[26px] top-[72px] h-[10px] w-[16px] rounded-full bg-clay-pink/60" />
        <span className="absolute left-[108px] top-[72px] h-[10px] w-[16px] rounded-full bg-clay-pink/60" />

        {/* Smile */}
        {face === 'thinking' ? (
          <>
            <span className="absolute left-[63px] top-[86px] h-[6px] w-[24px] rounded-full bg-clay-ink" />
            <span className="absolute -right-2 top-3 h-3 w-3 rounded-full bg-white/90 shadow-sm" />
            <span className="absolute -right-6 -top-2 h-5 w-5 rounded-full bg-white/90 shadow-sm" />
          </>
        ) : (
          <i
            className="absolute left-[58px] top-[80px] block h-[17px] w-[34px]"
            style={{
              border: '5px solid #35244A',
              borderTop: 0,
              borderRadius: '0 0 40px 40px',
              background: face === 'happy' ? '#35244A' : 'transparent',
            }}
          />
        )}
      </div>
    </div>
  )
}
