import { TriangleAlertIcon } from 'lucide-react'

/** Aviso ámbar de lo que pide atención en un servidor. El texto parte
 *  palabras largas, y el botón baja a lo ancho en el celular. */
export function SecurityNotice({
  mensaje,
  children,
}: {
  mensaje: string
  /** La acción que lo resuelve. */
  children?: React.ReactNode
}) {
  return (
    <div className="border-warning/40 bg-warning/10 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
      <p className="flex min-w-0 flex-1 basis-60 items-start gap-2 text-sm [overflow-wrap:anywhere]">
        <TriangleAlertIcon className="text-warning mt-0.5 size-4 shrink-0" aria-hidden />
        {mensaje}
      </p>
      {children}
    </div>
  )
}
