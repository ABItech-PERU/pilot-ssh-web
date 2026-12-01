import { describirGratuito } from '@/features/credits/tarifas'
import { usePrecios } from '@/features/sitio/use-sitio'

/** Lo que se gana al confirmar, con cifras: «lo gratuito de cada día» no
 *  dice nada a quien acaba de llegar. Tarifas en camino: barra en línea,
 *  el texto se parte igual al llegar. Las públicas, porque sin el correo
 *  confirmado la API no abre las demás. */
export function RegaloAlConfirmar() {
  const precios = usePrecios()

  if (precios.isPending) {
    return (
      <>
        500 créditos de regalo, más{' '}
        <span className="bg-accent inline-block h-3.5 w-40 animate-pulse rounded-md align-middle" />{' '}
        gratis cada día
      </>
    )
  }

  const gratis = precios.data && describirGratuito(precios.data.rules)
  return gratis ? (
    <>500 créditos de regalo, más {gratis} gratis cada día</>
  ) : (
    <>500 créditos de regalo</>
  )
}
