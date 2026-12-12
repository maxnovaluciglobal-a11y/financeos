// src/utils/investAnnual.js — rendimiento anual real del dinero que pusiste
// (Inversiones › Resumen, 12-dic-2026). Lógica pura, sin textos.
//
// "Ganancia ÷ Depositado" iguala un aporte de hace tres años con uno de la
// semana pasada. El rendimiento anual ponderado por dinero (la TIR de los
// aportes, lo que una hoja de cálculo llama XIRR) cuenta CUÁNDO entró cada
// peso: es la tasa anual que, aplicada a cada aporte desde su fecha, da el
// valor de hoy.
//
// Los aportes son exactamente los que suma el libro (investLedger.book /
// investCash.cashBook) en `contributed`: depósitos, menos retiros, más compras
// y menos ventas que no pasaron por el efectivo. Los dividendos no son aportes:
// son rendimiento (quedan en el efectivo o en las unidades y están en el valor).
//
// Cuándo NO se calcula (null, con el motivo):
//  · 'incomplete' el libro no está completo (montos sin tipo de cambio).
//  · 'opening'    hay posiciones cargadas a su costo sin operaciones: no
//                 tienen fecha, así que no se sabe cuándo entró ese dinero.
//  · 'none'       no hay aportes con fecha, o el valor de hoy no es positivo.
//  · 'short'      el primer aporte tiene menos de un año. Anualizar un período
//                 corto exagera (un +5 % en dos meses se leería como +34 % al
//                 año); los estándares de la industria (GIPS) tampoco anualizan
//                 menos de un año.
//  · 'mismatch'   la suma de los aportes con fecha no coincide con la del
//                 libro (no debería pasar: es una red de seguridad).
//  · 'nosolve'    la ecuación no tiene una solución en el rango razonable.
import { byDateThenId, flowUsd, hasDeposits, opCcy, usesCash } from './investLedger.js'

const EPS = 0.005
const DAY = 86400000
export const MIN_DAYS = 365
const DATE_RE = /^\d{4}-\d{2}-\d{2}/

const dayOf = (d) => {
  if (!DATE_RE.test(String(d || ''))) return null
  const ms = Date.parse(String(d).slice(0, 10) + 'T00:00:00Z')
  return Number.isFinite(ms) ? ms : null
}

/**
 * Aportes con fecha, en US$, con las mismas reglas que el libro.
 * → { flows: [{ date, usd }], excluded } (usd > 0 entra, < 0 sale)
 */
export function contributionFlows(ops, { ccyOf, toUsd }) {
  const list = (ops || []).slice().sort(byDateThenId)
  const legacy = hasDeposits(list)
  const flows = []
  let excluded = 0
  for (const t of list) {
    const contrib = t.type === 'deposit' || t.type === 'withdrawal' ||
      ((t.type === 'buy' || t.type === 'sell') && !usesCash(t, legacy))
    if (!contrib) continue
    const usd = flowUsd(t, opCcy(t, ccyOf), toUsd)
    if (usd == null) { excluded++; continue }
    const sign = t.type === 'deposit' || t.type === 'buy' ? 1 : -1
    flows.push({ date: String(t.date || '').slice(0, 10), usd: sign * usd })
  }
  return { flows, excluded }
}

/**
 * TIR anual de flujos con fecha (convención del inversor: lo que pone es
 * negativo, lo que recibe o vale al final es positivo).
 * cashflows: [{ ms, amount }]. → tasa anual (0,08 = 8 %) o null.
 * Bisección sobre (−99,99 %, +1000 %): siempre converge si hay cambio de signo
 * y no depende de un punto de partida (Newton puede escaparse).
 */
export function xirr(cashflows) {
  const cf = (cashflows || []).filter(c => Number.isFinite(c.ms) && Number.isFinite(c.amount) && Math.abs(c.amount) > 1e-9)
  if (cf.length < 2) return null
  if (!cf.some(c => c.amount < 0) || !cf.some(c => c.amount > 0)) return null
  const t0 = Math.min(...cf.map(c => c.ms))
  const npv = (r) => cf.reduce((a, c) => a + c.amount / Math.pow(1 + r, (c.ms - t0) / (365 * DAY)), 0)
  let lo = -0.9999, hi = 10
  let flo = npv(lo), fhi = npv(hi)
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    const fm = npv(mid)
    if (!Number.isFinite(fm)) return null
    if (Math.abs(fm) < 1e-7 || hi - lo < 1e-10) return mid
    if (flo * fm < 0) { hi = mid; fhi = fm } else { lo = mid; flo = fm }
  }
  return (lo + hi) / 2
}

/**
 * Rendimiento anual del dinero que pusiste.
 * ledger: book()/cashBook() (usa complete, opening, contributed, value).
 * → { ok: true, rate, since, days } | { ok: false, reason, since? }
 */
export function annualReturn({ ops, ledger, ccyOf, toUsd, now = Date.now(), minDays = MIN_DAYS } = {}) {
  if (!ledger || !ledger.complete) return { ok: false, reason: 'incomplete' }
  if (ledger.opening > EPS || ledger.openingCount > 0) return { ok: false, reason: 'opening' }
  const { flows, excluded } = contributionFlows(ops, { ccyOf, toUsd })
  if (excluded) return { ok: false, reason: 'incomplete' }
  const dated = flows.map(f => ({ ...f, ms: dayOf(f.date) }))
  if (!dated.length || dated.some(f => f.ms == null) || !(ledger.value > EPS)) return { ok: false, reason: 'none' }
  const sum = dated.reduce((a, f) => a + f.usd, 0)
  if (Math.abs(sum - ledger.contributed) > Math.max(0.01, Math.abs(ledger.contributed) * 1e-6)) return { ok: false, reason: 'mismatch' }
  const first = Math.min(...dated.map(f => f.ms))
  const since = new Date(first).toISOString().slice(0, 10)
  const days = Math.floor((now - first) / DAY)
  if (days < minDays) return { ok: false, reason: 'short', since, days }
  const rate = xirr([...dated.map(f => ({ ms: f.ms, amount: -f.usd })), { ms: now, amount: ledger.value }])
  if (rate == null) return { ok: false, reason: 'nosolve', since }
  return { ok: true, rate, since, days }
}
