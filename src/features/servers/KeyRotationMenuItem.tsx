import { RotateCwIcon } from 'lucide-react'

import { cn } from 'cn'

import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { puedeGestionar } from '@/features/access/levels'
import { accionDeLlave, isLlaveConAtencion } from '@/features/servers/key-security'
import type { ServerUser } from '@/types/api'

/** «Pasar a llave SSH» o «Rotar llave» en el menú de una credencial. Sin la
 *  llave de host fijada sale desactivada y dice por qué. */
export function KeyRotationMenuItem({
  credencial,
  onSelect,
}: {
  credencial: ServerUser
  onSelect: () => void
}) {
  if (!puedeGestionar(credencial)) return null
  const atencion = isLlaveConAtencion(credencial)

  return (
    <DropdownMenuItem
      disabled={!credencial.server_has_host_key}
      onSelect={onSelect}
      className="items-start"
    >
      <RotateCwIcon
        className={cn('mt-0.5 size-4', atencion && 'text-warning')}
        aria-hidden
      />
      <span className="min-w-0">
        <span className="block">{accionDeLlave(credencial)}</span>
        {!credencial.server_has_host_key && (
          <span className="text-muted-foreground block text-xs">
            Abra una terminal una vez para fijar la llave de host.
          </span>
        )}
      </span>
    </DropdownMenuItem>
  )
}
