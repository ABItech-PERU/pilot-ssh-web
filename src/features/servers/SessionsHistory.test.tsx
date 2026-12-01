import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import * as serversApi from '@/features/servers/api'
import { SessionsHistory } from '@/features/servers/SessionsHistory'
import type { TerminalSession } from '@/types/api'

const organizacion = vi.hoisted(() => ({ role: 'owner' as 'owner' | 'member' }))
vi.mock('@/features/organizations/current', async (original) => ({
  ...(await original<typeof import('@/features/organizations/current')>()),
  useCurrentOrganization: () => ({ organization: { role: organizacion.role } }),
}))

const reproductor = vi.hoisted(() => ({
  create: vi.fn((..._args: unknown[]) => ({ dispose: vi.fn() })),
}))
vi.mock('asciinema-player', () => reproductor)
vi.mock('asciinema-player/dist/bundle/asciinema-player.css', () => ({}))

vi.mock('@/features/servers/api', async (original) => ({
  ...(await original<typeof import('@/features/servers/api')>()),
  fetchRecording: vi.fn().mockResolvedValue('{"version": 2}\n[0.5, "o", "$ ls"]\n'),
}))

function sesion(cambios: Partial<TerminalSession>): TerminalSession {
  return {
    id: 's1',
    server: 'srv',
    user: 'cred',
    username: 'deploy',
    opened_by_name: 'Ana',
    started_at: '2026-12-01T10:00:00Z',
    ended_at: '2026-12-01T10:05:00Z',
    status: 'closed',
    duration: '5m',
    client_ip: '203.0.113.7',
    has_recording: false,
    ...cambios,
  }
}

/** La tabla de escritorio; las tarjetas móviles repiten las filas. */
const tabla = async () => within(await screen.findByRole('table'))

function montar(filas: TerminalSession[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <MemoryRouter>
          <SessionsHistory
            clave={() => ['historial']}
            pedir={() =>
              Promise.resolve({
                count: filas.length,
                next: null,
                previous: null,
                results: filas,
              })
            }
            total={filas.length}
          />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  organizacion.role = 'owner'
})

describe('SessionsHistory con grabaciones', () => {
  it('ofrece ver la grabación solo de las sesiones grabadas', async () => {
    montar([
      sesion({ id: 'grabada', has_recording: true }),
      sesion({ id: 'sin-grabar', opened_by_name: 'Beto' }),
    ])

    const filas = await tabla()

    expect(
      await filas.findByRole('button', { name: 'Ver la grabación de la sesión de Ana' }),
    ).toBeInTheDocument()
    expect(
      filas.queryByRole('button', { name: 'Ver la grabación de la sesión de Beto' }),
    ).not.toBeInTheDocument()
  })

  it('un miembro no ve el botón', async () => {
    organizacion.role = 'member'
    montar([sesion({ has_recording: true })])

    const filas = await tabla()
    await filas.findByText('Ana')

    expect(
      filas.queryByRole('button', { name: /Ver la grabación/ }),
    ).not.toBeInTheDocument()
  })

  it('abre la grabación en el reproductor', async () => {
    const usuario = userEvent.setup()
    montar([sesion({ id: 'grabada', has_recording: true })])

    await usuario.click(
      await (
        await tabla()
      ).findByRole('button', {
        name: 'Ver la grabación de la sesión de Ana',
      }),
    )

    expect(
      await screen.findByRole('dialog', { name: 'Grabación de la terminal' }),
    ).toBeVisible()
    expect(serversApi.fetchRecording).toHaveBeenCalledWith('srv', 'grabada')
    await vi.waitFor(() => expect(reproductor.create).toHaveBeenCalledOnce())
    expect(reproductor.create.mock.calls[0]?.[0]).toEqual({
      data: '{"version": 2}\n[0.5, "o", "$ ls"]\n',
    })
  })
})
