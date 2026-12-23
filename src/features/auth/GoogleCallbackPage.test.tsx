import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '@/features/auth/api'
import { GoogleCallbackPage } from '@/features/auth/GoogleCallbackPage'
import { ApiError } from '@/lib/api-error'
import type { CurrentUser } from '@/types/api'

const sesion = vi.hoisted(() => ({
  signInWithProvider: vi.fn(),
  completeTwoFactor: vi.fn(),
  isAuthenticated: false,
  isResolving: false,
}))
vi.mock('@/features/auth/session', () => ({
  CLAVE_USUARIO: ['current-user'],
  useSession: () => sesion,
}))

vi.mock('@/features/auth/api', async (original) => ({
  ...(await original<typeof import('@/features/auth/api')>()),
  linkSocialAccount: vi.fn(),
}))

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

function usuario(completado: boolean): CurrentUser {
  return { onboarding: { completed: completado } } as CurrentUser
}

function guardarViaje(extra: Record<string, string> = {}) {
  sessionStorage.setItem(
    'pilotssh:google',
    JSON.stringify({ state: 'abc', verifier: 'v'.repeat(43), ...extra }),
  )
}

function Destino() {
  const { pathname } = useLocation()
  return <p>En {pathname}</p>
}

function montar(busqueda = '?code=c-1&state=abc') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/auth/google${busqueda}`]}>
        <Routes>
          <Route path="/auth/google" element={<GoogleCallbackPage />} />
          <Route path="*" element={<Destino />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  vi.clearAllMocks()
  sesion.isAuthenticated = false
  sesion.isResolving = false
})

describe('GoogleCallbackPage al entrar', () => {
  it('canjea el código con su verifier y abre el panel', async () => {
    guardarViaje()
    sesion.signInWithProvider.mockResolvedValue({
      estado: 'listo',
      user: usuario(true),
      creada: false,
    })

    montar()

    expect(await screen.findByText('En /app/servers')).toBeInTheDocument()
    expect(sesion.signInWithProvider).toHaveBeenCalledWith('google', {
      code: 'c-1',
      code_verifier: 'v'.repeat(43),
      terms_version: expect.any(String),
      invitation: undefined,
    })
  })

  it('una cuenta nueva pasa por el alta guiada', async () => {
    guardarViaje()
    sesion.signInWithProvider.mockResolvedValue({
      estado: 'listo',
      user: usuario(false),
      creada: true,
    })

    montar()

    expect(await screen.findByText('En /onboarding')).toBeInTheDocument()
  })

  it('una cuenta existente con invitación vuelve a aceptarla', async () => {
    guardarViaje({ invitacion: 'inv-1' })
    sesion.signInWithProvider.mockResolvedValue({
      estado: 'listo',
      user: usuario(true),
      creada: false,
    })

    montar()

    expect(await screen.findByText('En /invitations/inv-1')).toBeInTheDocument()
  })

  it('con dos pasos pide el código', async () => {
    guardarViaje()
    sesion.signInWithProvider.mockResolvedValue({
      estado: 'dos_pasos',
      challenge: 'desafio',
      email: 'an***@gmail.com',
      metodo: 'app',
      creada: false,
    })

    montar()

    expect(await screen.findByText(/app autenticadora/i)).toBeInTheDocument()
  })

  it('muestra el motivo si la API lo rechaza', async () => {
    guardarViaje()
    sesion.signInWithProvider.mockRejectedValue(
      new ApiError(
        {
          message: 'No pudimos confirmar su cuenta de Google. Inténtelo de nuevo.',
          code: 'proveedor_rechazo',
        },
        400,
      ),
    )

    montar()

    expect(
      await screen.findByText(
        'No pudimos confirmar su cuenta de Google. Inténtelo de nuevo.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Volver a iniciar sesión' }),
    ).toBeInTheDocument()
  })

  it('al cancelar en Google lo dice y no llama a la API', async () => {
    guardarViaje()

    montar('?error=access_denied&state=abc')

    expect(
      await screen.findByText('No se completó el acceso con Google.'),
    ).toBeInTheDocument()
    expect(sesion.signInWithProvider).not.toHaveBeenCalled()
  })

  it('sin viaje guardado, como en otra pestaña, no llama a la API', async () => {
    montar()

    expect(await screen.findByText(/No pudimos completar el acceso/)).toBeInTheDocument()
    expect(sesion.signInWithProvider).not.toHaveBeenCalled()
  })

  it('volver atrás a una vuelta ya usada con la sesión abierta lleva al panel', async () => {
    sesion.isAuthenticated = true

    montar()

    expect(await screen.findByText('En /app/servers')).toBeInTheDocument()
    expect(sesion.signInWithProvider).not.toHaveBeenCalled()
  })

  it('espera a recuperar la sesión antes de usar el código', () => {
    guardarViaje()
    sesion.isResolving = true

    montar()

    expect(sesion.signInWithProvider).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('pilotssh:google')).not.toBeNull()
  })
})

describe('GoogleCallbackPage al vincular desde la cuenta', () => {
  beforeEach(() => {
    sesion.isAuthenticated = true
  })

  it('vincula y vuelve a la cuenta', async () => {
    guardarViaje({ modo: 'vincular' })
    vi.mocked(authApi.linkSocialAccount).mockResolvedValue({} as never)

    montar()

    expect(await screen.findByText('En /app/settings')).toBeInTheDocument()
    expect(authApi.linkSocialAccount).toHaveBeenCalledWith('google', {
      code: 'c-1',
      code_verifier: 'v'.repeat(43),
    })
    expect(toast.success).toHaveBeenCalledWith(
      'Google vinculado. Ya puede entrar con él.',
    )
    expect(sesion.signInWithProvider).not.toHaveBeenCalled()
  })

  it('si la API lo rechaza, vuelve a la cuenta con el motivo', async () => {
    guardarViaje({ modo: 'vincular' })
    vi.mocked(authApi.linkSocialAccount).mockRejectedValue(
      new ApiError(
        {
          message: 'Esa cuenta de Google ya está vinculada a otra cuenta de Pilot SSH.',
          code: 'cuenta_externa_en_uso',
        },
        400,
      ),
    )

    montar()

    expect(await screen.findByText('En /app/settings')).toBeInTheDocument()
    expect(toast.error).toHaveBeenCalledWith(
      'Esa cuenta de Google ya está vinculada a otra cuenta de Pilot SSH.',
    )
  })

  it('al cancelar en Google vuelve a la cuenta sin vincular', async () => {
    guardarViaje({ modo: 'vincular' })

    montar('?error=access_denied&state=abc')

    expect(await screen.findByText('En /app/settings')).toBeInTheDocument()
    expect(authApi.linkSocialAccount).not.toHaveBeenCalled()
  })

  it('si la sesión se cerró mientras tanto, pide entrar de nuevo', async () => {
    sesion.isAuthenticated = false
    guardarViaje({ modo: 'vincular' })

    montar()

    expect(await screen.findByText(/La sesión se cerró/)).toBeInTheDocument()
    expect(authApi.linkSocialAccount).not.toHaveBeenCalled()
  })
})
