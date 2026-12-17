// Torta reutilizable (17-dic-2026): arcos, resumen accesible y leyenda en texto.
import { describe, it, expect } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Donut, { donutArcs, donutSummary } from './Donut.jsx'

const pct = (f) => `${Math.round(f * 100)} %`

describe('donutArcs', () => {
  it('reparte la circunferencia según el peso y deja un hueco entre porciones', () => {
    const r = 10
    const c = 2 * Math.PI * r
    const arcs = donutArcs([3, 1], r, 2)
    expect(arcs).toHaveLength(2)
    expect(arcs[0].share).toBeCloseTo(0.75)
    expect(arcs[0].len).toBeCloseTo(c * 0.75 - 2)
    expect(Math.abs(arcs[1].offset)).toBeCloseTo(c * 0.75)
  })
  it('una sola porción ocupa el círculo entero, sin hueco', () => {
    const [a] = donutArcs([5, 0], 10, 2)
    expect(a.len).toBeCloseTo(2 * Math.PI * 10)
  })
  it('sin valores no dibuja nada', () => {
    expect(donutArcs([0, 0], 10)).toEqual([])
    expect(donutArcs([], 10)).toEqual([])
  })
})

describe('donutSummary', () => {
  it('nombre y porcentaje de cada porción, en orden', () => {
    expect(donutSummary([{ label: 'VOO', value: 49 }, { label: 'Efectivo', value: 51 }], pct)).toBe('VOO 49 %, Efectivo 51 %')
  })
})

describe('<Donut>', () => {
  const slices = [
    { key: 'VOO', label: 'VOO', value: 6600, tone: '0', amount: 'US$6.600' },
    { key: '_cash', label: 'Efectivo', value: 1062, tone: 'cash' },
  ]
  it('el SVG es una imagen con el resumen y la leyenda es texto real', () => {
    const html = renderToStaticMarkup(h(Donut, { slices, pct, label: 'Cómo se reparte' }))
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Cómo se reparte: VOO 86 %, Efectivo 14 %"/)
    expect(html).toContain('<ul')
    expect(html).toContain('>VOO<')
    expect(html).toContain('>Efectivo<')
    expect(html).toContain('US$6.600')
    expect(html.match(/data-tone="cash"/g)).toHaveLength(2)
  })
  it('variante de la tarjeta morada y sin leyenda cuando se pide', () => {
    const html = renderToStaticMarkup(h(Donut, { slices, pct, label: 'x', variant: 'hero', legend: false }))
    expect(html).toContain('data-variant="hero"')
    expect(html).not.toContain('<ul')
  })
})
