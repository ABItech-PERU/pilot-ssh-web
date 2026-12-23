/** Ida y vuelta con Google (OAuth con código y PKCE).
 *
 *  El `state` y el `code_verifier` esperan en `sessionStorage` a que Google
 *  devuelva a `/auth/google`; la API canjea el código con su secreto. */

const CLAVE = 'pilotssh:google'
const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth'

/** Lo que se guarda al salir hacia Google y se recupera al volver. */
export interface ViajeAGoogle {
  state: string
  verifier: string
  invitacion?: string
  desde?: string
}

export interface VueltaDeGoogle {
  code: string
  verifier: string
  invitacion?: string
  desde?: string
}

export function direccionDeVuelta(origen = window.location.origin): string {
  return `${origen}/auth/google`
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function aleatorio(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)))
}

export async function retoDe(verifier: string): Promise<string> {
  const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(huella))
}

/** La dirección de Google para elegir la cuenta, y guarda el viaje. */
export async function prepararViaje(
  clientId: string,
  datos: { invitacion?: string; desde?: string } = {},
): Promise<string> {
  const viaje: ViajeAGoogle = { state: aleatorio(), verifier: aleatorio(), ...datos }
  sessionStorage.setItem(CLAVE, JSON.stringify(viaje))

  const parametros = new URLSearchParams({
    client_id: clientId,
    redirect_uri: direccionDeVuelta(),
    response_type: 'code',
    scope: 'openid email profile',
    state: viaje.state,
    code_challenge: await retoDe(viaje.verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return `${AUTORIZAR}?${parametros}`
}

/** El código si la vuelta corresponde al viaje guardado; si no, `null`.
 *  El viaje se borra siempre, porque cada código sirve una sola vez. */
export function leerVuelta(parametros: URLSearchParams): VueltaDeGoogle | null {
  const guardado = sessionStorage.getItem(CLAVE)
  sessionStorage.removeItem(CLAVE)
  if (!guardado) return null

  const viaje = JSON.parse(guardado) as ViajeAGoogle
  const code = parametros.get('code')
  // Un `state` distinto es una vuelta que esta pestaña no pidió (CSRF).
  if (!code || parametros.get('state') !== viaje.state) return null

  return {
    code,
    verifier: viaje.verifier,
    invitacion: viaje.invitacion,
    desde: viaje.desde,
  }
}
