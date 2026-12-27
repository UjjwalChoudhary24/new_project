export { BadgeCheck, CircleDashed } from 'lucide-react'

export function ClayIconPlaceholder({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6" />
    </svg>
  )
}
