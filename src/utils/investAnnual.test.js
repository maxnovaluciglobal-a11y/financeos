import { describe, expect, it } from 'vitest'
import { annualReturn, contributionFlows, xirr, MIN_DAYS } from './investAnnual.js'
import { book } from './investLedger.js'
import { cashBook } from './investCash.js'

const DAY = 86400000
const ms = (d) => Date.parse(d + 'T00:00:00Z')
const usd = { ccyOf: () => 'USD', toUsd: (v, c) => (c === 'USD' ? v : null) }

describe('xirr', () => {
  it('un aporte que crece 10 % en un año exacto da 10 %', () => {
    const r = xirr([{ ms: ms('2025-01-01'), amount: -1000 }, { ms: ms('2025-01-01') + 365 * DAY, amount: 1100 }])
    expect(r).toBeCloseTo(0.10, 6)
  })
  it('pondera por fecha: el aporte tardío pesa menos que el temprano', () => {
    // 1.000 hace 2 años y 1.000 hace 1 mes, hoy valen 2.200.
    const now = ms('2026-12-12')
    const r = xirr([
      { ms: now - 730 * DAY, amount: -1000 },
      { ms: now - 30 * DAY, amount: -1000 },
      { ms: now, amount: 2200 },
    ])
    // Ganancia simple 10 %; pero casi toda vino del primer aporte, en ~2 años.
    expect(r).toBeGreaterThan(0.04)
    expect(r).toBeLessThan(0.1)
    // La tasa encontrada anula el valor presente.
    const t0 = now - 730 * DAY
    const pv = -1000 - 1000 / Math.pow(1 + r, (700 * DAY) / (365 * DAY)) + 2200 / Math.pow(1 + r, (730 * DAY) / (365 * DAY))
    expect(Math.abs(pv)).toBeLessThan(1e-4)
    expect(t0).toBeLessThan(now)
  })
  it('pérdida: tasa negativa', () => {
    const r = xirr([{ ms: ms('2024-01-01'), amount: -1000 }, { ms: ms('2025-01-01'), amount: 800 }])
    expect(r).toBeLessThan(-0.19)
    expect(r).toBeGreaterThan(-0.21)
  })
  it('sin cambio de signo o con un solo flujo: null', () => {
    expect(xirr([{ ms: 0, amount: -1 }])).toBeNull()
    expect(xirr([{ ms: 0, amount: -1 }, { ms: DAY, amount: -1 }])).toBeNull()
    expect(xirr([])).toBeNull()
  })
  it('todo perdido (valor 0) no rompe', () => {
    expect(xirr([{ ms: 0, amount: -1000 }, { ms: 365 * DAY, amount: 0 }])).toBeNull()
  })
})

describe('contributionFlows', () => {
  it('depósitos y retiros con signo; las compras con el efectivo no son aportes', () => {
    const ops = [
      { id: 1, type: 'deposit', amount: 1000, date: '2025-01-10' },
      { id: 2, type: 'buy', ticker: 'VOO', qty: 2, price: 400, amount: 800, date: '2025-01-11' },
      { id: 3, type: 'withdrawal', amount: 100, date: '2025-06-01' },
      { id: 4, type: 'dividend', ticker: 'VOO', amount: 12, date: '2025-07-01' },
    ]
    const { flows, excluded } = contributionFlows(ops, usd)
    expect(excluded).toBe(0)
    expect(flows).toEqual([{ date: '2025-01-10', usd: 1000 }, { date: '2025-06-01', usd: -100 }])
  })
  it('sin depósitos, las compras y ventas son dinero de afuera', () => {
    const ops = [
      { id: 1, type: 'buy', ticker: 'VOO', qty: 2, price: 400, amount: 800, date: '2025-01-11' },
      { id: 2, type: 'sell', ticker: 'VOO', qty: 1, price: 450, amount: 450, date: '2025-03-01' },
    ]
    expect(contributionFlows(ops, usd).flows).toEqual([{ date: '2025-01-11', usd: 800 }, { date: '2025-03-01', usd: -450 }])
  })
  it('sin tipo de cambio: se excluye, nunca 1:1', () => {
    const ops = [{ id: 1, type: 'deposit', amount: 1000, currency: 'CLP', date: '2025-01-10' }]
    expect(contributionFlows(ops, usd).excluded).toBe(1)
  })
})

describe('annualReturn', () => {
  const now = ms('2026-12-12')
  const opsA = [
    { id: 1, type: 'deposit', amount: 1000, date: '2024-12-12' },
    { id: 2, type: 'buy', ticker: 'VOO', qty: 2, price: 500, amount: 1000, date: '2024-12-13' },
  ]
  const holdingsA = [{ t: 'VOO', sh: 2, cost: 500 }]
  const priceOf = () => 605 // 2 × 605 = 1.210 → +21 % en 2 años ≈ +10 % anual

  it('suma lo mismo que el libro y da la tasa anual', () => {
    const L = book(opsA, holdingsA, { ...usd, priceOf })
    expect(L.contributed).toBe(1000)
    const r = annualReturn({ ops: opsA, ledger: L, ...usd, now })
    expect(r.ok).toBe(true)
    expect(r.rate).toBeCloseTo(0.1, 2)
    expect(r.since).toBe('2024-12-12')
    expect(r.days).toBe(730)
  })
  it('coincide con cashBook (la cifra de Resumen)', () => {
    const L = cashBook(opsA, holdingsA, { ...usd, priceOf })
    const r = annualReturn({ ops: opsA, ledger: L, ...usd, now })
    expect(r.ok).toBe(true)
    expect(r.rate).toBeCloseTo(0.1, 2)
  })
  it(`menos de ${MIN_DAYS} días: no se anualiza`, () => {
    const L = book(opsA, holdingsA, { ...usd, priceOf })
    const r = annualReturn({ ops: opsA, ledger: L, ...usd, now: ms('2025-06-01') })
    expect(r).toMatchObject({ ok: false, reason: 'short', since: '2024-12-12' })
  })
  it('posiciones cargadas a su costo, sin fecha: no se calcula', () => {
    const L = book(opsA, [{ t: 'VOO', sh: 3, cost: 500 }], { ...usd, priceOf })
    expect(L.openingCount).toBe(1)
    expect(annualReturn({ ops: opsA, ledger: L, ...usd, now })).toMatchObject({ ok: false, reason: 'opening' })
  })
  it('libro incompleto: no se calcula', () => {
    expect(annualReturn({ ops: opsA, ledger: { complete: false }, ...usd, now })).toMatchObject({ ok: false, reason: 'incomplete' })
    expect(annualReturn({ ops: opsA, ledger: null, ...usd, now })).toMatchObject({ ok: false, reason: 'incomplete' })
  })
  it('una operación sin fecha válida: no se inventa', () => {
    const ops = [{ ...opsA[0], date: '' }, opsA[1]]
    const L = book(ops, holdingsA, { ...usd, priceOf })
    expect(annualReturn({ ops, ledger: L, ...usd, now })).toMatchObject({ ok: false, reason: 'none' })
  })
})
