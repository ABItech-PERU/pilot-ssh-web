import { useEffect, useState } from 'react'

/** Lleva a Google y marca el botón como ocupado mientras sale. */
export function useSalidaAGoogle() {
  const [saliendo, setSaliendo] = useState(false)

  // Al volver con «atrás», el navegador restaura la página desde la memoria
  // (bfcache) con el botón aún ocupado. `pageshow` lo libera.
  useEffect(() => {
    const alVolver = (evento: PageTransitionEvent) => {
      if (evento.persisted) setSaliendo(false)
    }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  const salir = async (viaje: Promise<string>) => {
    setSaliendo(true)
    window.location.assign(await viaje)
  }

  return { saliendo, salir }
}
