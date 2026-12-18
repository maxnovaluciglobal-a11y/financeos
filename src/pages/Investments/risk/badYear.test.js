// "¿Cuánto podría caer en un mal año?" (benchmark 18-dic-2026, Fase 1.7):
// caída de referencia fija por tipo de activo, el efectivo no cae, la cifra va
// en dinero y en palabras, y la nota cita los años de referencia.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BAD_YEAR_DROP, BAD_YEAR_KINDS, badYear, badYearKind, concentration, roughAmount } from './badYear.js'
import BadYearCard, { inSentence } from './BadYearCard.jsx'
import es from '../i18n/strings.es.js'
import en from '../i18n/strings.en.js'
import pt from '../i18n/strings.pt.js'
import de from '../i18n/strings.de.js'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const usd = (v) => `US$${Math.round(v).toLocaleString('es-CL')}`

describe('badYear: tipo de cada posición', () => {
  it('fondos amplios, de un sector, de bonos, cripto, acciones y fondos desconocidos', () => {
    expect(badYearKind({ t: 'VOO', type: 'ETF' })).toBe('broadFund')
    expect(badYearKind({ t: 'qqq', type: 'ETF' })).toBe('broadFund')
    expect(badYearKind({ t: 'XLK', type: 'ETF' })).toBe('sectorFund')
    expect(badYearKind({ t: 'BND', type: 'ETF' })).toBe('bond')
    expect(badYearKind({ t: 'BTC-USD', type: 'Crypto' })).toBe('crypto')
    expect(badYearKind({ t: 'IBIT', type: 'ETF' })).toBe('crypto')
    expect(badYearKind({ t: 'AAPL', type: 'Stock' })).toBe('stock')
    expect(badYearKind({ t: 'ABCD', type: 'ETF' })).toBe('otherFund')
  })
  it('las caídas de referencia son fijas y ordenadas: bonos < fondos amplios < un sector < acciones < cripto', () => {
    const d = BAD_YEAR_DROP
    expect(d.bond).toBeLessThan(d.broadFund)
    expect(d.broadFund).toBeLessThan(d.sectorFund)
    expect(d.sectorFund).toBeLessThan(d.stock)
    expect(d.stock).toBeLessThan(d.crypto)
    expect(d.broadFund).toBeGreaterThanOrEqual(0.35)
    expect(d.broadFund).toBeLessThanOrEqual(0.5)
    expect(d.crypto).toBe(0.75)
    for (const k of BAD_YEAR_KINDS) expect(d[k], k).toBeGreaterThan(0)
  })
})

describe('badYear: cálculo', () => {
  const rows = [
    { t: 'VOO', type: 'ETF', valueUsd: 10000 },
    { t: 'AAPL', type: 'Stock', valueUsd: 2000 },
    { t: 'BTC-USD', type: 'Crypto', valueUsd: 1000 },
    { t: 'BND', type: 'ETF', valueUsd: 2000 },
    { t: 'XYZ', type: 'Stock', valueUsd: null },
  ]
  it('suma la caída de cada parte; el efectivo cuenta en el total pero no cae', () => {
    const r = badYear(rows, { cashUsd: 1000 })
    const drop = 10000 * 0.4 + 2000 * 0.6 + 1000 * 0.75 + 2000 * 0.15
    expect(r.drop).toBeCloseTo(drop)
    expect(r.total).toBe(16000)
    expect(r.pct).toBeCloseTo(drop / 16000)
    expect(r.parts.map(p => p.kind)).toEqual(['broadFund', 'stock', 'bond', 'crypto'])
    expect(r.missing).toBe(1)
  })
  it('sin posiciones con valor no hay cifra', () => {
    expect(badYear([], { cashUsd: 500 })).toBe(null)
    expect(badYear([{ t: 'VOO', type: 'ETF', valueUsd: null }])).toBe(null)
  })
  it('redondea la cifra como "unos": decenas bajo 1.000, centenas arriba', () => {
    expect(roughAmount(684)).toBe(680)
    expect(roughAmount(3149)).toBe(3100)
    expect(roughAmount(-3151)).toBe(3200)
  })
})

describe('concentración en palabras', () => {
  it('mira dentro de los fondos (QQQ) y dice qué sector pesa más', () => {
    const c = concentration([{ t: 'QQQ', type: 'ETF', valueUsd: 6000 }, { t: 'AAPL', type: 'Stock', valueUsd: 2000 }])
    expect(c.key).toBe('technology')
    expect(c.share).toBeGreaterThan(0.5)
    expect(c.via).toBe(true)
  })
  it('cripto como grupo y nada si ningún sector llega al mínimo', () => {
    expect(concentration([{ t: 'BTC-USD', type: 'Crypto', valueUsd: 9000 }, { t: 'BND', type: 'ETF', valueUsd: 1000 }]).crypto).toBe(true)
    expect(concentration([{ t: 'BND', type: 'ETF', valueUsd: 1000 }])).toBe(null)
  })
  it('el sector va en minúscula dentro de la oración, salvo en alemán', () => {
    expect(inSentence('Tecnología', 'es')).toBe('tecnología')
    expect(inSentence('Technologie', 'de')).toBe('Technologie')
  })
})

describe('BadYearCard', () => {
  const rows = [{ t: 'VOO', type: 'ETF', valueUsd: 10000 }, { t: 'AAPL', type: 'Stock', valueUsd: 5000 }]
  it('compacta (Resumen): la oración con la cifra, "hipotético" y el enlace a Planificar', () => {
    const html = renderToStaticMarkup(h(BadYearCard, { rows, money: usd, compact: true, onSee: () => {} }))
    expect(html).toContain('¿Cuánto podría caer en un mal año?')
    // 10.000 × 40 % + 5.000 × 60 % = 7.000 → «bajar unos US$7.000 (47 %)»: sin signo, ya dice «bajar»
    expect(html).toContain('bajar unos US$7.000')
    expect(html).not.toContain('−US$7.000')
    expect(html).toContain('47')
    expect(html).toContain('Ha pasado antes y luego se recuperó, aunque no siempre igual.')
    expect(html).toContain('data-hypo')
    expect(html).toContain('data-term="badYear"')
    expect(html).toContain(es['invest.badYear.see'])
    expect(html).not.toContain(es['invest.badYear.refs'].slice(0, 30))
  })
  it('completa (Planificar › Riesgo): cada tipo con su caída, el total, la concentración y la nota con los años', () => {
    const html = renderToStaticMarkup(h(BadYearCard, { rows, money: usd, cashUsd: 1000, sectorName: (k) => ({ technology: 'Tecnología' }[k] || k) }))
    expect(html).toContain('data-kind="broadFund"')
    expect(html).toContain('data-kind="stock"')
    expect(html).toContain('data-kind="cash"')
    expect(html).toMatch(/depende de tecnología/)
    for (const y of ['2008', '2018', '2022']) expect(html).toContain(y)
  })
  it('sin consejos de compra o venta en ningún idioma, y la nota cita los años y dice que no anticipa', () => {
    const buySell = /\b(compra|vende|comprar|vender|buy|sell|kaufen|verkaufen)\b/i
    for (const d of [es, en, pt, de]) {
      for (const [k, v] of Object.entries(d)) if (k.startsWith('invest.badYear.')) expect(buySell.test(v), k).toBe(false)
      for (const y of ['2008', '2018', '2022']) expect(d['invest.badYear.refs']).toContain(y)
    }
    expect(es['invest.badYear.refs']).toMatch(/no dice qué va a pasar ni qué hacer/)
  })
  it('Planificar › Riesgo la muestra primero y deja la regla y la calculadora con stop debajo', () => {
    const code = read('../planificar/Planificar.jsx')
    const panel = code.slice(code.indexOf("panel('riesgo'"))
    expect(panel.indexOf('<BadYearCard')).toBeGreaterThan(-1)
    expect(panel.indexOf('<BadYearCard')).toBeLessThan(panel.indexOf('<RuleCard'))
    expect(panel.indexOf('<RuleCard')).toBeLessThan(panel.indexOf('<Calculator'))
  })
  it('Resumen la muestra compacta y lleva a Planificar › Riesgo', () => {
    const code = read('../hoy/Hoy.jsx')
    expect(code).toMatch(/<BadYearCard[\s\S]{0,200}? compact /)
    expect(code).toMatch(/queuePlanSection\('riesgo'\)/)
  })
})
