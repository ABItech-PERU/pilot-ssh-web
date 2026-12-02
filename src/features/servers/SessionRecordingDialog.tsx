import { useQuery } from '@tanstack/react-query'
import type { Player } from 'asciinema-player'
import { useEffect, useRef } from 'react'

import { FormDialogContent } from '@/components/form-dialog'
import { ErrorState } from '@/components/states'
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import * as serversApi from '@/features/servers/api'
import { FUENTE_DE_TERMINAL, TEMA_DE_TERMINAL } from '@/features/terminal/tema'
import { formatDateTime } from '@/lib/format'
import type { TerminalSession } from '@/types/api'

const ORDEN_DE_COLORES = [
  'black',
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'white',
  'brightBlack',
  'brightRed',
  'brightGreen',
  'brightYellow',
  'brightBlue',
  'brightMagenta',
  'brightCyan',
  'brightWhite',
] as const

/** Los colores de la terminal en vivo, como variables del reproductor. */
const TEMA_DEL_REPRODUCTOR = {
  '--term-color-foreground': TEMA_DE_TERMINAL.foreground,
  '--term-color-background': TEMA_DE_TERMINAL.background,
  ...Object.fromEntries(
    ORDEN_DE_COLORES.map((color, indice) => [
      `--term-color-${indice}`,
      TEMA_DE_TERMINAL[color],
    ]),
  ),
} as React.CSSProperties

interface Props {
  sesion: TerminalSession | null
  onCerrar: () => void
}

/** Lo que vio quien abrió la terminal, con los colores de la terminal en
 *  vivo. Abrirla queda en la auditoría. */
export function SessionRecordingDialog({ sesion, onCerrar }: Props) {
  return (
    <Dialog open={sesion !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <FormDialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Grabación de la terminal</DialogTitle>
          <DialogDescription>
            {sesion &&
              `${sesion.opened_by_name ?? 'Alguien'} como ${sesion.username ?? '—'} · ${formatDateTime(sesion.started_at)}`}
          </DialogDescription>
        </DialogHeader>
        {sesion && <Reproductor sesion={sesion} />}
      </FormDialogContent>
    </Dialog>
  )
}

function Reproductor({ sesion }: { sesion: TerminalSession }) {
  const contenedor = useRef<HTMLDivElement>(null)
  const grabacion = useQuery({
    queryKey: serversApi.clavesServidor.grabacion(sesion.server, sesion.id),
    queryFn: () => serversApi.fetchRecording(sesion.server, sesion.id),
    staleTime: Number.POSITIVE_INFINITY,
  })

  useEffect(() => {
    const datos = grabacion.data
    const elemento = contenedor.current
    if (datos === undefined || !elemento) return
    let reproductor: Player | null = null
    let vigente = true

    // El reproductor pesa y se carga solo al abrir una grabación.
    void Promise.all([
      import('asciinema-player'),
      import('asciinema-player/dist/bundle/asciinema-player.css'),
    ]).then(([{ create }]) => {
      if (!vigente) return
      reproductor = create({ data: datos }, elemento, {
        fit: 'width',
        theme: 'pilot',
        terminalFontFamily: FUENTE_DE_TERMINAL,
        // Las pausas largas se acortan; la línea de tiempo sigue siendo la real
        idleTimeLimit: 2,
      })
    })
    return () => {
      vigente = false
      reproductor?.dispose()
    }
  }, [grabacion.data])

  if (grabacion.error) {
    return <ErrorState error={grabacion.error} onRetry={() => grabacion.refetch()} />
  }
  return (
    <div className="relative">
      {grabacion.isPending && <Skeleton className="aspect-video w-full rounded-lg" />}
      <div
        ref={contenedor}
        style={TEMA_DEL_REPRODUCTOR}
        className="overflow-hidden rounded-lg"
        aria-label="Reproductor de la grabación"
      />
    </div>
  )
}
