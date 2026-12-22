import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { SecurityAlertBadge } from '@/features/servers/server-parts'
import type { Server, ServerUser } from '@/types/api'

function servidor(usuarios: Partial<ServerUser>[], has_host_key = true): Server {
  return {
    id: 's1',
    name: 'VPS Mentora',
    has_host_key,
    users: usuarios.map((u) => ({
      auth_type: 'key',
      last_key_rotation: null,
      key_rotation_due_at: null,
      ...u,
    })),
  } as Server
}

function montar(server: Server) {
  render(
    <MemoryRouter>
      <TooltipProvider>
        <SecurityAlertBadge server={server} />
      </TooltipProvider>
    </MemoryRouter>,
  )
}

describe('SecurityAlertBadge', () => {
  it('con pendientes, lleva a la pestaña Seguridad del servidor', () => {
    montar(servidor([{ auth_type: 'password' }, { auth_type: 'password' }]))

    const enlace = screen.getByRole('link', {
      name: '2 controles de seguridad pendientes',
    })
    expect(enlace).toHaveAttribute('href', '/app/servers/s1/security')
  })

  it('cuenta la llave de host sin fijar', () => {
    montar(servidor([{}], false))

    expect(
      screen.getByRole('link', { name: '1 control de seguridad pendiente' }),
    ).toBeVisible()
  })

  it('con todo al día no se pinta', () => {
    montar(servidor([{}]))

    expect(screen.queryByRole('link')).toBeNull()
  })
})
