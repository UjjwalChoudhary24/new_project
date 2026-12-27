import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

export interface ScrollToOptions {
  offset?: number
  immediate?: boolean
  duration?: number
}

interface SmoothScrollContextValue {
  scrollTo: (target: string | number | HTMLElement, options?: ScrollToOptions) => void
  scrollToTop: (immediate?: boolean) => void
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollTo: (target, options) => {
    if (typeof window === 'undefined') return
    if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: options?.immediate ? 'auto' : 'smooth' })
      return
    }
    const el = typeof target === 'string' ? document.querySelector(target) : target
    el?.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth', block: 'start' })
  },
  scrollToTop: (immediate = false) => {
    if (typeof window === 'undefined') return
    window.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'smooth' })
  },
})

export function useSmoothScroll() {
  return useContext(SmoothScrollContext)
}

/**
 * Smooth wheel scrolling powered by Lenis with native touch momentum on mobile.
 * - Imports `lenis/dist/lenis.css` and disables conflicting CSS `scroll-behavior: smooth`.
 * - Respects `prefers-reduced-motion: reduce`.
 * - Automatically yields wheel events to dialogs, command palettes, and `[data-lenis-prevent]` regions.
 * - Pauses cleanly when Radix locks body scroll so background drift never happens.
 * - Smoothly glides `#anchor` links through Lenis and resets scroll velocity on route changes.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const lenisRef = useRef<Lenis | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    let lenis: Lenis | null = null
    try {
      lenis = new Lenis({
        autoRaf: true,
        lerp: 0.12,
        wheelMultiplier: 0.95,
        smoothWheel: true,
        syncTouch: false,
        overscroll: true,
        prevent: (node) =>
          Boolean(
            node.closest(
              '[data-lenis-prevent], [role="dialog"], [role="listbox"], [data-radix-popper-content-wrapper]',
            ),
          ),
      })
      lenisRef.current = lenis
    } catch {
      // Safe fallback in JSDOM / restricted environments
      return
    }

    // Pause Lenis while a modal/dialog locks body scroll
    const syncScrollLock = () => {
      if (!lenisRef.current) return
      const locked =
        document.body.hasAttribute('data-scroll-locked') ||
        document.body.style.overflow === 'hidden'
      if (locked) {
        lenisRef.current.stop()
      } else {
        lenisRef.current.start()
      }
    }

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(syncScrollLock)
        : null
    observer?.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-scroll-locked', 'style'],
    })

    // Smoothly intercept same-page hash links so Lenis never fights native anchor jumps
    const onAnchorClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      const anchor = target?.closest('a[href^="#"]') as HTMLAnchorElement | null
      if (!anchor) return
      const href = anchor.getAttribute('href')
      if (!href || href === '#') return
      const section = document.querySelector(href)
      if (!section) return
      event.preventDefault()
      lenisRef.current?.scrollTo(section as HTMLElement, { offset: -76, duration: 0.85 })
    }
    document.addEventListener('click', onAnchorClick)

    return () => {
      document.removeEventListener('click', onAnchorClick)
      observer?.disconnect()
      lenis?.destroy()
      lenisRef.current = null
    }
  }, [])

  // Reset Lenis velocity & jump cleanly to top when navigating between routes
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true, force: true })
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }, [pathname])

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options?: ScrollToOptions) => {
      if (typeof window === 'undefined') return
      const offset = options?.offset ?? -76
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, {
          offset: typeof target === 'number' ? 0 : offset,
          immediate: options?.immediate ?? false,
          duration: options?.duration ?? 0.85,
        })
        return
      }
      if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: options?.immediate ? 'auto' : 'smooth' })
        return
      }
      const el = typeof target === 'string' ? document.querySelector(target) : target
      if (el instanceof HTMLElement) {
        const top = el.getBoundingClientRect().top + window.scrollY + offset
        window.scrollTo({ top: Math.max(0, top), behavior: options?.immediate ? 'auto' : 'smooth' })
      }
    },
    [],
  )

  const scrollToTop = useCallback(
    (immediate = false) => {
      scrollTo(0, { immediate, duration: 0.75 })
    },
    [scrollTo],
  )

  const value = useMemo(() => ({ scrollTo, scrollToTop }), [scrollTo, scrollToTop])

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>
}
