import { cn } from '@/lib/utils'

/**
 * Smooth domed clay hill spanning full width — matches the preview landscape silhouette.
 */
export function Hills({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'h-24 w-full bg-hill sm:h-32',
        className,
      )}
      style={{ borderRadius: '50% 50% 0 0 / 100% 100% 0 0' }}
    />
  )
}
