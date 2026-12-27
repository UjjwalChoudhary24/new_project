import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { SmoothScrollProvider } from '@/components/layout/SmoothScrollProvider'
import { CapsuleNav } from '@/components/layout/CapsuleNav'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
import { CANDIDATE_BOTTOM_NAV, CANDIDATE_NAV_GROUPS, CANDIDATE_NAV_ITEMS } from '@/config/navigation'
import { LandingPage } from '@/pages/LandingPage'

function wrap(ui: React.ReactElement, initialEntries: string[] = ['/']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <SmoothScrollProvider>{ui}</SmoothScrollProvider>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('Clay path shell & smooth scroll UX', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-head-font')
  })

  it('switches headline font token across all three preview fonts', () => {
    wrap(<HeadlineFontPicker />)

    const handmade = screen.getByRole('button', { name: /handmade/i })
    fireEvent.click(handmade)
    expect(document.documentElement.dataset.headFont).toBe('shantell')

    const bubbly = screen.getByRole('button', { name: /bubbly/i })
    fireEvent.click(bubbly)
    expect(document.documentElement.dataset.headFont).toBe('baloo')

    const softSerif = screen.getByRole('button', { name: /soft serif/i })
    fireEvent.click(softSerif)
    expect(document.documentElement.dataset.headFont).toBe('fraunces')
  })

  it('renders the floating bottom capsule navigation on LandingPage with interactive sample skills', () => {
    wrap(<LandingPage />)

    expect(screen.getByRole('navigation', { name: /landing navigation/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /show them what you can do/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /headline font/i })).toBeInTheDocument()

    // Toggle a skill piece in the Try-it sample workbench
    const dockerPiece = screen.getByRole('button', { name: /docker/i })
    fireEvent.click(dockerPiece)
    expect(screen.getByRole('button', { name: /docker \(verified\)/i })).toBeInTheDocument()
  })

  it('opens the bottom capsule Menu dialog with grouped links and headline font picker', () => {
    wrap(
      <CapsuleNav
        primaryItems={CANDIDATE_BOTTOM_NAV}
        allItems={CANDIDATE_NAV_ITEMS}
        groups={CANDIDATE_NAV_GROUPS}
        label="Candidate capsule navigation"
      />,
      ['/candidate/dashboard'],
    )

    expect(screen.getByRole('navigation', { name: /candidate capsule navigation/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /open all pages menu/i }))

    expect(screen.getByText(/where to next\?/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /skill proof/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /headline font/i })).toBeInTheDocument()
  })
})
