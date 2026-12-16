import { describe, it, expect } from 'vitest'
import { accountValueUsd } from './investAccount.js'
import { demoInvestHoldings, demoInvestOps, demoInvestQuotes } from '../demo/demoInvestBook.js'
import { cashBook } from './investCash.js'
import { depositGain } from './investDeposit.js'
import { currencyOf, portfolioTotals, toUsd } from './investValuation.js'

const holdings = [{ t: 'AAPL', sh: 5, cost: 100, fxCost: null }]
const quotes = { AAPL: { price: 120, currency: 'USD' } }
const op = (id, type, f = {}) => ({ id, type, ticker: null, date: `2026-01-0${id}`, currency: 'USD', price: null, qty: null, amount: 0, fx: null, cash: null, ...f })

describe('accountValueUsd', () => {
  it('suma las posiciones y el efectivo que quedó sin invertir', () => {
    const ops = [op(1, 'deposit', { amount: 1000 }), op(2, 'buy', { ticker: 'AAPL', qty: 5, price: 100, amount: 500 })]
    expect(accountValueUsd({ holdings, quotes, rates: {}, ops })).toBe(1100)
  })
  it('sin libro, o sin depósitos ni compras, no hay cifra de cuenta', () => {
    expect(accountValueUsd({ holdings, quotes, rates: {}, ops: null })).toBeNull()
    expect(accountValueUsd({ holdings, quotes, rates: {}, ops: [] })).toBeNull()
    expect(accountValueUsd({ holdings: [], quotes, rates: {}, ops: [op(1, 'deposit', { amount: 10 })] })).toBeNull()
  })
  it('da lo mismo que la escena de Resumen con los datos del demo', () => {
    const h = demoInvestHoldings(), q = demoInvestQuotes(), ops = demoInvestOps(Date.UTC(2026, 11, 15))
    const ccyOf = tk => currencyOf(tk, q[tk]?.currency)
    const T = portfolioTotals(h, tk => q[tk] || null, ccyOf, {})
    const B = cashBook(ops, h, { ccyOf, priceOf: tk => (q[tk]?.price > 0 ? q[tk].price : null), toUsd: (v, c) => toUsd(v, c, {}) })
    const scene = depositGain({ ledger: B, totals: T }).value
    expect(accountValueUsd({ holdings: h, quotes: q, rates: {}, ops })).toBeCloseTo(scene, 2)
    expect(scene).toBeGreaterThan(T.value)
  })
})
