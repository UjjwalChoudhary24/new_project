import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { SmoothScrollProvider } from '@/components/layout/SmoothScrollProvider'
import { CapsuleNav } from '@/components/layout/CapsuleNav'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
import {
  BRAND_ICON,
  CANDIDATE_BOTTOM_NAV,
  CANDIDATE_NAV_GROUPS,
  CANDIDATE_NAV_ITEMS,
} from '@/config/navigation'
import { LandingPage } from '@/pages/LandingPage'
import { TeamPage, ContactPage } from '@/pages/public/CompanyPages'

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

describe('Clay path shell & rebuilt public pages', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-head-font')
  })

  it('switches headline font token across all three preview fonts', () => {
    wrap(<HeadlineFontPicker />)

    fireEvent.click(screen.getByRole('button', { name: /handmade/i }))
    expect(document.documentElement.dataset.headFont).toBe('shantell')

    fireEvent.click(screen.getByRole('button', { name: /bubbly/i }))
    expect(document.documentElement.dataset.headFont).toBe('baloo')

    fireEvent.click(screen.getByRole('button', { name: /soft serif/i }))
    expect(document.documentElement.dataset.headFont).toBe('fraunces')
  })

  it('renders LandingPage with zero top header bar, bottom capsule dock, and interactive skills', () => {
    wrap(<LandingPage />)

    // No sticky top <header> banner anywhere
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: /website navigation/i })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /your skills deserve more than just a resume/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /headline font/i })).toBeInTheDocument()

    // Toggle a skill piece in the Try-it sample workbench
    fireEvent.click(screen.getByRole('button', { name: /docker/i }))
    expect(screen.getByRole('button', { name: /docker \(verified\)/i })).toBeInTheDocument()
  })

  it('renders TeamPage with co-founders and ContactPage with honest draft flow', () => {
    const first = wrap(<TeamPage />, ['/team'])
    expect(screen.getByText('Ujjwal Kumar')).toBeInTheDocument()
    expect(screen.getByText('Amit Kumar Prasad')).toBeInTheDocument()
    expect(screen.getByText('Chandrashekhar Ahirwar')).toBeInTheDocument()
    first.unmount()

    wrap(<ContactPage />, ['/contact'])
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aarav' } })
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'aarav@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/subject/i), { target: { value: 'Partnership' } })
    fireEvent.change(screen.getByLabelText(/message/i), { target: { value: 'Hello team!' } })
    fireEvent.click(screen.getByRole('button', { name: /prepare message/i }))
    expect(screen.getByText(/draft prepared/i)).toBeInTheDocument()
  })

  it('embeds brand, theme toggle, search, and Menu inside signed-in CapsuleNav', () => {
    wrap(
      <CapsuleNav
        brandTo="/candidate/dashboard"
        brandLabel="OpportuneX home"
        brandIcon={BRAND_ICON}
        primaryItems={CANDIDATE_BOTTOM_NAV}
        allItems={CANDIDATE_NAV_ITEMS}
        groups={CANDIDATE_NAV_GROUPS}
        label="Candidate capsule navigation"
      />,
      ['/candidate/dashboard'],
    )

    expect(screen.getByRole('link', { name: /opportunex home/i })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: /candidate capsule navigation/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /open all pages menu/i }))
    expect(screen.getByText(/where to next\?/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /skill proof/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /headline font/i })).toBeInTheDocument()
  })
})
