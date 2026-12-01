import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as organizationsApi from '@/features/organizations/api'
import { OrganizationPage } from '@/features/organizations/OrganizationPage'
import type { Organization } from '@/types/api'

vi.mock('@/features/organizations/current', async (original) => ({
  ...(await original<typeof import('@/features/organizations/current')>()),
  useCurrentOrganization: () => ({ slug: 'acme', organization: { name: 'Acme' } }),
}))

vi.mock('@/features/organizations/api', async (original) => ({
  ...(await original<typeof import('@/features/organizations/api')>()),
  fetchOrganization: vi.fn(),
  updateOrganization: vi.fn(),
}))

function organizacion(cambios: Partial<Organization>): Organization {
  return {
    id: 'org',
    name: 'Acme',
    slug: 'acme',
    color: 'blue',
    avatar_url: null,
    is_personal: false,
    status: 'active',
    role: 'owner',
    records_sessions: false,
    members_count: 3,
    servers_count: 2,
    credit_balance: '10.00',
    created_at: '2026-11-01T10:00:00Z',
    ...cambios,
  }
}

function montar() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <OrganizationPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('OrganizationPage, grabación de las terminales', () => {
  it('quien administra la enciende', async () => {
    const usuario = userEvent.setup()
    vi.mocked(organizationsApi.fetchOrganization).mockResolvedValue(organizacion({}))
    vi.mocked(organizationsApi.updateOrganization).mockResolvedValue(
      organizacion({ records_sessions: true }),
    )
    montar()

    await usuario.click(
      await screen.findByRole('switch', { name: 'Grabar las terminales' }),
    )

    expect(organizationsApi.updateOrganization).toHaveBeenCalledWith('acme', {
      records_sessions: true,
    })
  })

  it('un miembro la ve sin poder cambiarla', async () => {
    vi.mocked(organizationsApi.fetchOrganization).mockResolvedValue(
      organizacion({ role: 'member', records_sessions: true }),
    )
    montar()

    expect(await screen.findByText('Grabar las terminales')).toBeVisible()
    expect(screen.getByText('Activada')).toBeVisible()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })
})
