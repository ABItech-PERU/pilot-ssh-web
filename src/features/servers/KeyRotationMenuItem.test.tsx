import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { KeyRotationMenuItem } from '@/features/servers/KeyRotationMenuItem'
import type { ServerUser } from '@/types/api'

function credencial(cambios: Partial<ServerUser> = {}): ServerUser {
  return {
    auth_type: 'password',
    access_level: 'manage',
    server_has_host_key: true,
    last_key_rotation: null,
    key_rotation_due_at: null,
    ...cambios,
  } as ServerUser
}

function montar(datos: ServerUser, onSelect = vi.fn()) {
  render(
    <DropdownMenu open>
      <DropdownMenuTrigger>Acciones</DropdownMenuTrigger>
      <DropdownMenuContent>
        <KeyRotationMenuItem credencial={datos} onSelect={onSelect} />
      </DropdownMenuContent>
    </DropdownMenu>,
  )
  return onSelect
}

describe('KeyRotationMenuItem', () => {
  it('con contraseña ofrece pasar a llave y abre el diálogo', async () => {
    const onSelect = montar(credencial())

    await userEvent.click(screen.getByRole('menuitem', { name: 'Pasar a llave SSH' }))

    expect(onSelect).toHaveBeenCalled()
  })

  it('con llave ofrece rotarla', () => {
    montar(credencial({ auth_type: 'key' }))

    expect(screen.getByRole('menuitem', { name: 'Rotar llave' })).toBeVisible()
  })

  it('sin llave de host sale desactivada y dice por qué', () => {
    montar(credencial({ server_has_host_key: false }))

    const opcion = screen.getByRole('menuitem', { name: /Pasar a llave SSH/ })
    expect(opcion).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByText('Abra una terminal una vez para fijar la llave de host.'),
    ).toBeVisible()
  })

  it('quien no gestiona no la ve', () => {
    montar(credencial({ access_level: 'connect' }))

    expect(screen.queryByRole('menuitem')).toBeNull()
  })
})
