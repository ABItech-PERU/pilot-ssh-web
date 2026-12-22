import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import * as serversApi from '@/features/servers/api'
import { KeysSheet } from '@/features/servers/KeysSheet'
import type { KeyRotation, ServerUser } from '@/types/api'

vi.mock('@/features/servers/api', async (original) => ({
  ...(await original<typeof import('@/features/servers/api')>()),
  rotateKey: vi.fn(),
  fetchKeyRotation: vi.fn(),
  updateCredential: vi.fn(),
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
    key_fingerprint: 'SHA256:k2PqAnterior',
    key_rotated_at: '2026-11-01T10:00:00Z',
    key_rotation_days: null,
    key_rotation_due_at: null,
    last_key_rotation: null,
    server_has_host_key: true,
    ...cambios,
  }
}

function rotacion(cambios: Partial<KeyRotation> = {}): KeyRotation {
  return {
    id: 'r1',
    status: 'pendiente',
    step: 'generar',
    error: '',
    old_fingerprint: 'SHA256:k2PqAnterior',
    new_fingerprint: '',
    created_at: '2026-12-02T10:00:00Z',
    finished_at: null,
    ...cambios,
  }
}

function montar(credenciales: ServerUser[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <KeysSheet
          credenciales={credenciales}
          servidor="web-1"
          open
          onOpenChange={() => {}}
        />
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('KeysSheet', () => {
  it('muestra los datos de la llave y su estado', () => {
    montar([credencial()])

    expect(screen.getByText('Ed25519')).toBeVisible()
    expect(screen.getByText('SHA256:k2PqAnterior')).toBeVisible()
    expect(screen.getByText('Sin rotación automática')).toBeVisible()
    expect(screen.getByText('Al día')).toBeVisible()
  })

  it('muestra la huella entera y la copia', async () => {
    const usuario = userEvent.setup()
    const huella = 'SHA256:1/j3eyqI+qdGsQXFDpXfrHfSCkLargaDeVerdad0123456789'
    montar([credencial({ key_fingerprint: huella })])

    expect(screen.getByText(huella)).not.toHaveClass('truncate')
    await usuario.click(screen.getByRole('button', { name: 'Copiar huella' }))

    expect(await navigator.clipboard.readText()).toBe(huella)
  })

  it('explica cómo se comporta la rotación', () => {
    montar([credencial()])

    expect(screen.getByText(/la llave anterior sigue funcionando/)).toBeVisible()
    expect(screen.getByText(/La llave privada nunca sale de Pilot/)).toBeVisible()
  })

  it('confirma qué pasa y muestra la rotación terminada', async () => {
    const usuario = userEvent.setup()
    vi.mocked(serversApi.rotateKey).mockResolvedValue(rotacion())
    vi.mocked(serversApi.fetchKeyRotation).mockResolvedValue(
      rotacion({ status: 'hecha', step: 'retirar', new_fingerprint: 'SHA256:x9FaNueva' }),
    )
    montar([credencial()])

    await usuario.click(screen.getByRole('button', { name: 'Rotar llave' }))
    const dialogo = await screen.findByRole('dialog', { name: '¿Rotar la llave?' })
    expect(within(dialogo).getByText('Qué pasa')).toBeVisible()
    await usuario.click(within(dialogo).getByRole('button', { name: 'Rotar llave' }))

    expect(await screen.findByRole('heading', { name: 'Llave rotada' })).toBeVisible()
    expect(screen.getByText('SHA256:x9FaNueva')).toBeVisible()
    expect(serversApi.rotateKey).toHaveBeenCalledWith('c1')
  })

  it('una credencial con contraseña ofrece pasar a llave y avisa de la contraseña', async () => {
    const usuario = userEvent.setup()
    montar([credencial({ auth_type: 'password', public_key: '', key_fingerprint: null })])

    expect(screen.getByText('Con contraseña')).toBeVisible()
    expect(screen.getByText(/Con llave SSH, Pilot puede rotarla sola/)).toBeVisible()
    await usuario.click(screen.getByRole('button', { name: 'Pasar a llave SSH' }))

    const dialogo = await screen.findByRole('dialog', { name: '¿Pasar a llave SSH?' })
    expect(within(dialogo).getByText('deploy')).toBeVisible()
    expect(
      within(dialogo).getByText(/borra la contraseña guardada en Pilot/),
    ).toBeVisible()
  })

  it('una rotación fallida dice el motivo y que todo quedó igual', async () => {
    const usuario = userEvent.setup()
    vi.mocked(serversApi.rotateKey).mockResolvedValue(rotacion())
    vi.mocked(serversApi.fetchKeyRotation).mockResolvedValue(
      rotacion({
        status: 'fallida',
        step: 'instalar',
        error: 'El servidor rechazó las credenciales.',
      }),
    )
    montar([credencial()])

    await usuario.click(screen.getByRole('button', { name: 'Rotar llave' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Rotar llave' }))

    expect(await screen.findByText('El servidor rechazó las credenciales.')).toBeVisible()
    expect(screen.getByText('Todo quedó como estaba.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled()
  })

  it('sin la llave de host fijada no deja rotar y dice por qué', () => {
    montar([credencial({ server_has_host_key: false })])

    expect(screen.getByRole('button', { name: 'Rotar llave' })).toBeDisabled()
    expect(
      screen.getByText('Abra una terminal una vez para fijar la llave de host.'),
    ).toBeVisible()
  })

  it('quien no gestiona ve la llave sin poder rotarla ni programarla', () => {
    montar([credencial({ access_level: 'connect' })])

    expect(screen.getByRole('button', { name: 'Rotar llave' })).toBeDisabled()
    expect(screen.queryByRole('combobox', { name: 'Rotación automática' })).toBeNull()
  })

  it('programa la rotación automática', async () => {
    const usuario = userEvent.setup()
    vi.mocked(serversApi.updateCredential).mockResolvedValue(
      credencial({ key_rotation_days: 90 }),
    )
    montar([credencial()])

    await usuario.click(screen.getByRole('combobox', { name: 'Rotación automática' }))
    await usuario.click(
      await screen.findByRole('option', { name: 'Cada 90 días (recomendado)' }),
    )

    expect(serversApi.updateCredential).toHaveBeenCalledWith('c1', {
      key_rotation_days: 90,
    })
  })
})
