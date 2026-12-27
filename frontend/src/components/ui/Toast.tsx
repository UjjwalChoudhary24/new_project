import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastTone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  title: string
  tone: ToastTone
}

interface ToastContextValue {
  push: (title: string, tone?: ToastTone) => void
  success: (title: string) => void
  error: (title: string) => void
  info: (title: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)
let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (title: string, tone: ToastTone = 'info') => {
      const id = nextId++
      setItems((prev) => [...prev.slice(-3), { id, title, tone }])
      window.setTimeout(() => dismiss(id), tone === 'error' ? 6000 : 3800)
    },
    [dismiss],
  )

  const value: ToastContextValue = {
    push,
    success: (title) => push(title, 'success'),
    error: (title) => push(title, 'error'),
    info: (title) => push(title, 'info'),
  }

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-24 sm:right-6"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-clay-sm border bg-surface px-4 py-3 text-sm font-medium text-ink shadow-clay-raised',
              item.tone === 'success' && 'border-status-ok/50',
              item.tone === 'error' && 'border-status-err/60',
              item.tone === 'info' && 'border-line',
            )}
          >
            {item.tone === 'success' && (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
            )}
            {item.tone === 'error' && (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-err" aria-hidden="true" />
            )}
            {item.tone === 'info' && (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 break-words">{item.title}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-0.5 text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    // Graceful no-op fallback for isolated unit tests that don't wrap ToastProvider.
    return {
      push: () => {},
      success: () => {},
      error: () => {},
      info: () => {},
    }
  }
  return ctx
}
