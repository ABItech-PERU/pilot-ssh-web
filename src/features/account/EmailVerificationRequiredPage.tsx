import { AlertCircleIcon, Loader2Icon, MailIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { BrandLockup } from '@/components/brand'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { EmailCodeField, WrongEmailLink } from '@/features/account/EmailCodeField'
import { RegaloAlConfirmar } from '@/features/account/RegaloAlConfirmar'
import {
  codigoVigente,
  useConfirmarCorreo,
} from '@/features/account/use-confirmar-correo'
import { useSession } from '@/features/auth/session'

/** Sin el correo confirmado la API no abre nada más. Al confirmarlo, /me
 *  cambia y la ruta pedida aparece sola. */
export function EmailVerificationRequiredPage() {
  const { user, signOut } = useSession()
  const navegar = useNavigate()
  const [codigo, setCodigo] = useState('')
  // Con el código del alta aún vigente se escribe directo.
  const [enviado, setEnviado] = useState(() =>
    codigoVigente(user?.email_code_expires_at ?? null),
  )
  const { pedir, confirmar, aviso, limpiarAviso } = useConfirmarCorreo()

  const salir = async () => {
    await signOut()
    navegar('/login', { replace: true })
  }

  return (
    <div className="grid min-h-pantalla place-items-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-8">
        <BrandLockup />

        <div className="bg-card w-full space-y-6 rounded-lg border p-6 sm:p-8">
          <div className="space-y-2 text-center">
            <span className="bg-primary/10 text-primary mx-auto grid size-12 place-items-center rounded-full">
              <MailIcon className="size-6" />
            </span>
            <h1 className="text-xl font-semibold tracking-tight">Confirme su correo</h1>
            <p className="text-muted-foreground text-sm text-pretty">
              {enviado ? 'Le enviamos un código a ' : 'Le enviaremos un código a '}
              <span className="text-foreground font-medium">{user?.email}</span>. Al
              confirmarlo entra a su cuenta y recibe <RegaloAlConfirmar />.
            </p>
          </div>

          {aviso && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{aviso}</AlertDescription>
            </Alert>
          )}

          {enviado ? (
            <>
              <EmailCodeField
                id="codigo-del-correo"
                autoFocus
                codigo={codigo}
                onCodigo={(valor) => {
                  setCodigo(valor)
                  limpiarAviso()
                }}
                pedir={pedir}
              />
              <Button
                key="confirmar"
                type="button"
                size="lg"
                className="w-full"
                disabled={codigo.length < 6 || confirmar.isPending}
                onClick={() => confirmar.mutate(codigo)}
              >
                {confirmar.isPending && <Loader2Icon className="animate-spin" />}
                Confirmar
              </Button>
            </>
          ) : (
            <>
              <WrongEmailLink />
              <Button
                key="enviar"
                type="button"
                size="lg"
                className="w-full"
                disabled={pedir.isPending}
                onClick={() => pedir.mutate(undefined, { onSuccess: () => setEnviado(true) })}
              >
                {pedir.isPending && <Loader2Icon className="animate-spin" />}
                Enviar código
              </Button>
            </>
          )}
        </div>

        <Button variant="ghost" size="sm" onClick={salir}>
          Cerrar sesión
        </Button>
      </div>
    </div>
  )
}
