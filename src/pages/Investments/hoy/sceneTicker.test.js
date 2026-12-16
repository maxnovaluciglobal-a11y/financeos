import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import SceneTicker, { nextTick, ROTATE_MS } from './SceneTicker.jsx'

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')
const items = [
  { sym: '^GSPC', name: 'S&P 500', value: '6.893', pct: '−1,30 %', dir: 'down', spark: null },
  { sym: '^DJI', name: 'Dow 30', value: '47.714', pct: '+0,20 %', dir: 'up', spark: null },
]

describe('SceneTicker', () => {
  it('rota de a uno y vuelve al primero pasando por su copia', () => {
    expect(nextTick(0, 3)).toBe(1)
    expect(nextTick(2, 3)).toBe(3) // la copia del primero
    expect(nextTick(3, 3)).toBe(1) // ya saltó al 0 sin animación
    expect(nextTick(0, 1)).toBe(0)
    expect(ROTATE_MS).toBeGreaterThanOrEqual(3000) // pausado, no urgente
  })
  it('el lector de pantalla oye todo de una vez; lo que se mueve va oculto', () => {
    const out = renderToStaticMarkup(h(SceneTicker, { items, label: 'Mercado', aria: 'Mercado, con retraso: S&P 500 6.893 −1,30 %; Dow 30 47.714 +0,20 %. Abrir Mercado', onOpen: () => {} }))
    expect(out).toContain('aria-label="Mercado, con retraso: S&amp;P 500')
    expect(out.match(/aria-hidden="true"/g).length).toBeGreaterThanOrEqual(2)
    // copia del primero al final para el giro continuo
    expect(out.match(/S&amp;P 500/g).length).toBe(3)
  })
  it('sin índices no ocupa lugar; cargando deja el alto reservado', () => {
    expect(renderToStaticMarkup(h(SceneTicker, { items: [], label: 'Mercado', aria: '' }))).toBe('')
    expect(renderToStaticMarkup(h(SceneTicker, { items: [], loading: true, label: 'Mercado', aria: '' }))).toContain('aria-hidden="true"')
  })
  it('va dentro de la escena y abre Mercado', () => {
    const hoy = read('./Hoy.jsx')
    expect(hoy).toContain('ticker={tickerNode}')
    expect(hoy).toContain("onOpen={() => onTab('mercado')}")
    expect(read('./SceneHero.jsx')).toContain('{ticker}')
    expect(read('./SceneTicker.jsx')).toContain('setDone(true)') // una vuelta y queda fijo (WCAG 2.2.2)
    expect(read('./hoy.module.css')).toMatch(/prefers-reduced-motion: reduce\) \{ \.tickTrack/)
  })
})
