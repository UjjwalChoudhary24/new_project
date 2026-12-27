import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import type { NavItem } from '@/config/navigation'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'

interface CommandPaletteProps {
  items: NavItem[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CommandPalette({ items, open, onOpenChange }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => item.label.toLowerCase().includes(q) || item.to.toLowerCase().includes(q))
  }, [items, query])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-4 sm:p-5">
        <DialogHeader className="mb-3">
          <DialogTitle className="text-base">Quick jump</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages..."
            aria-label="Search pages"
            className="min-h-[44px] w-full rounded-clay-sm border border-line bg-canvas/70 pl-9 pr-3 text-sm text-ink placeholder:text-ink-faint shadow-clay-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          />
        </div>
        <ul data-lenis-prevent className="mt-3 max-h-72 space-y-1 overflow-y-auto" role="listbox">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-[13px] text-ink-muted">No matching pages.</li>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.to}>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(item.to)
                      onOpenChange(false)
                    }}
                    className={cn(
                      'flex min-h-[44px] w-full items-center gap-3 rounded-clay-sm px-3 text-left text-sm font-medium text-ink transition-colors',
                      'hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              )
            })
          )}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
