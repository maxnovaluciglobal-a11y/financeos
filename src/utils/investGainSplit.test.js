// "¿De dónde viene tu ganancia?" (benchmark 18-dic-2026, P2; decisión 9):
// precio + dividendos + dólar = la ganancia total, en US$ o en moneda local.
import { describe, it, expect } from 'vitest'
import { gainSplit, rateOn, splitRows } from './investGainSplit.js'
import { cashBook, contributionFlows } from './investCash.js'
import { demoInvestOps } from '../demo/demoInvestBook.js'
import { demoHistory } from '../demo/demoInvestHoy.js'
import es from '../pages/Investments/i18n/strings.es.js'
import en from '../pages/Investments/i18n/strings.en.js'
import pt from '../pages/Investments/i18n/strings.pt.js'
import de from '../pages/Investments/i18n/strings.de.js'

const sumOf = (x) => Math.round((x.price + x.dividends + (x.fx || 0)) * 100) / 100
const rows = [
  { date: '2025-01-02', close: 3900 },
  { date: '2025-06-02', close: 4000 },
  { date: '2025-12-01', close: 4200 },
]

describe('rateOn', () => {
  it('el cierre del día o el último anterior; antes de la serie, null', () => {
    expect(rateOn(rows, '2025-06-02')).toBe(4000)
    expect(rateOn(rows, '2025-07-15')).toBe(4000)
    expect(rateOn(rows, '2030-01-01')).toBe(4200)
    expect(rateOn(rows, '2024-12-31')).toBeNull()
    expect(rateOn(null, '2025-01-01')).toBeNull()
  })
})

describe('gainSplit', () => {
  it('en US$: precio + dividendos = ganancia total, sin dólar', () => {
    const x = gainSplit({ gainUsd: 1562, dividendsUsd: 82 })
    expect(x).toMatchObject({ mode: 'usd', price: 1480, dividends: 82, fx: null, total: 1562, reason: null })
    expect(sumOf(x)).toBe(x.total)
    expect(splitRows(x).map(([k]) => k)).toEqual(['price', 'dividends'])
  })

  it('en moneda local: precio, dividendos y dólar suman exacto la ganancia en tu moneda', () => {
    const flows = [{ date: '2025-01-10', usd: 10000, ccy: 'USD', fx: null }, { date: '2025-06-10', usd: 2000, ccy: 'USD', fx: null }]
    const x = gainSplit({ gainUsd: 1562, dividendsUsd: 82, local: { ccy: 'COP', rateNow: 4100, rows, flows, contributedUsd: 12000 } })
    expect(x.mode).toBe('local')
    expect(x.price).toBe(1480 * 4100)
    expect(x.dividends).toBe(82 * 4100)
    // 10.000 × (4.100 − 3.900) + 2.000 × (4.100 − 4.000)
    expect(x.fx).toBe(2000000 + 200000)
    expect(sumOf(x)).toBe(x.total)
    // Es la ganancia en pesos: lo que vale hoy en pesos − lo que pusiste en pesos ese día.
    const valueLocal = (12000 + 1562) * 4100
    const paidLocal = 10000 * 3900 + 2000 * 4000
    expect(x.total).toBeCloseTo(valueLocal - paidLocal, 2)
    expect(x.from).toBeCloseTo(paidLocal / 12000, 6)
    expect(x.n).toBe(2)
    expect(splitRows(x).map(([k]) => k)).toEqual(['price', 'dividends', 'fx'])
  })

  it('con pérdida y retiros también cuadra; el tipo de cambio propio de la operación manda', () => {
    const flows = [
      { date: '2025-01-10', usd: 5000, ccy: 'COP', fx: 3950 },
      { date: '2025-12-05', usd: -1000, ccy: 'USD', fx: null },
    ]
    const x = gainSplit({ gainUsd: -300.37, dividendsUsd: 12.5, local: { ccy: 'COP', rateNow: 4050.5, rows, flows, contributedUsd: 4000 } })
    expect(x.mode).toBe('local')
    expect(sumOf(x)).toBe(x.total)
    const expected = (4000 - 300.37) * 4050.5 - (5000 * 3950 - 1000 * 4200)
    expect(Math.abs(x.total - expected)).toBeLessThan(0.02)
  })

  it('sin serie, aportes sin fecha o que no cuadran: precio y dividendos en US$ con la nota', () => {
    const flows = [{ date: '2024-06-01', usd: 12000, ccy: 'USD', fx: null }]
    for (const local of [
      { ccy: 'COP', rateNow: 4100, rows, flows, contributedUsd: 12000 }, // antes de la serie
      { ccy: 'COP', rateNow: 4100, rows: null, flows: [{ ...flows[0], date: '2025-02-01' }], contributedUsd: 12000 },
      { ccy: 'COP', rateNow: 4100, rows, flows: [{ ...flows[0], date: '2025-02-01' }], contributedUsd: 15000 }, // falta una parte
      { ccy: 'COP', rateNow: null, rows, flows: [{ ...flows[0], date: '2025-02-01' }], contributedUsd: 12000 },
      { ccy: 'COP', rateNow: 4100, rows, flows: null, contributedUsd: 12000 },
    ]) {
      const x = gainSplit({ gainUsd: 1562, dividendsUsd: 82, local })
      expect(x).toMatchObject({ mode: 'usd', fx: null, reason: 'noFx', total: 1562 })
      expect(sumOf(x)).toBe(x.total)
    }
    expect(gainSplit({ gainUsd: NaN })).toBeNull()
  })

  it('el demo de Colombia: el depósito del libro con la serie de ejemplo del COP', () => {
    const now = Date.UTC(2026, 11, 17)
    const ops = demoInvestOps(now)
    const ccyOf = () => 'USD'
    const toUsd = (v) => v
    const B = cashBook(ops, [], { ccyOf, priceOf: () => null, toUsd })
    const { flows, excluded } = contributionFlows(ops, { ccyOf, toUsd })
    expect(excluded).toBe(0)
    expect(flows.reduce((a, f) => a + f.usd, 0)).toBeCloseTo(B.contributed, 6)
    const fx = demoHistory('COP=X', '5y', now)
    expect(fx[fx.length - 1].close).toBe(4100)
    const x = gainSplit({ gainUsd: 1562, dividendsUsd: B.dividends, local: { ccy: 'COP', rateNow: 4100, rows: fx, flows, contributedUsd: B.contributed } })
    expect(x.mode).toBe('local')
    expect(sumOf(x)).toBe(x.total)
  })
})

describe('textos', () => {
  it('la línea de impuestos y las partes en los 4 idiomas', () => {
    expect(es['invest.gainSrc.tax']).toBe('Es una referencia para entender tu resultado, no un cálculo de impuestos.')
    for (const d of [es, en, pt, de]) {
      for (const k of ['title', 'titleLoss', 'lead', 'price', 'dividends', 'fx', 'total', 'fxOne', 'fxMany', 'noFx', 'tax']) expect(d[`invest.gainSrc.${k}`], k).toBeTruthy()
    }
  })
})
