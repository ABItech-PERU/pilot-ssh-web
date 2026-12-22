import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, CopyIcon, Loader2Icon, RotateCwIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import {
  SidePanelBody,
  SidePanelContent,
  SidePanelFooter,
  SidePanelHeader,
} from '@/components/side-panel'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { puedeGestionar } from '@/features/access/levels'
import * as serversApi from '@/features/servers/api'
import { FORMAS_DE_ENTRAR } from '@/features/servers/auth-type'
import {
  accionDeLlave,
  DIAS_DE_ROTACION,
  ESTADOS_DE_LLAVE,
  estadoDeLlave,
  tipoDeLlave,
} from '@/features/servers/key-security'
import { KeyRotationDialog } from '@/features/servers/KeyRotationDialog'
import { SecurityStatus } from '@/features/servers/SecurityStatus'
import { toApiError } from '@/lib/api-error'
import { formatDate, formatRelative } from '@/lib/format'
import type { KeyRotationDays, ServerUser } from '@/types/api'

interface Props {
  credenciales: ServerUser[]
  servidor: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Las llaves con que Pilot entra al servidor, una por credencial. */
export function KeysSheet({ credenciales, servidor, open, onOpenChange }: Props) {
  const [rotando, setRotando] = useState<ServerUser | null>(null)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SidePanelContent>
        <SidePanelHeader>
          <SheetTitle className="text-lg">Llaves SSH</SheetTitle>
          <SheetDescription className="[overflow-wrap:anywhere]">
            Pilot entra a {servidor} con estas credenciales.
          </SheetDescription>
        </SidePanelHeader>

        <SidePanelBody className="flex flex-col">
          {credenciales.length === 0 ? (
            <p className="text-muted-foreground p-5 text-sm">
              Este servidor aún no tiene credenciales.
            </p>
          ) : (
            <ul className="divide-y">
              {credenciales.map((credencial) => (
                <KeyRow
                  key={credencial.id}
                  credencial={credencial}
                  onRotar={() => setRotando(credencial)}
                />
              ))}
            </ul>
          )}
          <SobreLaRotacion />
        </SidePanelBody>

        <SidePanelFooter />
      </SidePanelContent>

      {rotando && (
        <KeyRotationDialog
          credencial={rotando}
          open={Boolean(rotando)}
          onOpenChange={(abierto) => !abierto && setRotando(null)}
        />
      )}
    </Sheet>
  )
}

function KeyRow({
  credencial,
  onRotar,
}: {
  credencial: ServerUser
  onRotar: () => void
}) {
  const estado = estadoDeLlave(credencial)
  const { texto, tono } = ESTADOS_DE_LLAVE[estado]
  const { icono: Icono, nombre } = FORMAS_DE_ENTRAR[credencial.auth_type]
  const conLlave = credencial.auth_type === 'key'
  const gestiona = puedeGestionar(credencial)
  const razon = !gestiona
    ? 'Solo quien gestiona el servidor puede rotar la llave.'
    : !credencial.server_has_host_key
      ? 'Abra una terminal una vez para fijar la llave de host.'
      : null
  const fallo = credencial.last_key_rotation?.error

  return (
    <li className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <Icono className="text-muted-foreground size-4 shrink-0" aria-label={nombre} />
          <span className="font-machine truncate text-sm font-medium">
            {credencial.username}
          </span>
        </span>
        <SecurityStatus tono={tono} texto={texto} enCurso={estado === 'rotando'} />
      </div>

      {conLlave ? (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <Fila etiqueta="Tipo">{tipoDeLlave(credencial.public_key) ?? 'Importada'}</Fila>
          <Fila etiqueta="Rotada">
            {credencial.key_rotated_at ? (
              <span title={formatDate(credencial.key_rotated_at)}>
                {formatRelative(credencial.key_rotated_at)}
              </span>
            ) : (
              <span className="text-muted-foreground">Nunca desde Pilot</span>
            )}
          </Fila>
          <Fila etiqueta="Próxima rotación">
            {credencial.key_rotation_due_at ? (
              <span title={formatDate(credencial.key_rotation_due_at)}>
                {formatRelative(credencial.key_rotation_due_at)}
              </span>
            ) : (
              <span className="text-muted-foreground">Sin rotación automática</span>
            )}
          </Fila>
        </dl>
      ) : null}

      {conLlave && credencial.key_fingerprint && (
        <Huella huella={credencial.key_fingerprint} />
      )}

      {!conLlave && (
        <p className="text-muted-foreground text-sm">
          Con llave SSH, Pilot puede rotarla sola.
        </p>
      )}

      {estado === 'fallida' && fallo && (
        <p className="border-destructive/40 bg-destructive/5 rounded-md border px-3 py-2 text-sm">
          {fallo} La llave anterior sigue funcionando.
        </p>
      )}

      {conLlave && gestiona && <RotacionAutomatica credencial={credencial} />}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="max-sm:h-11 max-sm:w-full"
          disabled={Boolean(razon) || estado === 'rotando'}
          onClick={onRotar}
        >
          {estado === 'rotando' ? (
            <Loader2Icon className="animate-spin" />
          ) : (
            <RotateCwIcon />
          )}
          {accionDeLlave(credencial)}
        </Button>
        {credencial.public_key && <CopiarPublica publica={credencial.public_key} />}
      </div>
      {razon && <p className="text-muted-foreground text-xs">{razon}</p>}
    </li>
  )
}

function Fila({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

function RotacionAutomatica({ credencial }: { credencial: ServerUser }) {
  const cliente = useQueryClient()
  const id = useId()
  const guardar = useMutation({
    mutationFn: (dias: KeyRotationDays | null) =>
      serversApi.updateCredential(credencial.id, { key_rotation_days: dias }),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ['credentials'] })
      await cliente.invalidateQueries({ queryKey: ['servers'] })
      toast.success('Rotación automática guardada.')
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor={id} className="text-muted-foreground text-sm">
        Rotación automática
      </label>
      <Select
        value={String(credencial.key_rotation_days ?? 'nunca')}
        onValueChange={(valor) =>
          guardar.mutate(valor === 'nunca' ? null : (Number(valor) as KeyRotationDays))
        }
        disabled={guardar.isPending}
      >
        <SelectTrigger id={id} size="sm" className="max-sm:h-11 max-sm:w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DIAS_DE_ROTACION.map(({ valor, texto }) => (
            <SelectItem key={texto} value={String(valor ?? 'nunca')}>
              {texto}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Copia al portapapeles y marca «copiado» un momento. */
function useCopiar(): [boolean, (valor: string) => Promise<void>] {
  const [copiado, setCopiado] = useState(false)

  const copiar = async (valor: string) => {
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 1600)
    } catch {
      toast.error('No se pudo copiar. Selecciónelo a mano.')
    }
  }

  return [copiado, copiar]
}

/** La huella entera, partida en líneas, para cotejarla con el servidor. */
function Huella({ huella }: { huella: string }) {
  const [copiada, copiar] = useCopiar()
  const etiqueta = copiada ? 'Copiada' : 'Copiar huella'

  return (
    <div className="space-y-1.5 text-sm">
      <p className="text-muted-foreground">Huella</p>
      <div className="bg-muted/40 flex items-start gap-2 rounded-md border py-2 pr-1.5 pl-3">
        <span className="font-machine min-w-0 flex-1 py-0.5 text-xs leading-5 break-all">
          {huella}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 max-sm:size-9"
              aria-label={etiqueta}
              onClick={() => copiar(huella)}
            >
              {copiada ? <CheckIcon className="text-success" /> : <CopyIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{etiqueta}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

function CopiarPublica({ publica }: { publica: string }) {
  const [copiada, copiar] = useCopiar()

  return (
    <Button
      variant="ghost"
      size="sm"
      className="max-sm:h-11 max-sm:w-full"
      onClick={() => copiar(publica)}
    >
      {copiada ? <CheckIcon className="text-success" /> : <CopyIcon />}
      {copiada ? 'Copiada' : 'Copiar llave pública'}
    </Button>
  )
}

/** Lo que conviene saber antes de rotar. Queda al pie si sobra espacio. */
function SobreLaRotacion() {
  return (
    <section className="bg-muted/30 mt-auto space-y-2 border-t p-5 text-sm">
      <h3 className="font-medium">Sobre la rotación</h3>
      <ul className="text-muted-foreground list-disc space-y-1.5 pl-4">
        <li>Al vencer el plazo, Pilot rota la llave de madrugada, hora de Lima.</li>
        <li>
          Si una rotación falla, la llave anterior sigue funcionando y se avisa a los
          administradores.
        </li>
        <li>La llave privada nunca sale de Pilot.</li>
      </ul>
    </section>
  )
}
