// "¿Cuánto podrías tener?" en 3 caminos (benchmark 18-dic-2026, P7 / Fase 2.6):
// la cuenta es determinista, coincide con la proyección de una sola línea sin
// volatilidad, ordena malo < típico < bueno y el texto no da consejos.
import { describe, it, expect, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PATH_VOL, Z90, pathKind, pathMix, projectPaths, roundPath } from './paths.js'
import { projectContributions } from '../../../utils/investPlan.js'
import { demoInvestRows } from '../../../demo/demoInvest.js'
import es from '../i18n/strings.es.js'
import en from '../i18n/strings.en.js'
import pt from '../i18n/strings.pt.js'
import de from '../i18n/strings.de.js'

vi.mock('../../../components/Money.jsx', () => ({ default: ({ children }) => children, useMoney: () => ({ m: (x) => x, hidden: false }) }))
const { default: PathsFan, fanGeometry } = await import('./PathsFan.jsx')

const usd = (v) => `US$${Math.round(v).toLocaleString('es-CL')}`

describe('paths: mezcla por tipo', () => {
  it('cripto, bonos y el resto como acciones', () => {
    expect(pathKind({ t: 'BTC-USD', type: 'Crypto' })).toBe('crypto')
    expect(pathKind({ t: 'IBIT', type: 'ETF' })).toBe('crypto')
    expect(pathKind({ t: 'BND', type: 'ETF' })).toBe('bonds')
    expect(pathKind({ t: 'VOO', type: 'ETF' })).toBe('stocks')
    expect(pathKind({ t: 'AAPL', type: 'Stock' })).toBe('stocks')
  })
  it('volatilidad ponderada por valor; sin posiciones, la de acciones', () => {
    const m = pathMix([{ t: 'VOO', type: 'ETF', valueUsd: 750 }, { t: 'BND', type: 'ETF', valueUsd: 250 }])
    expect(m.mix).toEqual({ stocks: 0.75, bonds: 0.25, crypto: 0 })
    expect(m.vol).toBeCloseTo(0.75 * PATH_VOL.stocks + 0.25 * PATH_VOL.bonds, 10)
    expect(m.fromPortfolio).toBe(true)
    expect(pathMix([])).toEqual({ mix: { stocks: 1, bonds: 0, crypto: 0 }, vol: PATH_VOL.stocks, fromPortfolio: false })
    // Demo: VOO + AAPL + MSFT (acciones) y BTC (cripto).
    const d = pathMix(demoInvestRows())
    expect(d.mix.crypto).toBeCloseTo(2100 / 12500, 6)
    expect(d.vol).toBeCloseTo((10400 / 12500) * 0.2 + (2100 / 12500) * 0.8, 6)
  })
  it('referencias ordenadas: bonos < acciones < cripto', () => {
    expect(PATH_VOL.bonds).toBeLessThan(PATH_VOL.stocks)
    expect(PATH_VOL.stocks).toBeLessThan(PATH_VOL.crypto)
  })
})

describe('paths: la cuenta', () => {
  it('sin volatilidad, los 3 caminos son la proyección de una sola línea', () => {
    const one = projectContributions({ monthly: 400, years: 10, rate: 6, initial: 12500 })
    const r = projectPaths({ monthly: 400, years: 10, rate: 6, initial: 12500, vol: 0 })
    expect(r.typical).toBeCloseTo(one.value, 6)
    expect(r.low).toBeCloseTo(one.value, 6)
    expect(r.high).toBeCloseTo(one.value, 6)
    expect(r.put).toBe(one.put)
    expect(r.byYear.map(y => y.p50)).toEqual(one.byYear.map(y => expect.closeTo(y.value, 6)))
  })
  it('lo ya invertido solo (sin aportes) es la lognormal exacta', () => {
    const r = projectPaths({ monthly: 0, years: 10, rate: 6, initial: 1000, vol: 0.2 })
    const mu = 10 * Math.log(1.06)
    const sd = 0.2 * Math.sqrt(10)
    expect(r.typical).toBeCloseTo(1000 * Math.exp(mu), 6)
    expect(r.low).toBeCloseTo(1000 * Math.exp(mu - Z90 * sd), 6)
    expect(r.high).toBeCloseTo(1000 * Math.exp(mu + Z90 * sd), 6)
  })
  it('determinista: la misma entrada da siempre el mismo resultado', () => {
    const a = projectPaths({ monthly: 100, years: 10, rate: 6, vol: 0.2 })
    const b = projectPaths({ monthly: 100, years: 10, rate: 6, vol: 0.2 })
    expect(a).toEqual(b)
    // Referencia fija (100/mes, 10 años, 6 %, 20 %): ejemplo del glosario.
    expect(Math.round(a.low)).toBe(9951)
    expect(Math.round(a.typical)).toBe(16717)
    expect(Math.round(a.high)).toBe(28085)
  })
  it('malo < típico < bueno cada año, y el rango se abre con el tiempo y con la volatilidad', () => {
    const r = projectPaths({ monthly: 200, years: 20, rate: 6, initial: 5000, vol: 0.3 })
    for (const y of r.byYear) {
      expect(y.p10).toBeLessThan(y.p50)
      expect(y.p50).toBeLessThan(y.p90)
    }
    const spread = (y) => y.p90 / y.p10
    expect(spread(r.byYear[19])).toBeGreaterThan(spread(r.byYear[0]))
    const calm = projectPaths({ monthly: 200, years: 20, rate: 6, initial: 5000, vol: 0.08 })
    expect(calm.high / calm.low).toBeLessThan(r.high / r.low)
  })
  it('datos que no sirven → null', () => {
    expect(projectPaths({ monthly: 0, years: 10, rate: 6, initial: 0 })).toBe(null)
    expect(projectPaths({ monthly: 100, years: 0, rate: 6 })).toBe(null)
    expect(projectPaths({ monthly: 100, years: 51, rate: 6 })).toBe(null)
    expect(projectPaths({ monthly: 100, years: 2.5, rate: 6 })).toBe(null)
    expect(projectPaths({ monthly: 100, years: 10, rate: NaN })).toBe(null)
  })
  it('roundPath: decenas, centenas o miles', () => {
    expect(roundPath(987)).toBe(990)
    expect(roundPath(16717)).toBe(16700)
    expect(roundPath(231499)).toBe(231000)
    expect(roundPath(-5)).toBe(0)
  })
})

describe('PathsFan', () => {
  const html = renderToStaticMarkup(h(PathsFan, { monthly: 400, years: 10, rate: 6, initial: 12500, rows: demoInvestRows(), money: usd }))
  it('título con el término "proyección", hipotético, la frase de cada 100 y los 3 caminos', () => {
    expect(html).toContain('data-term="projection"')
    expect(html).toContain('data-hypo')
    expect(html).toMatch(/De cada 100 caminos posibles, en 10 terminarías con menos de US\$[\d.]+, en 50 con menos de unos US\$[\d.]+ y en 90 con menos de US\$[\d.]+\./)
    for (const k of ['low', 'typical', 'high']) expect(html).toContain(`data-path="${k}"`)
    expect(html).toContain('Camino malo')
    expect(html).toContain('Camino típico')
    expect(html).toContain('Camino bueno')
  })
  it('abanico simple: un área y 3 líneas en un SVG con nombre accesible (sin velas)', () => {
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Abanico de los 3 caminos en 10 años/)
    expect((html.match(/<path /g) || []).length).toBe(4)
    expect(html).not.toMatch(/<rect /)
  })
  it('dice la mezcla, el supuesto y la nota con períodos de referencia', () => {
    expect(html).toContain('acciones y fondos 83')
    expect(html).toContain('cripto 17')
    expect(html).toContain('Supone un rendimiento típico de 6')
    expect(html).toContain('1928–2024')
    expect(html).toContain('2015–2024')
  })
  it('geometría: empieza en lo de hoy y el área va del malo al bueno', () => {
    const r = projectPaths({ monthly: 100, years: 5, rate: 6, initial: 1000, vol: 0.2 })
    const g = fanGeometry(r, 1000)
    expect(g.typical.startsWith('M')).toBe(true)
    expect((g.typical.match(/[ML]/g) || []).length).toBe(6)
    expect(g.band.endsWith('Z')).toBe(true)
  })
  it('sin datos válidos no dibuja nada', () => {
    expect(renderToStaticMarkup(h(PathsFan, { monthly: 0, years: 10, rate: 6, initial: 0, money: usd }))).toBe('')
  })
})

describe('textos de los 3 caminos', () => {
  const keys = Object.keys(es).filter(k => k.startsWith('invest.paths.'))
  it('en los 4 idiomas, sin consejos de compra o venta ni voseo', () => {
    expect(keys.length).toBeGreaterThan(10)
    const buySell = /\b(compra|vende|comprar|vender|buy|sell|kaufen|verkaufen|deberías|should|sollten|recomend|recommend|empfehl|conviene)\b/i
    for (const d of [es, en, pt, de]) {
      for (const k of keys) {
        expect(d[k], k).toBeTruthy()
        expect(buySell.test(d[k]), `${k}: ${d[k]}`).toBe(false)
        expect(/!/.test(d[k]), k).toBe(false)
      }
    }
    for (const k of keys) expect(/(?<![\p{L}])(tenés|podés|querés|terminarás|vos)(?![\p{L}])/iu.test(es[k]), k).toBe(false)
    expect(es['invest.paths.sentence']).toMatch(/^De cada 100 caminos posibles, en 10 .* en 50 .* en 90 /)
  })
})
