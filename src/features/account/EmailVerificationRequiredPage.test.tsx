import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EmailVerificationRequiredPage } from '@/features/account/EmailVerificationRequiredPage'
import * as authApi from '@/features/auth/api'
import { RequireAuth } from '@/routes/guards'
import type { CurrentUser } from '@/types/api'

const sesion = vi.hoisted(() => ({
  user: null as Partial<CurrentUser> | null,
  signOut: vi.fn(),
}))

vi.mock('@/features/auth/session', async (original) => ({
  ...(await original<typeof import('@/features/auth/session')>()),
  useSession: () => ({
    user: sesion.user,
    isAuthenticated: sesion.user !== null,
    isResolving: false,
    signOut: sesion.signOut,
  }),
}))

vi.mock('@/features/sitio/api', async (original) => ({
  ...(await original<typeof import('@/features/sitio/api')>()),
  fetchPublicPricing: vi.fn().mockResolvedValue({
    rules: [
      { resource: 'server', resource_label: 'Servidor', credits_per_day: '10', free_allowance: 1 },
    ],
  }),
}))

vi.mock('@/features/auth/api', () => ({
  requestEmailVerification: vi.fn().mockResolvedValue({ sent: true }),
  verifyEmail: vi.fn().mockResolvedValue({}),
}))

function cuenta(cambios: Partial<CurrentUser> = {}): Partial<CurrentUser> {
  return {
    email: 'ana@acme.pe',
    has_verified_email: false,
    email_code_expires_at: new Date(Date.now() + 600_000).toISOString(),
    onboarding: { completed: true } as CurrentUser['onboarding'],
    ...cambios,
  }
}

function montar(ui: React.ReactNode, ruta = '/') {
  const cliente = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

function conGuardia() {
  montar(
    <Routes>
      <Route element={<RequireAuth />}>
        <Route path="/app/servers" element={<p>Panel de servidores</p>} />
      </Route>
      <Route path="/login" element={<p>Entrar</p>} />
    </Routes>,
    '/app/servers',
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  sesion.user = cuenta()
})

describe('RequireAuth con el correo sin confirmar', () => {
  it('muestra la confirmación en lugar de la aplicación', () => {
    conGuardia()

    expect(screen.getByRole('heading', { name: 'Confirme su correo' })).toBeVisible()
    expect(screen.queryByText('Panel de servidores')).not.toBeInTheDocument()
  })

  it('con el correo confirmado deja pasar', () => {
    sesion.user = cuenta({ has_verified_email: true })

    conGuardia()

    expect(screen.getByText('Panel de servidores')).toBeVisible()
  })
})

describe('EmailVerificationRequiredPage', () => {
  it('dice a qué correo llegó el código y lo confirma', async () => {
    const usuario = userEvent.setup()
    montar(<EmailVerificationRequiredPage />)

    expect(screen.getByText('ana@acme.pe')).toBeVisible()
    await usuario.type(screen.getByLabelText('Código de seis dígitos'), '480915')
    await usuario.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(vi.mocked(authApi.verifyEmail).mock.calls[0]?.[0]).toBe('480915')
  })

  it('dice lo que se gana con las tarifas públicas', async () => {
    montar(<EmailVerificationRequiredPage />)

    expect(await screen.findByText(/500 créditos de regalo, más 1 .+ gratis cada día/)).toBeVisible()
  })

  it('sin código vigente pide uno antes de escribirlo', async () => {
    const usuario = userEvent.setup()
    sesion.user = cuenta({ email_code_expires_at: null })
    montar(<EmailVerificationRequiredPage />)

    expect(screen.queryByLabelText('Código de seis dígitos')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Enviar código' }))

    expect(authApi.requestEmailVerification).toHaveBeenCalled()
    expect(await screen.findByLabelText('Código de seis dígitos')).toBeVisible()
  })

  it('ofrece corregir el correo y cerrar sesión', async () => {
    const usuario = userEvent.setup()
    montar(<EmailVerificationRequiredPage />)

    expect(screen.getByRole('button', { name: 'Cambiarlo' })).toBeVisible()
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(sesion.signOut).toHaveBeenCalled()
  })
})
