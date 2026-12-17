// "3 formas de repartir" (Planificar › Repartir, decisión de Walter del 18-dic-2026).
import { describe, it, expect } from 'vitest'
import { splitWays, sameAlloc, weightsToAlloc, heldPositions } from './investSplitWays.js'
import { positionRows } from './investPositions.js'
import { allocSaveable, splitAmount } from './investPlan.js'
import { demoInvestHoldings, demoInvestQuotes } from '../demo/demoInvestBook.js'
import es from '../pages/Investments/planificar/strings.es.js'
import en from '../pages/Investments/planificar/strings.en.js'
import pt from '../pages/Investments/planificar/strings.pt.js'
import de from '../pages/Investments/planificar/strings.de.js'

const demoRows = () => positionRows(demoInvestHoldings(), demoInvestQuotes(), {}).rows
const cents = (v) => Math.round(v * 100)
const sumCents = (rows) => rows.reduce((a, r) => a + cents(r.amount), 0)

describe('splitWays', () => {
  it('demo: 3 formas cuando hay objetivos; cada una suma el monto exacto al centavo', () => {
    const rows = demoRows()
    const held = new Set(rows.map(r => r.t))
    const d = splitWays(rows, 9000, { VOO: 40, AAPL: 20, 'BTC-USD': 10, MSFT: 30 })
    expect(d.empty).toBe(false)
    expect(d.ways.map(w => w.key)).toEqual(['mix', 'equal', 'targets'])
    for (const w of d.ways) {
      expect(sumCents(w.rows), w.key).toBe(900000)
      expect(w.total).toBe(9000)
      // Nunca un activo nuevo: solo las posiciones de hoy.
      for (const r of w.rows) expect(held.has(r.t), `${w.key} ${r.t}`).toBe(true)
      expect(allocSaveable(w.alloc), w.key).toBe(true)
      // La tarjeta y la tabla dicen lo mismo (las dos pasan por splitAmount).
      expect(splitAmount(9000, w.alloc).rows.map(r => r.amount)).toEqual(w.rows.map(r => r.amount))
    }
    // Partes iguales: el mismo monto para cada posición.
    const eq = d.ways.find(w => w.key === 'equal')
    expect(new Set(eq.rows.map(r => r.amount)).size).toBe(1)
    expect(eq.rows[0].amount).toBe(2250)
    // Mantener la mezcla: en proporción al valor de cada posición.
    const tot = rows.reduce((a, r) => a + r.valueUsd, 0)
    const mix = d.ways.find(w => w.key === 'mix')
    for (const r of mix.rows) {
      const v = rows.filter(x => x.t === r.t).reduce((a, x) => a + x.valueUsd, 0)
      expect(Math.abs(r.amount - (9000 * v) / tot)).toBeLessThan(0.02)
    }
  })

  it('sin objetivos: 2 formas y "Define tus objetivos"', () => {
    const d = splitWays(demoRows(), 9000, null)
    expect(d.ways.map(w => w.key)).toEqual(['mix', 'equal'])
    expect(d.targetsMissing).toBe(true)
    expect(splitWays(demoRows(), 9000, {}).targetsMissing).toBe(true)
  })

  it('montos con centavos que no se dividen parejo: igual suman exacto', () => {
    for (const amt of [0.01, 0.05, 100, 1000.01, 9999.99, 123456.78]) {
      const d = splitWays(demoRows(), amt, { VOO: 70, AAPL: 30 })
      for (const w of d.ways) expect(sumCents(w.rows), `${w.key} ${amt}`).toBe(cents(amt))
    }
  })

  it('una sola posición: una forma, todo a esa posición, sin objetivos', () => {
    const rows = positionRows([{ t: 'VOO', type: 'ETF', sh: 2, cost: 400 }], { VOO: { price: 500, currency: 'USD' } }, {}).rows
    const d = splitWays(rows, 9000, { VOO: 100 })
    expect(d.ways.map(w => w.key)).toEqual(['mix'])
    expect(d.targetsMissing).toBe(false)
    expect(d.ways[0].rows).toEqual([{ t: 'VOO', p: 100, amount: 9000 }])
  })

  it('sin posiciones: estado vacío, ninguna forma', () => {
    expect(splitWays([], 9000, null)).toMatchObject({ empty: true, ways: [] })
    // Una posición cerrada (0 unidades) no cuenta.
    const rows = positionRows([{ t: 'VOO', type: 'ETF', sh: 0, cost: 400 }], {}, {}).rows
    expect(splitWays(rows, 9000, null).empty).toBe(true)
  })

  it('sin precios: la mezcla usa lo pagado y lo avisa; sin monto, sin montos', () => {
    const rows = positionRows(demoInvestHoldings(), {}, {}).rows
    const d = splitWays(rows, 9000, null)
    expect(d.ways.map(w => w.key)).toEqual(['mix', 'equal'])
    expect(d.costOnly.sort()).toEqual(['AAPL', 'BTC-USD', 'MSFT', 'VOO'])
    for (const w of d.ways) expect(sumCents(w.rows)).toBe(900000)
    const none = splitWays(rows, 0, null)
    for (const w of none.ways) { expect(w.rows).toBeUndefined(); expect(w.alloc.length).toBeGreaterThan(0) }
  })

  it('el efectivo del bróker no es una posición', () => {
    const rows = [
      { t: 'VOO', type: 'ETF', sh: 1, valueUsd: 500, status: 'live' },
      { t: 'CASH', type: 'Cash', sh: 1000, valueUsd: 1000, status: 'live' },
    ]
    expect(heldPositions(rows).tickers).toEqual(['VOO'])
  })

  it('sameAlloc reconoce la forma aplicada', () => {
    const d = splitWays(demoRows(), 9000, null)
    const mix = d.ways[0]
    expect(sameAlloc(mix.alloc.map(a => ({ ...a })), mix.alloc)).toBe(true)
    expect(sameAlloc(d.ways[1].alloc, mix.alloc)).toBe(false)
    expect(weightsToAlloc([{ t: 'A', w: 1 }, { t: 'B', w: 2 }]).reduce((a, x) => a + x.p, 0)).toBeCloseTo(100, 6)
  })
})

describe('textos de "3 formas de repartir"', () => {
  const ADVICE = {
    es: /\b(sugerid[oa]s?|sugerencia|recomendad[oa]s?|recomendaci[oó]n|recomendamos|te conviene|deber[ií]as|comprar|compra|vender|mejor opci[oó]n)\b/i,
    en: /\b(suggest(ed|ion)?|recommend(ed|ation)?|should|buy(ing)?|sell(ing)?|best option)\b/i,
    pt: /\b(sugerid[oa]s?|sugest[aã]o|recomendad[oa]s?|recomenda[cç][aã]o|deveria|comprar|vender|melhor op[cç][aã]o)\b/i,
    de: /(empfohlen|Empfehlung|vorgeschlagen|Vorschlag|sollten|\bkaufen\b|\bverkaufen\b|beste Option)/i,
  }
  const DICTS = { es, en, pt, de }
  it('sin palabras de consejo ni de operar, en los 4 idiomas, y con las mismas claves', () => {
    const keys = Object.keys(es).filter(k => k.startsWith('plan.ways.'))
    expect(keys.length).toBeGreaterThan(10)
    for (const [lang, d] of Object.entries(DICTS)) {
      for (const k of keys) {
        expect(d[k], `${lang} ${k}`).toBeTruthy()
        expect(ADVICE[lang].test(d[k]), `${lang} ${k}: ${d[k]}`).toBe(false)
      }
    }
    expect(es['plan.ways.lead']).toMatch(/^Así quedarían/)
    expect(es['plan.ways.empty']).toBe('Agrega una posición para ver cómo repartir.')
  })
})
