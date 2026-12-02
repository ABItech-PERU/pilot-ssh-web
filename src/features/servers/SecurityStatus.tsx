import { CircleCheckIcon, CircleIcon, Loader2Icon, TriangleAlertIcon } from 'lucide-react'

import { cn } from 'cn'

import type { Tono } from '@/features/servers/key-security'

const ICONOS: Record<Tono, { icono: React.ElementType; color: string }> = {
  ok: { icono: CircleCheckIcon, color: 'text-success' },
  atencion: { icono: TriangleAlertIcon, color: 'text-warning' },
  neutro: { icono: CircleIcon, color: 'text-muted-foreground' },
}

/** Estado con ícono y palabra, porque el color nunca va solo. El texto va en
 *  el color de primer plano, ya que el ámbar no llega al contraste mínimo. */
export function SecurityStatus({
  tono,
  texto,
  enCurso = false,
  className,
}: {
  tono: Tono
  texto: string
  enCurso?: boolean
  className?: string
}) {
  const { icono: Icono, color } = enCurso
    ? { icono: Loader2Icon, color: 'text-muted-foreground animate-spin' }
    : ICONOS[tono]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-sm whitespace-nowrap',
        className,
      )}
    >
      <Icono className={cn('size-4 shrink-0', color)} aria-hidden />
      {texto}
    </span>
  )
}
