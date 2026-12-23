import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LockKeyholeIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { GoogleIcon } from '@/components/iconos-de-marca'
import { SettingsRow } from '@/components/settings-section'
import { Button } from '@/components/ui/button'
import * as authApi from '@/features/auth/api'
import { prepararViaje } from '@/features/auth/google'
import { CLAVE_USUARIO } from '@/features/auth/session'
import { useSitio } from '@/features/sitio/use-sitio'
import { toApiError } from '@/lib/api-error'
import type { CurrentUser, SocialAccount } from '@/types/api'

/** La cuenta de Google con la que entra. Sin contraseña, desvincularla la
 *  dejaría fuera, así que en lugar del botón va el motivo. */
export function GoogleAccountRow({
  user,
  cuenta,
}: {
  user: CurrentUser
  cuenta: SocialAccount
}) {
  const cliente = useQueryClient()
  const [confirmando, setConfirmando] = useState(false)
  const esLaUnica = !user.has_password && user.social_accounts.length === 1

  const desvincular = useMutation({
    mutationFn: () => authApi.unlinkSocialAccount(cuenta.id),
    onSuccess: async () => {
      setConfirmando(false)
      await cliente.invalidateQueries({ queryKey: CLAVE_USUARIO })
      toast.success('Google desvinculado.')
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <>
      <SettingsRow
        icono={GoogleIcon}
        etiqueta="Google"
        pista="Entra con un clic, sin escribir la contraseña."
        razon={esLaUnica ? 'Cree una contraseña para desvincularla.' : undefined}
        acciones={
          !esLaUnica && (
            <Button variant="outline" size="sm" onClick={() => setConfirmando(true)}>
              Desvincular
            </Button>
          )
        }
      >
        <span className="font-machine">{cuenta.email}</span>
      </SettingsRow>
      <ConfirmDialog
        open={confirmando}
        onOpenChange={setConfirmando}
        titulo="¿Desvincular Google?"
        descripcion={`Para entrar usará ${user.email} y su contraseña.`}
        accion="Desvincular"
        pendiente={desvincular.isPending}
        onConfirmar={() => desvincular.mutate()}
      />
    </>
  )
}

/** Sin Google vinculado, lo vincula aunque su correo sea otro. Sin Google
 *  configurado en la API, no se muestra. */
export function LinkGoogleRow() {
  const { data: sitio } = useSitio()
  const [saliendo, setSaliendo] = useState(false)
  const clientId = sitio?.social_login?.google?.client_id
  if (!clientId) return null

  const vincular = async () => {
    setSaliendo(true)
    window.location.assign(await prepararViaje(clientId, { modo: 'vincular' }))
  }

  return (
    <SettingsRow
      icono={GoogleIcon}
      etiqueta="Google"
      pista="Vincule su cuenta de Google para entrar con un clic."
      acciones={
        <Button
          variant="outline"
          size="sm"
          disabled={saliendo}
          onClick={() => void vincular()}
        >
          Vincular
        </Button>
      }
    >
      Sin vincular
    </SettingsRow>
  )
}

/** Una cuenta creada con Google no tiene contraseña. La crea con el mismo
 *  enlace de «¿Olvidó su contraseña?», que prueba que el correo es suyo. */
export function CreatePasswordRow({ user }: { user: CurrentUser }) {
  const enviar = useMutation({
    mutationFn: () => authApi.requestPasswordReset(user.email),
    onSuccess: () => toast.success(`Le enviamos un enlace a ${user.email} para crearla.`),
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <SettingsRow
      icono={LockKeyholeIcon}
      etiqueta="Contraseña"
      pista="Con ella también puede entrar con su correo."
      acciones={
        <Button
          variant="outline"
          size="sm"
          disabled={enviar.isPending}
          onClick={() => enviar.mutate()}
        >
          Crear contraseña
        </Button>
      }
    >
      Sin contraseña
    </SettingsRow>
  )
}
