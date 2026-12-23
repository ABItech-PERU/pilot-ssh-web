import { AlertCircleIcon, Loader2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { leerVuelta, type VueltaDeGoogle } from '@/features/auth/google'
import { TwoFactorStep } from '@/features/auth/TwoFactorStep'
import { type LoginResult, useSession } from '@/features/auth/session'
import { TERMS_VERSION } from '@/features/legal/vigencia'
import type { VueltaALaInvitacion } from '@/features/members/use-invitacion'
import { toApiError } from '@/lib/api-error'
import type { CurrentUser } from '@/types/api'

const SIN_VIAJE = 'No pudimos completar el acceso con Google. Vuelva a intentarlo.'

type Pendiente = Omit<Extract<LoginResult, { estado: 'dos_pasos' }>, 'estado'>

/** Adonde vuelve Google con el código. Lo canjea y abre la sesión. */
export function GoogleCallbackPage() {
  const [parametros] = useSearchParams()
  const { signInWithProvider } = useSession()
  const navegar = useNavigate()
  const [fallo, setFallo] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const vuelta = useRef<VueltaDeGoogle | null>(null)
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

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true

    vuelta.current = leerVuelta(parametros)
    const datos = vuelta.current
    if (!datos) {
      setFallo(SIN_VIAJE)
      return
    }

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
    // Corre una sola vez al llegar, porque la vuelta no cambia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
      <p className="text-muted-foreground text-sm">Entrando con Google…</p>
    </div>
  )
}
