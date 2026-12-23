import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react'

import * as authApi from '@/features/auth/api'
import {
  clearSession,
  getSession,
  mayHaveSession,
  onSignedInElsewhere,
  saveSession,
  subscribe,
} from '@/features/auth/token-store'
import { restoreSession, SESION_CADUCADA } from '@/lib/http'
import type {
  CurrentUser,
  LoginResponse,
  SessionTokens,
  SocialProvider,
  TwoFactorMethod,
} from '@/types/api'
import { fijarZona } from '@/lib/zona-horaria'

export const CLAVE_USUARIO = ['current-user'] as const

/** Contraseña correcta: abre la sesión o deja pendiente el segundo código,
 *  nunca ambas. */
export type LoginResult =
  | { estado: 'listo'; user: CurrentUser }
  | { estado: 'dos_pasos'; challenge: string; email: string; metodo: TwoFactorMethod }

interface SessionContextValue {
  user: CurrentUser | null
  isAuthenticated: boolean
  /** Recuperando la sesión con la cookie, o con token y aún sin identidad. */
  isResolving: boolean
  signIn: (credentials: authApi.Credentials) => Promise<LoginResult>
  /** Como `signIn`, y además dice si la cuenta se acaba de crear. */
  signInWithProvider: (
    provider: SocialProvider,
    input: authApi.SocialLoginInput,
  ) => Promise<LoginResult & { creada: boolean }>
  completeTwoFactor: (input: { challenge: string; code: string }) => Promise<CurrentUser>
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const cliente = useQueryClient()

  // Token fuera de React (lo usa el cliente HTTP); cambia desde otras
  // pestañas. En el prerenderizado no hay sesión: tercer argumento
  const sesion = useSyncExternalStore(subscribe, getSession, () => null)
  const hasToken = Boolean(sesion)

  // Al recargar, el access no está en memoria y se pide con la cookie
  const [isRestoring, setRestoring] = useState(() => !getSession() && mayHaveSession())
  useEffect(() => {
    void restoreSession().finally(() => setRestoring(false))
    return onSignedInElsewhere(() => void restoreSession())
  }, [])

  const { data: user, isLoading } = useQuery({
    queryKey: CLAVE_USUARIO,
    queryFn: authApi.fetchCurrentUser,
    enabled: hasToken,
    staleTime: 5 * 60_000,
  })

  // En el render, no en un efecto: las fechas de los hijos se formatean al
  // pintarse y saldrían un instante en la zona del equipo
  fijarZona(user?.time_zone ?? '')

  const abrir = useCallback(
    (respuesta: SessionTokens) => {
      saveSession({
        access: respuesta.access,
        expiresAt: respuesta.expires_at,
        sessionId: respuesta.session_id,
      })
      // El login trae la identidad completa: sin vuelta extra a /me
      cliente.setQueryData(CLAVE_USUARIO, respuesta.user)
      return respuesta.user
    },
    [cliente],
  )

  const resolver = useCallback(
    (respuesta: LoginResponse): LoginResult => {
      if ('two_factor_required' in respuesta) {
        return {
          estado: 'dos_pasos',
          challenge: respuesta.challenge,
          email: respuesta.email,
          metodo: respuesta.method,
        }
      }
      return { estado: 'listo', user: abrir(respuesta) }
    },
    [abrir],
  )

  const signIn = useCallback(
    async (credentials: authApi.Credentials) =>
      resolver(await authApi.login(credentials)),
    [resolver],
  )

  const signInWithProvider = useCallback(
    async (provider: SocialProvider, input: authApi.SocialLoginInput) => {
      const respuesta = await authApi.loginWithProvider(provider, input)
      return { ...resolver(respuesta), creada: respuesta.created }
    },
    [resolver],
  )

  const completeTwoFactor = useCallback(
    async (input: { challenge: string; code: string }) =>
      abrir(await authApi.verifyTwoFactor(input)),
    [abrir],
  )

  const signOut = useCallback(async () => {
    clearSession()
    cliente.clear()

    try {
      await authApi.logout()
    } catch {
      // Sesión local ya cerrada; el refresh caduca solo en 7 días
    }
  }, [cliente])

  // Refresco fallido en cualquier petición: la interfaz se entera aquí
  useEffect(() => {
    const alCaducar = () => cliente.clear()
    window.addEventListener(SESION_CADUCADA, alCaducar)
    return () => window.removeEventListener(SESION_CADUCADA, alCaducar)
  }, [cliente])

  const valor: SessionContextValue = {
    user: user ?? null,
    isAuthenticated: hasToken && Boolean(user),
    isResolving: isRestoring || (hasToken && isLoading),
    signIn,
    signInWithProvider,
    completeTwoFactor,
    signOut,
  }

  return <SessionContext value={valor}>{children}</SessionContext>
}

export function useSession() {
  const contexto = use(SessionContext)
  if (!contexto) throw new Error('useSession necesita estar dentro de SessionProvider')
  return contexto
}
