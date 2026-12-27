import { cn } from '@/lib/utils'

/**
 * Layered clay hills spanning full width — pure CSS with subtle inset crest light.
 */
export function Hills({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('relative h-24 w-full overflow-hidden sm:h-36', className)}>
      {/* Distant softer ridge */}
      <div
        className="absolute -left-[8%] bottom-0 h-[86%] w-[70%] bg-hill-back"
        style={{ borderRadius: '55% 45% 0 0 / 100% 100% 0 0' }}
      />
      <div
        className="absolute -right-[10%] bottom-0 h-[78%] w-[64%] bg-hill-back"
        style={{ borderRadius: '48% 52% 0 0 / 100% 100% 0 0' }}
      />
      {/* Main foreground clay dome matching the preview */}
      <div
        className="absolute inset-x-[-6%] bottom-0 h-[72%] bg-hill"
        style={{
          borderRadius: '50% 50% 0 0 / 100% 100% 0 0',
          boxShadow: 'inset 0 10px 18px rgb(255 255 255 / 0.22)',
        }}
      />
    </div>
  )
}
