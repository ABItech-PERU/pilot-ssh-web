import { beforeEach, describe, expect, it } from 'vitest'

import { leerVuelta, prepararViaje, retoDe } from '@/features/auth/google'

describe('prepararViaje', () => {
  beforeEach(() => sessionStorage.clear())

  it('lleva a Google con PKCE, state y la vuelta de esta web', async () => {
    const url = new URL(await prepararViaje('cliente.apps', { invitacion: 'inv-1' }))
    const p = url.searchParams

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(p.get('client_id')).toBe('cliente.apps')
    expect(p.get('redirect_uri')).toBe(`${window.location.origin}/auth/google`)
    expect(p.get('scope')).toBe('openid email profile')
    expect(p.get('code_challenge_method')).toBe('S256')

    const viaje = JSON.parse(sessionStorage.getItem('pilotssh:google')!)
    expect(p.get('state')).toBe(viaje.state)
    expect(p.get('code_challenge')).toBe(await retoDe(viaje.verifier))
    expect(viaje.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(viaje.invitacion).toBe('inv-1')
  })
})

describe('leerVuelta', () => {
  beforeEach(() => sessionStorage.clear())

  const guardar = () =>
    sessionStorage.setItem(
      'pilotssh:google',
      JSON.stringify({ state: 'abc', verifier: 'v'.repeat(43), desde: '/app/servers/1' }),
    )

  it('devuelve el código si el state coincide, y olvida el viaje', () => {
    guardar()

    const vuelta = leerVuelta(new URLSearchParams('code=c-1&state=abc'))

    expect(vuelta).toEqual({
      estado: 'codigo',
      code: 'c-1',
      verifier: 'v'.repeat(43),
      modo: 'entrar',
      invitacion: undefined,
      desde: '/app/servers/1',
    })
    expect(sessionStorage.getItem('pilotssh:google')).toBeNull()
  })

  it('rechaza un state distinto', () => {
    guardar()
    expect(leerVuelta(new URLSearchParams('code=c-1&state=otro'))).toBeNull()
  })

  it('rechaza la vuelta sin viaje guardado', () => {
    expect(leerVuelta(new URLSearchParams('code=c-1&state=abc'))).toBeNull()
  })

  it('sin código, como al cancelar en Google, la vuelta dice cancelado', () => {
    guardar()
    expect(leerVuelta(new URLSearchParams('error=access_denied&state=abc'))).toEqual({
      estado: 'cancelado',
      modo: 'entrar',
    })
  })

  it('recuerda que el viaje era para vincular', async () => {
    const url = new URL(await prepararViaje('cliente.apps', { modo: 'vincular' }))
    const state = url.searchParams.get('state')

    const vuelta = leerVuelta(new URLSearchParams(`code=c-2&state=${state}`))

    expect(vuelta).toMatchObject({ estado: 'codigo', code: 'c-2', modo: 'vincular' })
  })

  it('un segundo uso de la misma vuelta ya no sirve', () => {
    guardar()
    leerVuelta(new URLSearchParams('code=c-1&state=abc'))
    expect(leerVuelta(new URLSearchParams('code=c-1&state=abc'))).toBeNull()
  })
})
