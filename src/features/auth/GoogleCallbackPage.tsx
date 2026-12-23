import { useQueryClient } from '@tanstack/react-query'
import { AlertCircleIcon, Loader2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import * as authApi from '@/features/auth/api'
import { leerVuelta, type VueltaDeGoogle } from '@/features/auth/google'
import { TwoFactorStep } from '@/features/auth/TwoFactorStep'
import { CLAVE_USUARIO, type LoginResult, useSession } from '@/features/auth/session'
import { TERMS_VERSION } from '@/features/legal/vigencia'
import type { VueltaALaInvitacion } from '@/features/members/use-invitacion'
import { toApiError } from '@/lib/api-error'
import type { CurrentUser } from '@/types/api'

const SIN_VIAJE = 'No pudimos completar el acceso con Google. Vuelva a intentarlo.'
const CANCELADO = 'No se completó el acceso con Google.'
const AJUSTES = '/app/settings'

type Pendiente = Omit<Extract<LoginResult, { estado: 'dos_pasos' }>, 'estado'>
type Codigo = Extract<VueltaDeGoogle, { estado: 'codigo' }>

/** Adonde vuelve Google. Abre la sesión, o vincula Google a la cuenta. */
export function GoogleCallbackPage() {
  const [parametros] = useSearchParams()
  const { signInWithProvider, isAuthenticated, isResolving } = useSession()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const [fallo, setFallo] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const vuelta = useRef<Codigo | null>(null)
  // El código sirve una vez y el modo estricto corre el efecto dos veces.
  const iniciado = useRef(false)

  const continuar = (usuario: CurrentUser, creada: boolean) => {
    const { invitacion, desde } = vuelta.current ?? {}
    if (invitacion && creada) toast.success('Ya está en el equipo que le invitó.')
    if (invitacion && !creada) {
      const unirse: VueltaALaInvitacion = { unirse: true }
      navegar(`/invitations/${invitacion}`, { replace: true, state: unirse })
      return
    }
    navegar(usuario.onboarding.completed ? (desde ?? '/app/servers') : '/onboarding', {
      replace: true,
    })
  }

  const entrar = (datos: Codigo) =>
    signInWithProvider('google', {
      code: datos.code,
      code_verifier: datos.verifier,
      terms_version: TERMS_VERSION,
      invitation: datos.invitacion,
    })
      .then((resultado) => {
        if (resultado.estado === 'dos_pasos') {
          setPendiente({
            challenge: resultado.challenge,
            email: resultado.email,
            metodo: resultado.metodo,
          })
          return
        }
        continuar(resultado.user, resultado.creada)
      })
      .catch((error: unknown) => setFallo(toApiError(error).message))

  const vincular = (datos: Codigo) =>
    authApi
      .linkSocialAccount('google', { code: datos.code, code_verifier: datos.verifier })
      .then(async () => {
        await cliente.invalidateQueries({ queryKey: CLAVE_USUARIO })
        toast.success('Google vinculado. Ya puede entrar con él.')
      })
      .catch((error: unknown) => toast.error(toApiError(error).message))
      .finally(() => navegar(AJUSTES, { replace: true }))

  useEffect(() => {
    // Al volver de Google la página se recarga y la sesión tarda en recuperarse
    if (isResolving || iniciado.current) return
    iniciado.current = true

    const datos = leerVuelta(parametros)
    if (!datos) {
      // Volver atrás a una vuelta ya usada, con la sesión abierta
      if (isAuthenticated) navegar('/app/servers', { replace: true })
      else setFallo(SIN_VIAJE)
      return
    }

    if (datos.estado === 'cancelado') {
      if (datos.modo === 'vincular') navegar(AJUSTES, { replace: true })
      else setFallo(CANCELADO)
      return
    }

    vuelta.current = datos
    if (datos.modo === 'entrar') {
      void entrar(datos)
      return
    }
    if (!isAuthenticated) {
      setFallo('La sesión se cerró. Inicie sesión y vuelva a vincular Google.')
      return
    }
    void vincular(datos)
    // Corre una sola vez, cuando la sesión ya se resolvió.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isResolving])

  if (pendiente) {
    return (
      <TwoFactorStep
        challenge={pendiente.challenge}
        email={pendiente.email}
        metodo={pendiente.metodo}
        onVerificado={(usuario) => continuar(usuario, false)}
        onCancelar={() => navegar('/login', { replace: true })}
      />
    )
  }

  if (fallo) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Entrar con Google</h1>
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{fallo}</AlertDescription>
        </Alert>
        <Button asChild className="w-full">
          <Link to="/login" replace>
            Volver a iniciar sesión
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="grid place-items-center gap-3 py-10" role="status" aria-live="polite">
      <Loader2Icon className="text-muted-foreground size-6 animate-spin" />
      <p className="text-muted-foreground text-sm">Conectando con Google…</p>
    </div>
  )
}
