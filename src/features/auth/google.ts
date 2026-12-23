/** Ida y vuelta con Google (OAuth con código y PKCE).
 *
 *  El `state` y el `code_verifier` esperan en `sessionStorage` a que Google
 *  devuelva a `/auth/google`; la API canjea el código con su secreto. */

const CLAVE = 'pilotssh:google'
const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth'

/** Entrar abre la sesión; vincular suma Google a la cuenta con sesión. */
export type ModoDeGoogle = 'entrar' | 'vincular'

interface DatosDelViaje {
  modo?: ModoDeGoogle
  invitacion?: string
  desde?: string
}

/** Lo que se guarda al salir hacia Google y se recupera al volver. */
export interface ViajeAGoogle extends DatosDelViaje {
  state: string
  verifier: string
}

/** Con código, o cancelado en Google (sin código). */
export type VueltaDeGoogle =
  | {
      estado: 'codigo'
      code: string
      verifier: string
      modo: ModoDeGoogle
      invitacion?: string
      desde?: string
    }
  | { estado: 'cancelado'; modo: ModoDeGoogle }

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
  datos: DatosDelViaje = {},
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

/** La vuelta si corresponde al viaje guardado; si no, `null`.
 *  El viaje se borra siempre, porque cada código sirve una sola vez. */
export function leerVuelta(parametros: URLSearchParams): VueltaDeGoogle | null {
  const guardado = sessionStorage.getItem(CLAVE)
  sessionStorage.removeItem(CLAVE)
  if (!guardado) return null

  const viaje = JSON.parse(guardado) as ViajeAGoogle
  // Un `state` distinto es una vuelta que esta pestaña no pidió (CSRF).
  if (parametros.get('state') !== viaje.state) return null

  const modo = viaje.modo ?? 'entrar'
  const code = parametros.get('code')
  if (!code) return { estado: 'cancelado', modo }

  return {
    estado: 'codigo',
    code,
    verifier: viaje.verifier,
    modo,
    invitacion: viaje.invitacion,
    desde: viaje.desde,
  }
}
