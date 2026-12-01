import { GiftIcon, Loader2Icon, MailIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { CodeInput } from '@/components/code-input'
import { FieldError } from '@/components/field-error'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AccountEmailDialog } from '@/features/account/AccountEmailDialog'
import {
  codigoVigente,
  useConfirmarCorreo,
} from '@/features/account/use-confirmar-correo'
import { useSession } from '@/features/auth/session'
import { GuestLayout } from '@/layouts/GuestLayout'
import { formatCountdown, useCountdown } from '@/lib/use-countdown'

const ENLACE = 'h-auto p-0 text-sm'

const ESPERA_PARA_REENVIAR = 60

/** La API no abre nada más sin el correo confirmado. Al confirmarlo, la
 *  ruta pedida aparece sola. */
export function EmailVerificationRequiredPage() {
  const { user, signOut } = useSession()
  const navegar = useNavigate()
  const [codigo, setCodigo] = useState('')
  const [cambiando, setCambiando] = useState(false)
  const { pedir, confirmar, aviso, limpiarAviso } = useConfirmarCorreo()
  const enviado = codigoVigente(user?.email_code_expires_at ?? null)
  const espera = useCountdown()

  const salir = async () => {
    await signOut()
    navegar('/login', { replace: true })
  }

  return (
    <GuestLayout>
      <div className="space-y-8">
        <header className="space-y-2">
          <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-full">
            <MailIcon className="size-5" />
          </span>
          <h1 className="text-2xl font-bold tracking-tight">Confirme su correo</h1>
          <p className="text-muted-foreground text-sm">
            {enviado ? 'Escriba el código que enviamos a ' : 'Le enviaremos un código a '}
            <span className="font-machine text-foreground">{user?.email}</span>.
          </p>
          <p className="text-primary flex items-center gap-2 text-sm font-medium">
            <GiftIcon className="size-4 shrink-0" />
            Al confirmarlo recibe 500 créditos de regalo.
          </p>
        </header>

        {enviado ? (
          <form
            onSubmit={(evento) => {
              evento.preventDefault()
              confirmar.mutate(codigo)
            }}
            className="space-y-5"
            noValidate
          >
            <div className="space-y-2">
              <Label htmlFor="codigo">Código de verificación</Label>
              <CodeInput
                id="codigo"
                autoFocus
                autoComplete="off"
                aria-invalid={Boolean(aviso)}
                value={codigo}
                onValueChange={(valor) => {
                  setCodigo(valor)
                  limpiarAviso()
                }}
              />
              <FieldError message={aviso ?? undefined} />
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={codigo.length < 6 || confirmar.isPending}
            >
              {confirmar.isPending && <Loader2Icon className="animate-spin" />}
              Confirmar
            </Button>
          </form>
        ) : (
          <div className="space-y-2">
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={pedir.isPending}
              onClick={() => pedir.mutate()}
            >
              {pedir.isPending && <Loader2Icon className="animate-spin" />}
              Enviar código
            </Button>
            <FieldError message={aviso ?? undefined} />
          </div>
        )}

        <div className="text-muted-foreground space-y-2 text-center text-sm">
          {enviado && (
            <p>
              ¿No le llegó?{' '}
              <Button
                variant="link"
                className={ENLACE}
                disabled={pedir.isPending || espera.isRunning}
                onClick={() =>
                  pedir.mutate(undefined, {
                    onSuccess: () => {
                      espera.start(ESPERA_PARA_REENVIAR)
                      toast.success('Le enviamos otro código.')
                    },
                  })
                }
              >
                {espera.isRunning
                  ? `Puede reenviarlo en ${formatCountdown(espera.remaining)}`
                  : 'Reenviar código'}
              </Button>
            </p>
          )}
          <p>
            <Button variant="link" className={ENLACE} onClick={() => setCambiando(true)}>
              Cambiar correo
            </Button>
            {' · '}
            <Button variant="link" className={ENLACE} onClick={salir}>
              Cerrar sesión
            </Button>
          </p>
        </div>
      </div>

      <AccountEmailDialog open={cambiando} onOpenChange={setCambiando} />
    </GuestLayout>
  )
}
