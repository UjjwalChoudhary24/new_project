import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from '@/context/ThemeContext'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { SystemStatusCard } from '@/components/common/SystemStatusCard'

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('HireProof AI Foundation UI', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('cycles through light, dark, and night themes and persists selection', () => {
    renderWithProviders(<ThemeToggle />)
    const toDark = screen.getByRole('button', { name: /switch to dark mode/i })
    fireEvent.click(toDark)

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.classList.contains('night')).toBe(false)
    expect(window.localStorage.getItem('hireproof-theme')).toBe('dark')

    const toNight = screen.getByRole('button', { name: /switch to night mode/i })
    fireEvent.click(toNight)

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.classList.contains('night')).toBe(true)
    expect(window.localStorage.getItem('hireproof-theme')).toBe('night')

    const toLight = screen.getByRole('button', { name: /switch to light mode/i })
    fireEvent.click(toLight)

    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.classList.contains('night')).toBe(false)
    expect(window.localStorage.getItem('hireproof-theme')).toBe('light')
  })

  it('displays live backend readiness data when API responds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'degraded',
          app_name: 'HireProof AI',
          version: '0.1.0',
          database: { status: 'unavailable', detail: 'unreachable (OperationalError)' },
          ai_provider: { status: 'not_configured', detail: 'gemini (gemini-2.5-flash)' },
          pdf_engine: { status: 'planned', detail: 'playwright (wired in Slice 1.5)' },
        }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    )

    renderWithProviders(<SystemStatusCard />)

    await waitFor(() => {
      expect(screen.getByText(/HireProof AI v0\.1\.0/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/gemini \(gemini-2\.5-flash\)/i)).toBeInTheDocument()
    expect(screen.getByText(/playwright/i)).toBeInTheDocument()
  })

  it('shows honest offline error state when backend API is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Connection refused'))

    renderWithProviders(<SystemStatusCard />)

    await waitFor(() => {
      expect(screen.getByText(/Backend API is currently unreachable/i)).toBeInTheDocument()
    })
  })
})
