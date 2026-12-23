import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  CreatePasswordRow,
  GoogleAccountRow,
  LinkGoogleRow,
} from '@/features/account/AccountGoogleRows'
import * as authApi from '@/features/auth/api'
import type { CurrentUser, SocialAccount } from '@/types/api'

vi.mock('@/features/auth/api', async (original) => ({
  ...(await original<typeof import('@/features/auth/api')>()),
  unlinkSocialAccount: vi.fn().mockResolvedValue(undefined),
  requestPasswordReset: vi.fn().mockResolvedValue({ message: '' }),
}))

let socialLogin: Record<string, { client_id: string }> = {}
vi.mock('@/features/sitio/use-sitio', () => ({
  useSitio: () => ({ data: { social_login: socialLogin } }),
}))

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const GOOGLE: SocialAccount = {
  id: 'g1',
  provider: 'google',
  email: 'ana@gmail.com',
  avatar_url: '',
  connected_at: '2026-12-23T10:00:00Z',
}

function usuario(cambios: Partial<CurrentUser> = {}): CurrentUser {
  return {
    email: 'ana@gmail.com',
    has_password: true,
    social_accounts: [GOOGLE],
    ...cambios,
  } as CurrentUser
}

function montar(elemento: React.ReactNode) {
  render(<QueryClientProvider client={new QueryClient()}>{elemento}</QueryClientProvider>)
}

beforeEach(() => vi.clearAllMocks())

describe('GoogleAccountRow', () => {
  it('muestra el correo de Google y lo desvincula tras confirmar', async () => {
    montar(<GoogleAccountRow user={usuario()} cuenta={GOOGLE} />)
    const persona = userEvent.setup()

    expect(screen.getByText('ana@gmail.com')).toBeInTheDocument()
    await persona.click(screen.getByRole('button', { name: 'Desvincular' }))
    expect(authApi.unlinkSocialAccount).not.toHaveBeenCalled()

    const dialogo = screen.getByRole('alertdialog')
    await persona.click(within(dialogo).getByRole('button', { name: 'Desvincular' }))

    expect(authApi.unlinkSocialAccount).toHaveBeenCalledWith('g1')
  })

  it('sin contraseña no deja desvincular la única forma de entrar', () => {
    montar(<GoogleAccountRow user={usuario({ has_password: false })} cuenta={GOOGLE} />)

    expect(screen.queryByRole('button', { name: 'Desvincular' })).toBeNull()
    expect(
      screen.getByText('Cree una contraseña para desvincularla.'),
    ).toBeInTheDocument()
  })
})

describe('CreatePasswordRow', () => {
  it('envía el enlace para crearla al correo de la cuenta', async () => {
    montar(<CreatePasswordRow user={usuario({ has_password: false })} />)

    await userEvent.click(screen.getByRole('button', { name: 'Crear contraseña' }))

    expect(authApi.requestPasswordReset).toHaveBeenCalledWith('ana@gmail.com')
    expect(toast.success).toHaveBeenCalledWith(
      'Le enviamos un enlace a ana@gmail.com para crearla.',
    )
  })
})

describe('LinkGoogleRow', () => {
  it('sin Google configurado en la API no se muestra', () => {
    socialLogin = {}
    montar(<LinkGoogleRow />)
    expect(screen.queryByRole('button', { name: 'Vincular' })).toBeNull()
  })

  it('lleva a Google recordando que es para vincular', async () => {
    socialLogin = { google: { client_id: 'cliente.apps' } }
    const assign = vi.fn()
    vi.stubGlobal('location', {
      ...window.location,
      assign,
      origin: window.location.origin,
    })
    montar(<LinkGoogleRow />)

    await userEvent.click(screen.getByRole('button', { name: 'Vincular' }))

    expect(new URL(assign.mock.calls[0]?.[0] as string).hostname).toBe(
      'accounts.google.com',
    )
    expect(JSON.parse(sessionStorage.getItem('pilotssh:google')!).modo).toBe('vincular')
    vi.unstubAllGlobals()
  })

  it('vuelve a habilitarse si regresa de Google con el botón atrás', async () => {
    socialLogin = { google: { client_id: 'cliente.apps' } }
    vi.stubGlobal('location', {
      ...window.location,
      assign: vi.fn(),
      origin: window.location.origin,
    })
    montar(<LinkGoogleRow />)
    const boton = screen.getByRole('button', { name: 'Vincular' })

    await userEvent.click(boton)
    expect(boton).toBeDisabled()

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expect(boton).toBeEnabled()
    vi.unstubAllGlobals()
  })
})
