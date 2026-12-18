// Inversiones fase 3 (uiFlags.investV3): dividendos en un solo lugar y una
// sola hoja de operación para Portafolio y la ficha. Con el interruptor
// apagado (prop v3 = false) todo queda como antes.
import { describe, it, expect, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { ptFor } from './text.js'
import { createDemoInvestStore } from '../../../demo/demoInvestBook.js'
import { toUsd, currencyOf } from '../../../utils/investValuation.js'
import { queuePortIntent, takePortIntent } from './intentQueue.js'
import { recordNotice, recordOperation } from './recordOperation.js'
import '../i18n/investStrings.js'

vi.mock('../../../components/Money.jsx', () => ({ default: ({ children }) => children, useMoney: () => ({ m: (x) => x, hidden: false }) }))
const { default: Dividends, recentDividends } = await import('./Dividends.jsx')
const { default: Movements } = await import('./Movements.jsx')
const { makeFmt } = await import('./format.js')
const { HeroMix } = await import('../hoy/SceneHero.jsx')
const { assetTradePrefill, opCurrency } = await import('../Asset.jsx')

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
const { t } = ptFor('es')
const fmt = makeFmt({ disp: { ccy: 'USD', rate: 1 }, currency: 'USD', language: 'es' })
const op = (id, type, ticker, f = {}) => ({ id, uid: `u${id}`, type, ticker, date: `2026-0${id}-01`, amount: 0, ...f })
const OPS = [
  op(1, 'deposit', null, { amount: 5000 }),
  op(2, 'buy', 'AAPL', { qty: 10, price: 100, amount: 1000, cash: true }),
  op(3, 'dividend', 'AAPL', { amount: 12 }),
  op(4, 'dividend', 'VOO', { amount: 20, reinvested: true, qty: 0.05, price: 400 }),
  op(5, 'sell', 'AAPL', { qty: 5, price: 120, amount: 600, cash: true }),
]
function fakeBook(ops = OPS) {
  const holdings = [{ id: 1, t: 'AAPL', type: 'Stock', sh: 5, cost: 100, stop: null, fxCost: null, note: '' }]
  return {
    phase: 'ready', holdings, ops, opsState: 'ready',
    positions: { rows: [{ t: 'AAPL', sh: 5, valueUsd: 600, ccy: 'USD' }] },
    funds: { phase: 'ready', data: {} }, loadFundamentals() {},
    ccyOf: (x) => currencyOf(x), toUsd: (v, c) => toUsd(v, c, {}),
    ledger: { cash: 0, cashByCcy: {}, contributed: 0, value: 0, positionsValue: 0, gain: null, returnPct: null, openingCount: 0, excludedCcys: [], orphans: [], unpriced: [], excludedPositions: [] },
    market: { latam: null, at: 1 }, reload() {},
  }
}
const calls = []
const actions = new Proxy({ dispCcy: 'USD', openTrade: (p) => calls.push(['trade', p]), goDividends: () => calls.push(['div']) }, { get: (o, k) => (k in o ? o[k] : () => {}) })

describe('Dividendos: lo cobrado y la proyección en un solo lugar', () => {
  const render = (v3, ops) => renderToStaticMarkup(h(Dividends, { pb: fakeBook(ops), fmt, demo: false, t, actions, v3 }))
  it('con el interruptor: primero lo cobrado (total, pagos, por activo, últimos) y después la proyección', () => {
    const html = render(true)
    const at = (k) => html.indexOf(k)
    // "Dividendos" es término del glosario (Fase 1.4): el título se busca por su id.
    expect(at('id="pf-div-got"')).toBeGreaterThan(-1)
    // 17-dic-2026: el total va en la tarjeta morada, arriba de todo.
    expect(html).toContain('data-hero="pf-div"')
    expect(at('data-hero="pf-div"')).toBeLessThan(at('id="pf-div-got"'))
    expect(html).toContain('Total cobrado')
    expect(html).toContain('2 pagos registrados')
    expect(html).toContain('Por activo')
    expect(html).toContain('Últimos pagos')
    expect(html).toContain('Dividendo reinvertido')
    expect(html).toContain('>Registrar un dividendo<')
    expect(at('id="pf-div-got"')).toBeLessThan(at('Proyección a 12 meses'))
    expect(at('Proyección a 12 meses')).toBeLessThan(at('Ninguna de tus posiciones paga dividendos'))
  })
  it('sin dividendos registrados: lo dice y ofrece registrar uno', () => {
    const html = render(true, OPS.filter(o => o.type !== 'dividend'))
    expect(html).toContain('Todavía no registras dividendos cobrados')
    expect(html).toContain('>Registrar un dividendo<')
  })
  it('sin el interruptor: solo la proyección, como antes', () => {
    const html = render(false)
    expect(html).not.toContain('id="pf-div-got"')
    expect(html).not.toContain('Proyección a 12 meses')
    expect(html).toContain('Ninguna de tus posiciones paga dividendos')
  })
  it('"Registrar un dividendo" abre la hoja de operación con el tipo dividendo', () => {
    expect(read('./Dividends.jsx')).toContain("actions.openTrade({ type: 'dividend' })")
  })
  it('últimos pagos: los más recientes primero y como máximo 5', () => {
    const many = Array.from({ length: 8 }, (_, i) => op(i + 1, 'dividend', 'VOO', { amount: i + 1 }))
    const r = recentDividends([...many, op(9, 'buy', 'VOO', { qty: 1, price: 1, amount: 1 })])
    expect(r).toHaveLength(5)
    expect(r[0].amount).toBe(8)
    expect(r.every(o => o.type === 'dividend')).toBe(true)
  })
})

describe('Movimientos: sin el resumen duplicado de dividendos', () => {
  const render = (v3) => renderToStaticMarkup(h(Movements, { pb: fakeBook(), fmt, demo: false, t, actions, settings: {}, expenses: [], setAsides: [], v3 }))
  it('con el interruptor: la lista sigue con los dividendos y hay un enlace a Dividendos', () => {
    const html = render(true)
    expect(html).not.toContain('id="pf-div-got"')
    expect(html).not.toContain('Dividendos recibidos')
    expect(html).toContain('Ver dividendos cobrados y proyección')
    expect(html).toContain('Dividendo · ') // la operación sigue en la lista
  })
  it('sin el interruptor: la celda y la tabla de siempre', () => {
    const html = render(false)
    expect(html).toContain('Dividendos cobrados')
    expect(html).toContain('Dividendos recibidos')
    expect(html).not.toContain('Ver dividendos cobrados y proyección')
  })
})

describe('Resumen › "De dónde viene la ganancia" abre Portafolio › Dividendos', () => {
  const parts = { price: 100, dividends: 20, fx: null }
  const money = (v) => `US$${v}`
  // 17-dic-2026: "De dónde viene la ganancia" es una línea bajo la torta (HeroMix).
  const items = [{ key: 'VOO', label: 'VOO', v: 60, share: 0.6, tone: '0' }, { key: '_cash', label: null, v: 40, share: 0.4, tone: 'cash' }]
  it('con onDividends y dividendos, la línea y un botón "Ver dividendos"', () => {
    const html = renderToStaticMarkup(h(HeroMix, { items, parts, money, gain: 120, onDividends: () => {} }))
    expect(html).toMatch(/del precio \(US\$100\) y de dividendos \(US\$20\)/)
    expect(html).toContain('Ver dividendos')
    expect(html).toContain('<button')
  })
  it('sin onDividends (interruptor apagado) o sin dividendos, nada nuevo', () => {
    expect(renderToStaticMarkup(h(HeroMix, { items, parts, money }))).not.toContain('<button')
    expect(renderToStaticMarkup(h(HeroMix, { items, parts: { price: 100, dividends: null, fx: 5 }, money, onDividends: () => {} }))).not.toContain('<button')
  })
  it('el cableado: Hoy lo pasa solo con el interruptor y Portafolio abre la sub-pestaña', () => {
    expect(read('../hoy/Hoy.jsx')).toContain("onDividends={v3 ? () => intent('dividendos') : null}")
    const tab = read('./PortfolioTab.jsx')
    expect(tab).toContain("it === 'dividendos') setSub(it)")
    expect(tab).toContain('<Dividends {...withFrame} v3={v3}')
    expect(tab).toContain('<Movements {...withFrame} v3={v3}')
    expect(tab).toContain('useState(investV3Here)')
    queuePortIntent('dividendos')
    expect(takePortIntent()).toBe('dividendos')
  })
})

describe('una sola forma de registrar una operación (recordOperation)', () => {
  it('compra de un activo nuevo: guarda la operación y crea la posición', async () => {
    const store = createDemoInvestStore()
    const before = (await store.listOperations()).data.length
    expect((await store.listHoldings()).data.some(x => x.t === 'JNJ')).toBe(false)
    const r = await recordOperation(store, { type: 'buy', ticker: 'JNJ', assetType: 'Stock', price: '400', qty: '2', amount: '', date: '2026-01-02', cash: false }, {
      holdings: (await store.listHoldings()).data, ops: (await store.listOperations()).data, today: '2026-12-15', uid: 'test-1',
    })
    expect(r.ok).toBe(true)
    expect(r.effect.kind).toBe('create')
    expect((await store.listOperations()).data.length).toBe(before + 1)
    expect((await store.listHoldings()).data.some(x => x.t === 'JNJ' && x.sh === 2)).toBe(true)
    expect(recordNotice(r)).toMatchObject({ key: 'pf.toast.created', close: false })
  })
  it('vender todo: pide preguntar si se quita la posición', async () => {
    const store = createDemoInvestStore()
    const holdings = (await store.listHoldings()).data
    const one = holdings.find(x => holdings.filter(y => y.t === x.t).length === 1)
    const r = await recordOperation(store, { type: 'sell', ticker: one.t, price: '10', qty: String(one.sh), date: '2026-01-02' }, {
      holdings, ops: (await store.listOperations()).data, today: '2026-12-15', uid: 'test-2',
    })
    expect(r.ok).toBe(true)
    expect(r.effect.kind).toBe('close')
    expect(r.effect.prev.id).toBe(one.id)
    expect(recordNotice(r)).toMatchObject({ key: 'pf.toast.soldAll', close: true })
  })
  it('datos inválidos: no guarda y devuelve los campos', async () => {
    const store = createDemoInvestStore()
    const before = (await store.listOperations()).data.length
    const r = await recordOperation(store, { type: 'dividend', ticker: 'VOO', amount: '', date: '2026-01-02' }, { today: '2026-12-15', uid: 'x' })
    expect(r).toMatchObject({ ok: false, error: 'invalid', fields: { amount: 'amount_required' } })
    expect((await store.listOperations()).data.length).toBe(before)
  })
  it('avisos: varios lotes y posición sin ajustar van como error; lo demás, "Operación guardada"', () => {
    expect(recordNotice({ ok: true, op: { ticker: 'A' }, effect: { kind: 'lots', count: 2 } })).toMatchObject({ key: 'pf.toast.lots', tone: 'error' })
    expect(recordNotice({ ok: true, op: { ticker: 'A' }, effect: { kind: 'update' }, effectFailed: true })).toMatchObject({ key: 'pf.toast.effectFailed', tone: 'error' })
    expect(recordNotice({ ok: true, op: { ticker: 'A' }, effect: { kind: 'none' } })).toMatchObject({ key: 'pf.toast.opSaved', tone: 'ok' })
  })
  it('Portafolio guarda por el mismo camino', () => {
    expect(read('./usePortfolioBook.js')).toContain('await recordOperation(store, form,')
  })
})

describe('ficha del activo: la hoja de Portafolio con el interruptor', () => {
  it('prellenada con el símbolo, el precio, el tipo del activo y el RSI; compra por defecto', () => {
    expect(assetTradePrefill({ ticker: 'VOO', price: 512.345, assetType: 'ETF', rsi: 61.7, hasDeposits: true }))
      .toEqual({ type: 'buy', ticker: 'VOO', assetType: 'ETF', price: '512.35', rsi: '62', cash: true })
    expect(assetTradePrefill({ ticker: 'DOGE-USD', price: 0.123456789, assetType: 'Crypto', rsi: null }))
      .toMatchObject({ price: '0.123457', rsi: '', cash: false })
    expect(assetTradePrefill({ ticker: 'X', price: null, assetType: null, rsi: undefined, type: 'sell' }))
      .toMatchObject({ type: 'sell', price: '', assetType: 'Stock', rsi: '' })
  })
  it('moneda de la operación: la del efectivo en depósitos y retiros', () => {
    expect(opCurrency({ type: 'deposit', currency: 'CLP' }, 'USD')).toBe('CLP')
    expect(opCurrency({ type: 'withdrawal', currency: 'XXX' }, 'CLP')).toBe('USD')
    expect(opCurrency({ type: 'buy', currency: 'CLP' }, 'USD')).toBe('USD')
  })
  it('cableado: la hoja vieja solo sin el interruptor; la pregunta de cerrar se mantiene', () => {
    const src = read('../Asset.jsx')
    expect(src).toContain('const [v3] = useState(investV3Here)')
    expect(src).toContain("onClick={v3 ? () => openTradeV3('buy') : () => { setCloseAsk(false); setSheet('trade') }}")
    expect(src).toContain("<TradeSheet open={!v3 && sheet === 'trade'}")
    expect(src).toContain('await recordOperation(store, form,')
    expect(src).toContain('lockTicker')
    expect(src).toMatch(/ConfirmSheet open=\{!!closeLot\}/)
    // La hoja corta sigue existiendo mientras el interruptor pueda estar apagado.
    expect(read('../asset/Sheets.jsx')).toContain('export function TradeSheet(')
  })
})
