import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as serversApi from '@/features/servers/api'
import { CredentialFormDialog } from '@/features/servers/CredentialFormDialog'
import type { ServerUser } from '@/types/api'

vi.mock('@/features/servers/api', async (original) => ({
  ...(await original<typeof import('@/features/servers/api')>()),
  updateCredential: vi.fn(),
}))

vi.mock('@/features/organizations/current', () => ({
  useCurrentOrganization: () => ({ slug: 'acme' }),
}))

function credencial(cambios: Partial<ServerUser> = {}): ServerUser {
  return {
    id: 'c1',
    server: 's1',
    server_name: 'web-1',
    server_ip: '10.0.0.11',
    username: 'deploy',
    auth_type: 'key',
    has_password: false,
    has_private_key: true,
    working_directory: '',
    links: [],
    labels: {},
    notes: '',
    last_used_at: null,
    total_sessions: 0,
    people_count: 0,
    average_session_time: 'N/A',
    created_by_name: null,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    access_level: 'manage',
    public_key: 'ssh-ed25519 AAAAC3Nza pilotssh:c1',
    key_fingerprint: 'SHA256:k2Pq',
    key_rotated_at: '2026-11-01T10:00:00Z',
    key_rotation_days: 30,
    key_rotation_due_at: '2026-12-01T10:00:00Z',
    last_key_rotation: null,
    server_has_host_key: true,
    ...cambios,
  }
}

function montar(editada: ServerUser) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CredentialFormDialog
        server={{ id: 's1', name: 'web-1' }}
        credential={editada}
        open
        onOpenChange={() => {}}
      />
    </QueryClientProvider>,
  )
}

async function pasarAContrasena() {
  const usuario = userEvent.setup()
  await usuario.click(screen.getByRole('combobox', { name: 'Cómo entra' }))
  await usuario.click(await screen.findByRole('option', { name: 'Con contraseña' }))
  return usuario
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CredentialFormDialog al editar', () => {
  it('al pasar de llave a contraseña la exige', async () => {
    montar(credencial())
    const usuario = await pasarAContrasena()

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Indique la contraseña de ese usuario.')).toBeVisible()
    expect(serversApi.updateCredential).not.toHaveBeenCalled()
  })

  it('avisa que Pilot quitará su llave del servidor', async () => {
    montar(credencial())
    await pasarAContrasena()

    expect(screen.getByText(/Pilot quitará su llave del servidor/)).toBeVisible()
  })

  it('sin cambiar la forma de entrar, vacía conserva la actual', async () => {
    vi.mocked(serversApi.updateCredential).mockResolvedValue(credencial())
    const usuario = userEvent.setup()
    montar(credencial({ auth_type: 'password', public_key: '', key_fingerprint: null }))

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(serversApi.updateCredential).toHaveBeenCalledOnce()
  })
})
