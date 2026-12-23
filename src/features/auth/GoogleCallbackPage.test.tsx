import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GoogleCallbackPage } from '@/features/auth/GoogleCallbackPage'
import { ApiError } from '@/lib/api-error'
import type { CurrentUser } from '@/types/api'

const signInWithProvider = vi.fn()
vi.mock('@/features/auth/session', () => ({
  useSession: () => ({ signInWithProvider, completeTwoFactor: vi.fn() }),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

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
    <MemoryRouter initialEntries={[`/auth/google${busqueda}`]}>
      <Routes>
        <Route path="/auth/google" element={<GoogleCallbackPage />} />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  signInWithProvider.mockReset()
})

describe('GoogleCallbackPage', () => {
  it('canjea el código con su verifier y abre el panel', async () => {
    guardarViaje()
    signInWithProvider.mockResolvedValue({
      estado: 'listo',
      user: usuario(true),
      creada: false,
    })

    montar()

    expect(await screen.findByText('En /app/servers')).toBeInTheDocument()
    expect(signInWithProvider).toHaveBeenCalledWith('google', {
      code: 'c-1',
      code_verifier: 'v'.repeat(43),
      terms_version: expect.any(String),
      invitation: undefined,
    })
  })

  it('una cuenta nueva pasa por el alta guiada', async () => {
    guardarViaje()
    signInWithProvider.mockResolvedValue({
      estado: 'listo',
      user: usuario(false),
      creada: true,
    })

    montar()

    expect(await screen.findByText('En /onboarding')).toBeInTheDocument()
  })

  it('una cuenta existente con invitación vuelve a aceptarla', async () => {
    guardarViaje({ invitacion: 'inv-1' })
    signInWithProvider.mockResolvedValue({
      estado: 'listo',
      user: usuario(true),
      creada: false,
    })

    montar()

    expect(await screen.findByText('En /invitations/inv-1')).toBeInTheDocument()
  })

  it('con dos pasos pide el código', async () => {
    guardarViaje()
    signInWithProvider.mockResolvedValue({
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
    signInWithProvider.mockRejectedValue(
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

  it('sin viaje guardado no llama a la API', async () => {
    montar()

    expect(await screen.findByText(/No pudimos completar el acceso/)).toBeInTheDocument()
    expect(signInWithProvider).not.toHaveBeenCalled()
  })
})
