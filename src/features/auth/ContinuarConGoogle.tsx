import { Loader2Icon } from 'lucide-react'
import { useLocation } from 'react-router'

import { GoogleIcon } from '@/components/iconos-de-marca'
import { Button } from '@/components/ui/button'
import { prepararViaje } from '@/features/auth/google'
import { useSalidaAGoogle } from '@/features/auth/use-salida-a-google'
import { useSitio } from '@/features/sitio/use-sitio'

/** Botón de Google sobre el formulario de correo. Sin Google configurado en
 *  la API, no se muestra nada. */
export function ContinuarConGoogle({ invitacion }: { invitacion?: string }) {
  const { data: sitio } = useSitio()
  const ubicacion = useLocation()
  const { saliendo, salir } = useSalidaAGoogle()
  const clientId = sitio?.social_login?.google?.client_id

  if (!clientId) return null

  const continuar = () => {
    const desde = (ubicacion.state as { from?: string } | null)?.from
    void salir(prepararViaje(clientId, { invitacion, desde }))
  }

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={saliendo}
        onClick={continuar}
      >
        {saliendo ? <Loader2Icon className="animate-spin" /> : <GoogleIcon />}
        Continuar con Google
      </Button>
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />
        o con su correo
        <span className="bg-border h-px flex-1" />
      </div>
    </div>
  )
}
