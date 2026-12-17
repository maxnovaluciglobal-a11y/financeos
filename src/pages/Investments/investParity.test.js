// Una cifra, un nombre (decisión de Walter, 17-dic-2026, D-01 / F-05 / P-03 /
// I-01 / I-02): con los mismos datos, el "Total en inversiones" (posiciones +
// efectivo en el bróker) es el MISMO número en el Inicio, Resumen, Portafolio y
// Patrimonio; "Ganancia total" y "Hoy" son una cifra cada una; "Para invertir"
// es el mismo número en Resumen y en Planificar. Y sin stop ni límite elegidos
// nada se rompe ni se supone un valor.
import { describe, it, expect, vi } from 'vitest'
import './i18n/investStrings.js'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { es } from '../../i18n/withSections.js'

vi.mock('../../i18n/useT.js', () => {
  const fill = (s, p = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => (k in p ? p[k] : `{${k}}`))
  const useT = () => ({ t: (k, p) => (k in es ? fill(es[k], p) : k), lang: 'es' })
  return { useT, useTFor: useT }
})

const { default: Hoy } = await import('./hoy/Hoy.jsx')
const { default: Positions } = await import('./portfolio/Positions.jsx')
const { planHeroData } = await import('./planificar/PlanHero.jsx')
const { ptFor } = await import('./portfolio/text.js')
const { makeFmt } = await import('./portfolio/format.js')
const { AppContext } = await import('../../context/AppContext.jsx')
const demo = await import('../../demo/demoInvestHoy.js')
const { historySymbol } = await import('../../utils/investHoy.js')
const { positionRows, riskSummary } = await import('../../utils/investPositions.js')
const { accountFigures, investFigures, snapshotFigures } = await import('../../utils/investAccount.js')
const { cashBook } = await import('../../utils/investCash.js')
const { portfolioTotals, currencyOf, toUsd } = await import('../../utils/investValuation.js')
const { investValueForUser, snapshotTotal, snapshotGain } = await import('../../utils/investNetWorth.js')
const { shortcutView } = await import('../../components/invest/InvestShortcut.jsx')
const { RULE_DEFAULTS, readRiskRule, validateRiskRule } = await import('../../core/investData.js')
const { computeSizing, positionConcentration, planRisk } = await import('../../utils/investPlan.js')

const NOW = Date.parse('2026-12-17T15:00:00Z')
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const holdings = demo.demoHoldings()
const quotes = demo.demoQuotes()
const ops = demo.demoOperations(NOW)
const money = (v) => `US$${v.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function hoyData(over = {}) {
  const market = demo.demoMarket()
  return {
    phase: 'ready', error: null, holdings, quotes, quotesFailed: false,
    rates: {}, latam: null, stopColumn: true, watch: demo.DEMO_WATCH, capital: demo.DEMO_CAPITAL, rule: RULE_DEFAULTS,
    ops, opsMissing: false, at: NOW, sample: true,
    market: { phase: 'ready', ...market }, sparks: Object.fromEntries(market.items.map(it => [it.sym, it.spark])),
    historyOf: (sym, r = '1y') => demo.demoHistory(sym, r), historySymbol, pendingHistory: 0,
    reload: () => {}, retryHistory: () => {},
    ...over,
  }
}
function renderHoy(d = hoyData()) {
  const ctx = { settings: { currency: 'USD', language: 'es' }, expenses: [], showToast: () => {} }
  return renderToStaticMarkup(h(AppContext.Provider, { value: ctx }, h(Hoy, { demo: true, onOpen: () => {}, onTab: () => {}, useData: () => d, view: 'completa' })))
}
function renderPositions(figures, rule = { risk: 1, limit: null }) {
  const { t } = ptFor('es')
  const pb = {
    phase: 'ready', holdings, ops, opsState: 'ready', capital: null, rule,
    market: { phase: 'ready', quotes, latam: null, ars: null, at: 1 }, rates: { rates: {}, ars: null }, arsKind: 'MEP',
    positions: positionRows(holdings, quotes, {}, { limit: rule.limit }), columns: { stop: true, fx: true }, demo: false,
    reload() {}, setArsKind() {}, setCapital: async () => ({ ok: true }),
  }
  const fmt = makeFmt({ disp: { ccy: 'USD', rate: 1 }, currency: 'USD', language: 'es' })
  const actions = new Proxy({ dispCcy: 'USD' }, { get: (o, k) => (k in o ? o[k] : () => {}) })
  return renderToStaticMarkup(h(Positions, { pb, fmt, disp: { ccy: 'USD', rate: 1 }, demo: false, t, actions, targets: null, view: 'esencial', figures }))
}
const heroValue = (html) => (text(html).match(/Total en inversiones (?:Cifras en USD )?(US\$[\d.]+,\d\d)/) || [])[1]

describe('Total en inversiones: la misma cifra en todas las pantallas', () => {
  const F = accountFigures({ holdings, quotes, rates: {}, ops })
  it('las cifras comunes: posiciones + efectivo en el bróker = total', () => {
    expect(F.withCash).toBe(true)
    expect(F.cashUsd).toBeGreaterThan(0)
    expect(F.positionsUsd + F.cashUsd).toBeCloseTo(F.totalUsd, 6)
    // Resumen calcula su libro aparte (cashBook + portfolioTotals): mismo resultado.
    const ccyOf = (tk) => currencyOf(tk, quotes[tk]?.currency)
    const T = portfolioTotals(holdings, tk => quotes[tk] || null, ccyOf, {})
    const B = cashBook(ops, holdings, { ccyOf, priceOf: (tk) => quotes[tk]?.price ?? null, toUsd: (v, c) => toUsd(v, c, {}) })
    expect(investFigures({ ledger: B, totals: T }).totalUsd).toBeCloseTo(F.totalUsd, 6)
  })
  it('Resumen y Portafolio muestran el mismo número con el mismo nombre', () => {
    const hoy = heroValue(renderHoy())
    const port = heroValue(renderPositions(F))
    expect(hoy).toBe(money(F.totalUsd))
    expect(port).toBe(hoy)
  })
  it('el Inicio (foto del dispositivo) y Patrimonio dan el mismo total, con el efectivo como línea propia', () => {
    const snap = { v: 1, status: 'ok', valueUsd: F.positionsUsd, dayUsd: F.dayUsd, dayPct: F.dayPct, ...snapshotFigures({ holdings, quotes, rates: {}, ops }) }
    const inicio = shortcutView({ phase: 'ready', snapshot: snap })
    expect(inicio.kind).toBe('value')
    expect(inicio.scope).toBe('account')
    expect(inicio.value).toBeCloseTo(F.totalUsd, 2)
    const nw = investValueForUser(snap, { currency: 'USD' }, () => null)
    expect(nw.usd).toBeCloseTo(F.totalUsd, 2)
    expect(nw.cashUsd).toBeCloseTo(F.cashUsd, 2)
    expect(nw.positionsUsd).toBeCloseTo(F.positionsUsd, 2)
    expect(snapshotTotal(snap).usd).toBe(inicio.value)
    // Ganancia total: la misma de Resumen (frente a lo depositado), no el resultado de las posiciones.
    expect(snapshotGain(snap).usd).toBeCloseTo(F.gainUsd, 2)
  })
  it('sin libro de operaciones: solo posiciones, y cada pantalla lo dice', () => {
    const P = accountFigures({ holdings, quotes, rates: {}, ops: null, opsMissing: true })
    expect(P.withCash).toBe(false)
    expect(P.cashUsd).toBe(0)
    expect(P.totalUsd).toBeCloseTo(F.positionsUsd, 6)
    expect(text(renderPositions(P))).toContain(es['pf.hero.onlyPositions'] || 'Solo posiciones')
    const snap = { v: 1, status: 'ok', valueUsd: P.positionsUsd, ...snapshotFigures({ holdings, quotes, rates: {}, ops: null }) }
    expect(investValueForUser(snap, { currency: 'USD' }, () => null).scope).toBe('positions')
  })
})

describe('vocabulario: Ganancia total, Hoy y Para invertir', () => {
  const F = accountFigures({ holdings, quotes, rates: {}, ops })
  it('Resumen y Portafolio dicen "Ganancia total" con la misma cifra; ya no "Resultado (si vendieras hoy)" ni "Rendimiento"', () => {
    const hoy = text(renderHoy())
    const port = text(renderPositions(F))
    for (const out of [hoy, port]) {
      expect(out).toContain('Ganancia total')
      expect(out).not.toMatch(/Resultado \(si vendieras hoy\)|Rendimiento /)
    }
    const g = money(F.gainUsd).replace('US$', '')
    expect(hoy).toContain(g)
    expect(port).toContain(g)
  })
  it('"Para invertir": la misma cifra en Resumen y en Planificar', () => {
    const plan = planHeroData({ capital: 50000, invested: 1, figures: F })
    expect(plan.total).toBeCloseTo(F.toInvestUsd, 6)
    expect(text(renderHoy())).toContain(`${money(F.toInvestUsd)} para invertir`)
  })
})

describe('sin valores por defecto: stop y límite vacíos no rompen nada', () => {
  it('la regla sin límite por posición se lee, se guarda y se muestra como "elige tu límite"', () => {
    expect(RULE_DEFAULTS.limit).toBeNull()
    expect(readRiskRule({ user_metadata: { invest_risk_rule: { risk: 1, limit: 30 } } }).limit).toBe(30) // lo guardado se respeta
    expect(validateRiskRule({ risk: 1, limit: '' }).ok).toBe(true)
    expect(text(renderHoy())).toContain('elige tu límite')
    expect(text(renderPositions(accountFigures({ holdings, quotes, rates: {}, ops })))).toContain('Elige tu límite por posición')
  })
  it('aviso de concentración, riesgo y tramos con límite y stop vacíos', () => {
    const rows = positionRows(holdings, quotes, {}, { limit: null })
    expect(rows.rows.every(r => r.overLimit === false)).toBe(true)
    const rs = riskSummary(rows, 0)
    expect(rs.limit).toBeNull()
    expect(rs.top.overLimit).toBe(false)
    expect(positionConcentration(100, 10, { held: 0, total: 100 }, null)).toBeNull()
    expect(computeSizing({ capital: 1000, riskPct: 1, entry: 10 }).error).toBe('no-stop')
    expect(computeSizing({ capital: 1000, entry: 10, stop: 9 }).error).toBe('no-risk')
    expect(computeSizing({ capital: 1000, riskPct: 1, entry: 10, stop: 9, positions: { held: 0, total: 100 } }).concentration).toBeNull()
    expect(planRisk({ k: 'trade', t: 'VOO', ccy: 'USD', entry: 100, stop: null, units: 2, cap: 1000, risk: 1 }, 1).noStop).toBe(true)
  })
})

describe('un solo verbo para registrar una operación; la sub-pestaña se llama Operaciones', async () => {
  const L = ['es', 'en', 'pt', 'de']
  const load = async (base) => Object.fromEntries(await Promise.all(L.map(async l => {
    const m = await import(`${base}.${l}.js`)
    return [l, m[l] || m.default]
  })))
  const pf = await load('./portfolio/text')
  const asset = await load('./asset/strings')
  const inv = await load('./i18n/strings')
  const plan = await load('./planificar/strings')
  const VERB = { es: 'Registrar operación', en: 'Record trade', pt: 'Registrar operação', de: 'Transaktion erfassen' }
  const TAB = { es: 'Operaciones', en: 'Trades', pt: 'Operações', de: 'Transaktionen' }
  it('botones, hojas y estados vacíos con el mismo verbo, en los 4 idiomas', () => {
    for (const l of L) {
      for (const v of [pf[l]['pf.add.trade'], pf[l]['pf.trade.title'], pf[l]['pf.mov.record'], asset[l]['asset.act.trade'], inv[l]['invest.hero.sum.trade'], plan[l]['plan.calc.add']]) expect(v, l).toBe(VERB[l])
      expect(asset[l]['asset.trade.title'], l).toContain(VERB[l])
      expect(inv[l]['invest.port.manageHere'], l).toMatch(new RegExp(VERB[l].split(' ')[0]))
    }
  })
  it('la sub-pestaña cambia de nombre, no de clave ni de id', () => {
    for (const l of L) {
      expect(pf[l]['pf.tab.movimientos'], l).toBe(TAB[l])
      for (const k of ['pf.toast.seeMov', 'pf.trade.sub', 'pf.div.got.note']) expect(pf[l][k], `${l}:${k}`).toContain(TAB[l])
      expect(Object.values(pf[l]).join(' '), l).not.toMatch(/\bMovimientos\b|\bMovimentos\b|\bBewegungen\b|\bActivity\b/)
    }
  })
})

describe('ganancia por posición con el mismo vocabulario (17-dic-2026)', () => {
  it('las filas y la ficha dicen "Ganancia", no "Resultado", en los 4 idiomas', async () => {
    const inv = {}, asset = {}
    for (const l of ['es', 'en', 'pt', 'de']) {
      inv[l] = (await import(`./i18n/strings.${l}.js`)).default
      asset[l] = (await import(`./asset/strings.${l}.js`)).default
    }
    for (const l of ['es', 'en', 'pt', 'de']) {
      // La palabra de "Ganancia total" (Ganancia, Gain, Ganho, Gewinn), sin un tercer concepto.
      const word = { es: 'ganancia', en: 'gain', pt: 'ganho', de: 'gewinn' }[l]
      expect(inv[l]['invest.gain.total'].toLowerCase()).toContain(word)
      for (const v of [inv[l]['invest.hoy.top.result'], inv[l]['invest.detail.pl'], asset[l]['asset.mine.pl']]) {
        expect(v.toLowerCase(), `${l}: ${v}`).toContain(word)
        expect(v, l).not.toMatch(/Resultado|Result\b|Ergebnis|Return/)
      }
      // Los −8 % que ya no se aplican no quedan como textos sueltos.
      expect(Object.values(inv[l]).join(' ')).not.toMatch(/[−-]8 ?%/)
      expect(Object.values(asset[l]).join(' ')).not.toMatch(/[−-]8 ?%/)
    }
  })
})
