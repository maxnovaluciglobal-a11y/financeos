// Escena de Resumen (uiFlags.investScene, 14-dic-2026): reglas puras y lo
// que la revisión independiente marcó antes de publicar.
import fs from 'node:fs'
import { describe, it, expect } from 'vitest'
import { askAnswer, askKeys, mixOf, sceneVerdict } from './SceneHero.jsx'

const money = (v, signed) => `${signed && v > 0 ? '+' : ''}US$${v}`

describe('sceneVerdict', () => {
  it('compara contra lo que corresponde a la base de la cifra', () => {
    expect(sceneVerdict({ basis: 'deposits', pct: 0.13, gain: 1562 })).toMatchObject({ dir: 'up', base: 'put' })
    expect(sceneVerdict({ basis: 'purchases', pct: 0.1, gain: 100 })).toMatchObject({ base: 'paid' })
    expect(sceneVerdict({ basis: 'cost', pct: -0.05, gain: -50 })).toMatchObject({ dir: 'down', base: 'cost' })
    expect(sceneVerdict({ basis: 'deposits', pct: null, gain: 0 })).toBeNull()
  })
})

describe('mixOf', () => {
  it('las 4 más grandes, el resto en Otros y el efectivo aparte', () => {
    const rows = ['A', 'B', 'C', 'D', 'E'].map((t, i) => ({ t, valueUsd: 100 - i * 10 }))
    const m = mixOf(rows, 40)
    expect(m.map(x => x.key)).toEqual(['A', 'B', 'C', 'D', '_others', '_cash'])
    expect(m.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1)
  })
  it('con una sola pieza no hay reparto que mostrar', () => {
    expect(mixOf([{ t: 'VOO', valueUsd: 100 }], 0)).toEqual([])
  })
})

describe('askAnswer', () => {
  const rows = [{ t: 'VOO', valueUsd: 6600, dayUsd: 30 }, { t: 'AAPL', valueUsd: 2400, dayUsd: -10 }]
  it('qué pesa más, sobre el mismo total que el reparto', () => {
    const a = askAnswer('weight', { rows, total: 13200, money })
    expect(a.k).toBe('invest.scene.ask.weight.a')
    expect(a.v.t).toBe('VOO')
  })
  it('qué se movió hoy: el mayor movimiento en valor absoluto', () => {
    expect(askAnswer('today', { dep: { day: 20, dayPct: 0.002 }, rows, money }).v.t).toBe('VOO')
    expect(askAnswer('today', { dep: { day: null }, rows, money }).k).toBe('invest.scene.ask.today.none')
  })
  it('frente al dólar guardado: sí, no o igual', () => {
    expect(askAnswer('dollar', { dep: { pct: 0.1, gain: 100 }, money }).k).toBe('invest.scene.ask.dollar.yes')
    expect(askAnswer('dollar', { dep: { pct: -0.1, gain: -100 }, money }).k).toBe('invest.scene.ask.dollar.no')
  })
})

describe('cableado', () => {
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')
  it('"¿Le gané al dólar guardado?" solo con depósitos registrados', () => {
    // Solo la pregunta que no repite lo que ya está a la vista (15-dic-2026).
    expect(askKeys({ basis: 'deposits' })).toEqual(['dollar'])
    expect(askKeys({ basis: 'cost' })).toEqual([])
    expect(askKeys(null)).toEqual([])
  })
  it('Operación abre el registro de operación, no "Agregar posición"', () => {
    const src = read('./Hoy.jsx')
    expect(src).toContain("onTrade={() => intent('trade')}")
    expect(read('../portfolio/PortfolioTab.jsx')).toContain("it === 'trade') setTrade({ type: 'buy' })")
  })
  it('sin escena, Resumen pinta la cabecera completa del hub (pestañas y lupa nunca desaparecen)', () => {
    const src = read('./Hoy.jsx')
    expect(src.match(/^\s*(?:if .*return <>)?\{head\}/gm).length).toBe(4)
  })
  it('Vista completa en Ajustes solo con la escena (producción sin cambios)', () => {
    expect(read('../settings/InvestSettings.jsx')).toContain('{hasAccount && scene && <ViewBlock t={t} />}')
    expect(read('../../Settings/settingsIndex.js')).toContain("...(investSceneHere() ? [{ id: 'invView', label: 'settings.inv.view' }] : [])")
  })
})

describe('axisIndexes (fechas del eje sin pisarse)', async () => {
  const { axisIndexes } = await import('./ValueChart.jsx')
  it('4 fechas cuando hay lugar, como antes', () => {
    expect(axisIndexes(250, 560, 53)).toEqual([0, 83, 166, 249])
  })
  it('3 en un teléfono angosto (escena a 375 px) y 2 si tampoco entran', () => {
    expect(axisIndexes(250, 240, 53)).toEqual([0, 125, 249])
    expect(axisIndexes(250, 140, 53)).toEqual([0, 249])
  })
  it('series cortas', () => {
    expect(axisIndexes(2, 300, 53)).toEqual([0, 1])
    expect(axisIndexes(3, 600, 53)).toEqual([0, 1, 2])
  })
})
