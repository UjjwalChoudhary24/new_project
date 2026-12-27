import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import Lenis from 'lenis'

/**
 * Provides buttery smooth wheel/touch scrolling via Lenis across the entire app,
 * automatically respecting `prefers-reduced-motion` and scrolling to top on route changes.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()

  useEffect(() => {
    if (typeof window === 'undefined') return
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    let lenis: Lenis | null = null
    let rafId = 0

    try {
      lenis = new Lenis({
        lerp: 0.09,
        smoothWheel: true,
        touchMultiplier: 1.15,
        autoRaf: false,
      })

      const onRaf = (time: number) => {
        lenis?.raf(time)
        rafId = window.requestAnimationFrame(onRaf)
      }
      rafId = window.requestAnimationFrame(onRaf)
    } catch {
      // Safe fallback in JSDOM / restricted environments
      return
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      lenis?.destroy()
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  return <>{children}</>
}
