import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import SceneTicker, { tickerDuration, SEC_PER_ITEM } from './SceneTicker.jsx'

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')
const items = [
  { sym: '^GSPC', name: 'S&P 500', value: '6.893', pct: '−1,30 %', dir: 'down', spark: null },
  { sym: '^DJI', name: 'Dow 30', value: '47.714', pct: '+0,20 %', dir: 'up', spark: null },
  { sym: '^IXIC', name: 'Nasdaq', value: '19.480', pct: '+0,58 %', dir: 'up', spark: null },
  { sym: 'GC=F', name: 'Oro', value: 'US$4.052', pct: '+0,54 %', dir: 'up', spark: null },
]
const props = { items, label: 'Mercado', aria: 'Mercado, con retraso: S&P 500 6.893 −1,30 %; Dow 30 47.714 +0,20 %. Abrir Mercado', onOpen: () => {}, pauseLabel: 'Pausar' }

describe('SceneTicker (cinta horizontal)', () => {
  it('la velocidad no depende de cuántos índices haya', () => {
    expect(tickerDuration(10)).toBe(10 * SEC_PER_ITEM)
    expect(tickerDuration(0)).toBe(SEC_PER_ITEM)
    expect(SEC_PER_ITEM).toBeGreaterThanOrEqual(2.5) // legible, no urgente
  })
  it('el lector de pantalla oye todo de una vez; lo que se mueve va oculto', () => {
    const out = renderToStaticMarkup(h(SceneTicker, props))
    expect(out).toContain('aria-label="Mercado, con retraso: S&amp;P 500')
    // dos copias seguidas para que el giro no muestre el corte
    expect(out.match(/>S&amp;P 500</g).length).toBe(2)
    expect(out).toMatch(/class="[^"]*tickWindow[^"]*" aria-hidden="true"/)
  })
  it('tiene su propio botón de pausa, fuera del que abre Mercado (WCAG 2.2.2)', () => {
    const out = renderToStaticMarkup(h(SceneTicker, props))
    expect(out.match(/<button/g).length).toBe(2)
    expect(out).toContain('aria-label="Pausar"')
    expect(out).toContain('aria-pressed="false"')
    expect(out).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*<button/s) // no anidados
  })
  it('con pocos índices no corre ni muestra pausa (no deja hueco)', () => {
    const out = renderToStaticMarkup(h(SceneTicker, { ...props, items: items.slice(0, 3) }))
    expect(out.match(/<button/g).length).toBe(1)
    expect(out).not.toContain('data-run')
  })
  it('sin índices no ocupa lugar; cargando deja el alto reservado', () => {
    expect(renderToStaticMarkup(h(SceneTicker, { ...props, items: [] }))).toBe('')
    expect(renderToStaticMarkup(h(SceneTicker, { ...props, items: [], loading: true }))).toContain('aria-hidden="true"')
  })
  it('va dentro de la escena, abre Mercado y respeta reducir movimiento', () => {
    const hoy = read('./Hoy.jsx')
    expect(hoy).toContain('ticker={tickerNode}')
    expect(hoy).toContain("onOpen={() => onTab('mercado')}")
    expect(read('./SceneHero.jsx')).toContain('{ticker}')
    const css = read('./hoy.module.css')
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.tickTrack\[data-run\] \{ animation: none/)
    // Reanudar tiene que reanudar: nada de :focus-within ni :hover táctil.
    expect(css).not.toMatch(/\.tick:focus-within/)
    expect(css).toMatch(/@media \(hover: hover\) \{ \.tickOpen:hover \.tickTrack/)
  })
})
