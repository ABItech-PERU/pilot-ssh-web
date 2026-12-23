import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '@/features/auth/api'
import { RegisterPage } from '@/features/auth/RegisterPage'

// jsdom no trae ElementInternals; la etiqueta queda como un elemento más.
vi.mock('@abitechdev/antibot', () => ({}))

vi.mock('@/lib/env', () => ({
  env: { apiUrl: '', ambiente: 'local', turnstileSitekey: 'clave-publica' },
}))

vi.mock('@/components/theme-provider', () => ({
  useTheme: () => ({ resolvedTheme: 'dark' }),
}))

vi.mock('@/features/sitio/use-sitio', () => ({ useSitio: () => ({ data: undefined }) }))

const signIn = vi.fn()
vi.mock('@/features/auth/session', () => ({ useSession: () => ({ signIn }) }))

vi.mock('@/features/auth/api', async (original) => ({
  ...(await original<typeof import('@/features/auth/api')>()),
  register: vi.fn().mockResolvedValue({}),
}))

function montar() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const widget = document.querySelector('abitech-antibot')
  if (!(widget instanceof HTMLElement)) throw new Error('Falta el widget')
  return widget
}

async function llenar() {
  const usuario = userEvent.setup()
  await usuario.type(screen.getByLabelText('Correo'), 'ana@acme.pe')
  await usuario.type(screen.getByLabelText('Contraseña'), 'Clave-Larga-2026')
  await usuario.click(screen.getByRole('checkbox'))
  return usuario
}

function resolverDesafio(widget: HTMLElement, token: string) {
  widget.dispatchEvent(new CustomEvent('antibot-token', { detail: { token } }))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('RegisterPage con Turnstile', () => {
  it('muestra el desafío con la clave pública y la acción del registro', () => {
    const widget = montar()

    expect(widget.getAttribute('sitekey')).toBe('clave-publica')
    expect(widget.getAttribute('action')).toBe('registro')
  })

  it('sigue el tema que muestra la aplicación', () => {
    const widget = montar()

    expect(widget.getAttribute('theme')).toBe('dark')
  })

  it('sin resolver el desafío no envía y lo pide bajo el widget', async () => {
    montar()
    const usuario = await llenar()

    await usuario.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByText('Confirme que no es un robot.')).toBeVisible()
    expect(authApi.register).not.toHaveBeenCalled()
  })

  it('envía el token con el alta', async () => {
    const widget = montar()
    const usuario = await llenar()

    resolverDesafio(widget, 'token-del-widget')
    await usuario.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(vi.mocked(authApi.register).mock.calls[0]?.[0]).toMatchObject({
      'cf-turnstile-response': 'token-del-widget',
    })
  })

  it('si la API rechaza el alta, pide otro desafío', async () => {
    vi.mocked(authApi.register).mockRejectedValueOnce(new Error('rechazado'))
    const widget = montar()
    const reset = vi.fn()
    Object.assign(widget, { reset })
    const usuario = await llenar()

    resolverDesafio(widget, 'token-usado')
    await usuario.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    await vi.waitFor(() => expect(reset).toHaveBeenCalledOnce())
  })
})
