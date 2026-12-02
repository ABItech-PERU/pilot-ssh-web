import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'

import { cn } from 'cn'

import { Skeleton } from '@/components/ui/skeleton'

export interface Pestana {
  to: string
  etiqueta: string
  /** Lo que hay dentro, cuando ahorra entrar a mirarlo. */
  cuenta?: number | null
  /** Cuenta en camino: hueco reservado, sin salto. */
  cuentaPendiente?: boolean
  /** La pestaña índice necesita `end`, o queda activa en todas las hijas. */
  end?: boolean
}

/** Pestañas de una pantalla. Son rutas: se enlazan, se guardan y el
 *  «atrás» del navegador vuelve a la anterior. */
export function TabNav({
  etiqueta,
  pestanas,
}: {
  etiqueta: string
  pestanas: Pestana[]
}) {
  const lista = useRef<HTMLUListElement>(null)
  const { pathname } = useLocation()

  // En el celular la barra se desplaza y la pestaña activa puede quedar fuera.
  useEffect(() => {
    const barra = lista.current
    const activa = barra?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!barra || !activa) return

    const inicio = activa.offsetLeft
    const fin = inicio + activa.offsetWidth
    if (inicio >= barra.scrollLeft && fin <= barra.scrollLeft + barra.clientWidth) return
    barra.scrollTo({ left: inicio - (barra.clientWidth - activa.offsetWidth) / 2 })
  }, [pathname])

  return (
    <nav aria-label={etiqueta} className="border-b">
      <ul ref={lista} className="relative -mb-px flex gap-1 overflow-x-auto">
        {pestanas.map((pestana) => (
          <li key={pestana.to}>
            <NavLink
              to={pestana.to}
              end={pestana.end}
              className={({ isActive }) =>
                cn(
                  'inline-flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors',
                  isActive
                    ? 'border-primary text-foreground'
                    : 'text-muted-foreground hover:text-foreground border-transparent',
                )
              }
            >
              {pestana.etiqueta}
              {pestana.cuentaPendiente ? (
                <Skeleton className="h-5 w-5 rounded-full" />
              ) : (
                pestana.cuenta != null && (
                  <span className="bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 text-xs tabular-nums">
                    {pestana.cuenta}
                  </span>
                )
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
