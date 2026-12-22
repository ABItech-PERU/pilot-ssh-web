import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TabNav } from '@/components/tab-nav'

const PESTANAS = [
  { to: '/s', etiqueta: 'Resumen', end: true },
  { to: '/s/stats', etiqueta: 'Estadísticas', end: true },
  { to: '/s/security', etiqueta: 'Seguridad', end: true },
]

// jsdom no maqueta, así que cada pestaña mide 100 px y la barra muestra 300.
const POSICIONES: Record<string, number> = {
  '/s': 0,
  '/s/stats': 100,
  '/s/security': 500,
}

const desplazar = vi.fn()

function medir(nombre: string, valor: (elemento: HTMLElement) => number) {
  Object.defineProperty(HTMLElement.prototype, nombre, {
    configurable: true,
    get(this: HTMLElement) {
      return valor(this)
    },
  })
}

function montar(ruta: string) {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <TabNav etiqueta="Secciones" pestanas={PESTANAS} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  medir('offsetLeft', (elemento) => POSICIONES[elemento.getAttribute('href') ?? ''] ?? 0)
  medir('offsetWidth', () => 100)
  medir('clientWidth', () => 300)
  Element.prototype.scrollTo = desplazar as unknown as Element['scrollTo']
})

afterEach(() => {
  for (const nombre of ['offsetLeft', 'offsetWidth', 'clientWidth']) {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[nombre]
  }
  desplazar.mockReset()
})

describe('TabNav', () => {
  it('centra la pestaña activa que queda fuera de la barra', () => {
    montar('/s/security')

    expect(desplazar).toHaveBeenCalledWith({ left: 400 })
  })

  it('no mueve la barra si la pestaña activa ya se ve', () => {
    montar('/s/stats')

    expect(desplazar).not.toHaveBeenCalled()
  })
})

describe('TabNav, cuenta con atención', () => {
  it('dice que lo contado está pendiente', () => {
    render(
      <MemoryRouter initialEntries={['/s']}>
        <TabNav
          etiqueta="Secciones"
          pestanas={[
            { to: '/s/security', etiqueta: 'Seguridad', cuenta: 2, isAtencion: true },
          ]}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Seguridad, 2 pendientes' })).toBeVisible()
  })
})
