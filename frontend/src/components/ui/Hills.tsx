import { cn } from '@/lib/utils'

export function Hills({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 130"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn('block h-16 w-full sm:h-24', className)}
    >
      <path
        d="M0 78 C220 12, 420 120, 680 56 C890 4, 1060 92, 1200 42 L1200 130 L0 130 Z"
        fill="var(--hill)"
        opacity="0.72"
      />
      <path
        d="M0 98 C280 42, 520 126, 820 74 C990 44, 1110 100, 1200 76 L1200 130 L0 130 Z"
        fill="var(--hill)"
      />
    </svg>
  )
}
