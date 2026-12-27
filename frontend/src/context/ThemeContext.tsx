import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemeMode = 'light' | 'dark' | 'night' | 'system'
export type HeadlineFont = 'fraunces' | 'shantell' | 'baloo'
export type ResolvedTheme = 'light' | 'dark' | 'night'

export const HEADLINE_FONTS: Array<{
  id: HeadlineFont
  label: string
  family: string
  soft: number
  previewText: string
}> = [
  {
    id: 'fraunces',
    label: 'Soft serif',
    family: "'Fraunces Variable', Georgia, serif",
    soft: 100,
    previewText: 'Aa',
  },
  {
    id: 'shantell',
    label: 'Handmade',
    family: "'Shantell Sans', 'Nunito Variable', cursive",
    soft: 0,
    previewText: 'Aa',
  },
  {
    id: 'baloo',
    label: 'Bubbly',
    family: "'Baloo 2', 'Nunito Variable', sans-serif",
    soft: 0,
    previewText: 'Aa',
  },
]

const THEME_META_COLOR: Record<ResolvedTheme, string> = {
  light: '#E4F1FB',
  dark: '#0F172A',
  night: '#080A0F',
}

interface ThemeContextValue {
  /** Active resolved theme ('light', 'dark', or 'night') */
  theme: ResolvedTheme
  /** Stored preference ('light', 'dark', 'night', or 'system') */
  preference: ThemeMode
  setPreference: (mode: ThemeMode) => void
  /** Cycles light -> dark -> night -> light */
  toggleTheme: () => void
  /** Active headline typeface */
  headlineFont: HeadlineFont
  setHeadlineFont: (font: HeadlineFont) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)
// Kept unchanged so existing saved user theme preferences remain intact.
const STORAGE_KEY = 'hireproof-theme'
const FONT_STORAGE_KEY = 'opportunex-headline-font'

function readStoredPreference(): ThemeMode {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage?.getItem !== 'function') {
      return 'system'
    }
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'night' || saved === 'system') {
      return saved
    }
    return 'system'
  } catch {
    return 'system'
  }
}

function readStoredFont(): HeadlineFont {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage?.getItem !== 'function') {
      return 'fraunces'
    }
    const saved = window.localStorage.getItem(FONT_STORAGE_KEY)
    if (saved === 'fraunces' || saved === 'shantell' || saved === 'baloo') return saved
    return 'fraunces'
  } catch {
    return 'fraunces'
  }
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

export function getNextTheme(current: ResolvedTheme): ResolvedTheme {
  if (current === 'light') return 'dark'
  if (current === 'dark') return 'night'
  return 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemeMode>(readStoredPreference)
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme)
  const [headlineFont, setHeadlineFontState] = useState<HeadlineFont>(readStoredFont)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light')
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const resolved: ResolvedTheme = preference === 'system' ? systemTheme : preference

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolved === 'dark' || resolved === 'night')
    root.classList.toggle('night', resolved === 'night')
    root.dataset.theme = resolved

    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', THEME_META_COLOR[resolved])
    }

    try {
      if (typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(STORAGE_KEY, preference)
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, [resolved, preference])

  useEffect(() => {
    const def = HEADLINE_FONTS.find((f) => f.id === headlineFont) ?? HEADLINE_FONTS[0]
    document.documentElement.style.setProperty('--font-head', def.family)
    document.documentElement.style.setProperty(
      '--font-head-settings',
      def.soft ? `'SOFT' ${def.soft}` : 'normal',
    )
    document.documentElement.dataset.headFont = def.id
    try {
      if (typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(FONT_STORAGE_KEY, headlineFont)
      }
    } catch {
      // Ignore storage errors
    }
  }, [headlineFont])

  const setPreference = (mode: ThemeMode) => setPreferenceState(mode)
  const setHeadlineFont = (font: HeadlineFont) => setHeadlineFontState(font)
  const toggleTheme = () =>
    setPreferenceState((prev) => {
      const current: ResolvedTheme = prev === 'system' ? systemTheme : prev
      return getNextTheme(current)
    })

  return (
    <ThemeContext.Provider
      value={{
        theme: resolved,
        preference,
        setPreference,
        toggleTheme,
        headlineFont,
        setHeadlineFont,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
