import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ContinuarConGoogle } from '@/features/auth/ContinuarConGoogle'
import type { SiteInfo } from '@/types/api'

let socialLogin: SiteInfo['social_login'] = {}
vi.mock('@/features/sitio/use-sitio', () => ({
  useSitio: () => ({ data: { social_login: socialLogin } }),
}))

const assign = vi.fn()

beforeEach(() => {
  sessionStorage.clear()
  assign.mockReset()
  vi.stubGlobal('location', {
    ...window.location,
    assign,
    origin: window.location.origin,
  })
})

afterEach(() => vi.unstubAllGlobals())

function montar(invitacion?: string) {
  render(
    <MemoryRouter>
      <ContinuarConGoogle invitacion={invitacion} />
    </MemoryRouter>,
  )
}

describe('ContinuarConGoogle', () => {
  it('no se muestra si la API no tiene Google configurado', () => {
    socialLogin = {}
    montar()
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull()
  })

  it('lleva a Google con el client ID y recuerda la invitación', async () => {
    socialLogin = { google: { client_id: 'cliente.apps' } }
    montar('inv-1')

    await userEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(assign).toHaveBeenCalledOnce()
    const destino = new URL(assign.mock.calls[0]?.[0] as string)
    expect(destino.hostname).toBe('accounts.google.com')
    expect(destino.searchParams.get('client_id')).toBe('cliente.apps')
    expect(JSON.parse(sessionStorage.getItem('pilotssh:google')!).invitacion).toBe(
      'inv-1',
    )
  })

  it('vuelve a habilitarse si regresa de Google con el botón atrás', async () => {
    socialLogin = { google: { client_id: 'cliente.apps' } }
    montar()
    const boton = screen.getByRole('button', { name: 'Continuar con Google' })

    await userEvent.click(boton)
    expect(boton).toBeDisabled()

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expect(boton).toBeEnabled()
  })

  it('dice que continuar acepta los términos y la política', () => {
    socialLogin = { google: { client_id: 'cliente.apps' } }
    montar()

    expect(screen.getByRole('link', { name: 'Términos' })).toHaveAttribute(
      'href',
      '/terms',
    )
    expect(screen.getByRole('link', { name: 'Política de privacidad' })).toHaveAttribute(
      'href',
      '/privacy',
    )
  })
})
