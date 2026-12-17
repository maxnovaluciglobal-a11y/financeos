// Escena de Resumen (uiFlags.investScene, 14-dic-2026): reglas puras y lo
// que la revisión independiente marcó antes de publicar.
import fs from 'node:fs'
import { describe, it, expect } from 'vitest'
import { askAnswer, askKeys, heroLines, heroSentence, mixOf, sourceParts } from './SceneHero.jsx'
import es from '../i18n/strings.es.js'

const money = (v, signed) => `${signed && v > 0 ? '+' : ''}US$${v}`

describe('heroSentence (la oración de la tarjeta de Resumen)', () => {
  it('vocabulario único (17-dic-2026): "Ganancia total" y "Hoy", una cifra cada una', () => {
    const fmtPctLike = /[+−-]?\d/
    const up = heroSentence({ basis: 'deposits', pct: 0.13, gain: 1562, day: 50, dayPct: 0.004 }, money)
    expect(up.map(x => x.k)).toEqual(['invest.hero.sum.gain', 'invest.hero.sum.today'])
    expect(up[0].v.v).toBe('+US$1562')
    expect(up[0].v.pct).toMatch(fmtPctLike)
    expect(up[1].v.v).toBe('+US$50')
    // La misma clave sea cual sea la base (depósitos, compras o costo) o el signo.
    for (const dep of [{ basis: 'purchases', pct: 0.1, gain: 100 }, { basis: 'cost', pct: -0.05, gain: -50 }, { basis: 'deposits', pct: 0, gain: 0 }]) {
      expect(heroSentence(dep, money)[0].k).toBe('invest.hero.sum.gain')
    }
    // Sin el cambio de hoy, solo la Ganancia total; sin nada, null.
    expect(heroSentence({ basis: 'deposits', pct: 0.1, gain: 10, day: null }, money)).toHaveLength(1)
    expect(heroSentence({ basis: 'deposits', pct: null, gain: 0 }, money)[0].v.pct).toBe('—')
    expect(heroSentence(null, money)).toBeNull()
  })
})

describe('heroLines (benchmark 18-dic-2026, decisión 1: "desde que empezaste" arriba)', () => {
  const dep = { basis: 'deposits', pct: 0.289, gain: 3473, day: 12, dayPct: 0.001 }
  it('la principal es la Ganancia total desde que empezaste; debajo, el período elegido y Hoy', () => {
    const l = heroLines(dep, money, { range: '1A', pct: -0.022 })
    expect(l.main.k).toBe('invest.hero.sinceMain')
    expect(l.main.v.v).toBe('+US$3473')
    expect(l.sub.map(x => x.k)).toEqual(['invest.hero.period.1A', 'invest.hero.sum.today'])
    expect(l.sub[0].v.pct).toMatch(/^−2,2/)
    // El selector cambia solo la línea de abajo, con "Este año" incluido.
    for (const r of ['1M', 'YTD', 'MAX']) {
      const x = heroLines(dep, money, { range: r, pct: 0.01 })
      expect(x.main.k).toBe('invest.hero.sinceMain')
      expect(x.sub[0].k).toBe(`invest.hero.period.${r}`)
    }
  })
  it('sin el cambio del período (cargando o sin historial): la ganancia total arriba y Hoy debajo', () => {
    const l = heroLines(dep, money, null)
    expect(l.main.k).toBe('invest.hero.sinceMain')
    expect(l.sub.map(x => x.k)).toEqual(['invest.hero.sum.today'])
    expect(heroLines(null, money, { range: '1A', pct: 0 })).toBeNull()
  })
  it('textos: "Desde que empezaste: …" arriba, "En el último año: …" y "Este año: …" debajo', () => {
    expect(es['invest.hero.sinceMain']).toBe('Desde que empezaste: {pct} ({v})')
    expect(es['invest.hero.period.1A']).toBe('En el último año: {pct}')
    expect(es['invest.hero.period.YTD']).toBe('Este año: {pct}')
    expect(es['invest.hoy.pvh.range.YTD']).toBe('Este año')
  })
})

describe('sourceParts (de dónde vino la ganancia, en una línea)', () => {
  it('solo las partes que pesan, en orden precio, dividendos, dólar', () => {
    expect(sourceParts({ price: 1480, dividends: 82, fx: 0 }).map(([k]) => k)).toEqual(['price', 'dividends'])
    expect(sourceParts({ price: -10, dividends: null, fx: 5 }).map(([k]) => k)).toEqual(['price', 'fx'])
    expect(sourceParts(null)).toEqual([])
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
  it('la acción principal abre el registro de operación, no "Agregar posición"', () => {
    const src = read('./Hoy.jsx')
    expect(src).toContain("primary={{ label: t('invest.hero.sum.trade'), icon: Plus, onClick: () => intent('trade') }}")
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
