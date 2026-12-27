import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'
type ResolvedTheme = 'light' | 'dark'

interface ThemeContextValue {
  /** Active resolved theme ('light' or 'dark') */
  theme: ResolvedTheme
  /** Stored preference ('light', 'dark', or 'system') */
  preference: ThemeMode
  setPreference: (mode: ThemeMode) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)
// Kept unchanged so existing saved user theme preferences remain intact.
const STORAGE_KEY = 'hireproof-theme'

function readStoredPreference(): ThemeMode {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage?.getItem !== 'function') {
      return 'system'
    }
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
    return 'system'
  } catch {
    return 'system'
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemeMode>(readStoredPreference)
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light')
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const resolved: ResolvedTheme = preference === 'system' ? systemTheme : preference

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    try {
      if (typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(STORAGE_KEY, preference)
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, [resolved, preference])

  const setPreference = (mode: ThemeMode) => setPreferenceState(mode)
  const toggleTheme = () =>
    setPreferenceState((prev) => {
      const current = prev === 'system' ? systemTheme : prev
      return current === 'light' ? 'dark' : 'light'
    })

  return (
    <ThemeContext.Provider value={{ theme: resolved, preference, setPreference, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
