import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CircleCheckIcon,
  CircleIcon,
  CircleXIcon,
  Loader2Icon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { cn } from 'cn'

import { FormDialogContent } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import * as serversApi from '@/features/servers/api'
import { FORMAS_DE_ENTRAR } from '@/features/servers/auth-type'
import {
  isRotacionTerminada,
  pasosDeRotacion,
  type EstadoDePaso,
} from '@/features/servers/key-security'
import { toApiError } from '@/lib/api-error'
import type { ServerUser } from '@/types/api'

const ICONOS_DE_PASO: Record<EstadoDePaso, { icono: React.ElementType; clase: string }> =
  {
    hecho: { icono: CircleCheckIcon, clase: 'text-success' },
    'en-curso': { icono: Loader2Icon, clase: 'text-primary animate-spin' },
    fallido: { icono: CircleXIcon, clase: 'text-destructive' },
    pendiente: { icono: CircleIcon, clase: 'text-muted-foreground/50' },
  }

interface Props {
  credencial: ServerUser
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Confirma qué va a pasar y después muestra el avance real, paso a paso. */
export function KeyRotationDialog({ credencial, open, onOpenChange }: Props) {
  const cliente = useQueryClient()
  const [rotacionId, setRotacionId] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const avisada = useRef<string | null>(null)
  const pasaALlave = credencial.auth_type === 'password'

  useEffect(() => {
    if (!open) return
    setRotacionId(null)
    setAviso(null)
  }, [open])

  const pedir = useMutation({
    mutationFn: () => serversApi.rotateKey(credencial.id),
    onSuccess: (rotacion) => setRotacionId(rotacion.id),
    onError: (error) => setAviso(toApiError(error).message),
  })

  const avance = useQuery({
    queryKey: ['key-rotations', credencial.id, rotacionId],
    queryFn: () => serversApi.fetchKeyRotation(credencial.id, rotacionId ?? ''),
    enabled: Boolean(rotacionId),
    refetchInterval: (consulta) =>
      isRotacionTerminada(consulta.state.data) ? false : 1000,
  })

  const rotacion = rotacionId ? (avance.data ?? pedir.data ?? null) : null
  const terminada = isRotacionTerminada(rotacion ?? undefined)

  useEffect(() => {
    if (!rotacion || !terminada || avisada.current === rotacion.id) return
    avisada.current = rotacion.id
    void cliente.invalidateQueries({ queryKey: ['credentials'] })
    void cliente.invalidateQueries({ queryKey: ['servers'] })
    // Con el diálogo abierto, el resultado ya se lee en él.
    if (rotacion.status === 'hecha' && !open) toast.success('Llave rotada.')
  }, [rotacion, terminada, cliente, open])

  const cambiarApertura = (abierto: boolean) => {
    // Cerrada a medias, la fila muestra «Rotando» hasta que termine.
    if (!abierto && rotacion && !terminada) {
      void cliente.invalidateQueries({ queryKey: ['credentials'] })
    }
    onOpenChange(abierto)
  }

  const reintentar = () => {
    setRotacionId(null)
    setAviso(null)
    pedir.mutate()
  }

  const IconoDeForma = FORMAS_DE_ENTRAR[credencial.auth_type].icono
  const pasos = pasosDeRotacion(rotacion)
  const enCurso = pasos.find((paso) => paso.estado === 'en-curso')
  const titulo = !rotacion
    ? pasaALlave
      ? '¿Pasar a llave SSH?'
      : '¿Rotar la llave?'
    : rotacion.status === 'hecha'
      ? 'Llave rotada'
      : rotacion.status === 'fallida'
        ? 'No se pudo rotar la llave'
        : 'Rotando la llave'

  return (
    <Dialog open={open} onOpenChange={cambiarApertura}>
      <FormDialogContent className="sm:max-w-md">
        {/* Título fijo y corto. Los nombres van aparte, en una línea cada uno */}
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2">
            {!rotacion && (
              <TriangleAlertIcon className="text-warning size-5 shrink-0" aria-hidden />
            )}
            {titulo}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {credencial.username} en {credencial.server_name}
          </DialogDescription>
        </DialogHeader>

        <div
          aria-hidden
          className="bg-muted/40 flex min-w-0 items-center gap-3 rounded-md border px-3 py-2"
        >
          <IconoDeForma className="text-muted-foreground size-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span
              className="font-machine text-foreground block truncate text-sm"
              title={credencial.username}
            >
              {credencial.username}
            </span>
            <span
              className="text-muted-foreground block truncate text-xs"
              title={credencial.server_name}
            >
              en {credencial.server_name}
            </span>
          </span>
        </div>

        {rotacion ? (
          <div className="space-y-4">
            <ol className="space-y-3">
              {pasos.map(({ paso, texto, estado }) => {
                const { icono: Icono, clase } = ICONOS_DE_PASO[estado]
                return (
                  <li
                    key={paso}
                    className={cn(
                      'flex items-center gap-3 text-sm transition-colors duration-300',
                      estado === 'pendiente' && 'text-muted-foreground',
                    )}
                  >
                    <Icono className={cn('size-5 shrink-0', clase)} aria-hidden />
                    <span>{texto}</span>
                    <span className="sr-only">
                      {estado === 'hecho' && ', hecho'}
                      {estado === 'fallido' && ', falló'}
                    </span>
                  </li>
                )
              })}
            </ol>

            <div role="status" aria-live="polite" className="text-sm">
              {rotacion.status === 'hecha' && (
                <div className="space-y-2 rounded-lg border p-4">
                  <p className="text-muted-foreground">
                    Huella nueva{' '}
                    <span className="font-machine text-foreground break-all">
                      {rotacion.new_fingerprint}
                    </span>
                  </p>
                  {rotacion.error && (
                    <p className="flex gap-2">
                      <TriangleAlertIcon className="text-warning mt-0.5 size-4 shrink-0" />
                      {rotacion.error} Pilot ya entra con la llave nueva.
                    </p>
                  )}
                </div>
              )}
              {rotacion.status === 'fallida' && (
                <div className="border-destructive/40 bg-destructive/5 space-y-1 rounded-lg border p-4">
                  <p className="font-medium">{rotacion.error}</p>
                  <p className="text-muted-foreground">Todo quedó como estaba.</p>
                </div>
              )}
              {!terminada && (
                <p className="text-muted-foreground">
                  {enCurso ? `${enCurso.texto}…` : 'En cola…'} Puede cerrar esta ventana,
                  la rotación sigue.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-muted/40 space-y-2 rounded-lg border p-4 text-sm">
            <p className="font-medium">Qué pasa</p>
            <ul className="text-muted-foreground list-disc space-y-1.5 pl-4">
              <li>
                Pilot genera una llave Ed25519, la instala en authorized_keys y verifica
                el acceso con ella.
              </li>
              {pasaALlave ? (
                <li>
                  Después borra la contraseña guardada en Pilot. En el servidor la
                  contraseña sigue funcionando.
                </li>
              ) : (
                <li>Solo entonces retira la llave anterior de Pilot.</li>
              )}
              <li>
                Las demás llaves del servidor no se tocan y las terminales abiertas
                siguen.
              </li>
            </ul>
            {aviso && (
              <p role="alert" className="text-destructive pt-1">
                {aviso}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          {!rotacion && (
            <>
              <Button onClick={() => pedir.mutate()} disabled={pedir.isPending}>
                {pedir.isPending && <Loader2Icon className="animate-spin" />}
                {pasaALlave ? 'Pasar a llave SSH' : 'Rotar llave'}
              </Button>
              <Button variant="outline" onClick={() => cambiarApertura(false)}>
                Cancelar
              </Button>
            </>
          )}
          {rotacion?.status === 'fallida' && (
            <Button onClick={reintentar} disabled={pedir.isPending}>
              Reintentar
            </Button>
          )}
          {rotacion && (
            <Button variant="outline" onClick={() => cambiarApertura(false)}>
              Cerrar
            </Button>
          )}
        </DialogFooter>
      </FormDialogContent>
    </Dialog>
  )
}
