// @ts-check
// src/utils/installments.js — compras con tarjeta de crédito en cuotas
// (benchmark 18-dic-2026, Finanzas P14; Fase 2, punto 2.3). Lógica PURA, solo
// para chunks diferidos (alta rápida, detalle del movimiento, Deudas).
//
// Una compra en N cuotas se guarda como N gastos, uno por período: cada cuota
// es un gasto normal con su fecha, así el Disponible (monthLeft /
// availableBreakdown), los presupuestos, Cierre del mes y Movimientos de cada
// mes cuentan solo la cuota de ese mes, sin tocar ninguna cuenta existente.
// Cada fila lleva `inst: { plan, n, of, free }`:
//   plan  id de la compra (igual en las N filas)
//   n/of  "Cuota n de of"
//   free  true = sin intereses
// Las fechas siguen al período elegido (utils/period.js): la cuota k cae en el
// período k posterior al de la compra, el mismo día dentro del período (o el
// último, si el período es más corto). En quincena se cuenta por mes entero.
//
// Editar o borrar la compra cambia la cuota tocada y las que faltan (fecha
// posterior a hoy); las cuotas ya pasadas quedan como están.
import { periodFor, periodOf, getPeriodPrefs } from './period.js'
import { addDays, addMonthsYM, diffDays } from './recurring.js'

export const CUOTAS_QUICK = [3, 6, 12]
export const CUOTAS_MIN = 2
export const CUOTAS_MAX = 48

/** @param {any} v */
const posInt = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0 }

/** Cantidad de cuotas válida (2 a 48) o 0. @param {any} v */
export function cuotasCount(v) {
  const n = posInt(v)
  return n >= CUOTAS_MIN && n <= CUOTAS_MAX && String(v).trim() !== '' ? n : 0
}

/** ¿Es una cuota de una compra en cuotas? @param {any} r */
export const isInstallment = (r) => !!r && !!r.inst && typeof r.inst.plan === 'string' && r.inst.plan !== ''
  && posInt(r.inst.n) > 0 && posInt(r.inst.of) >= posInt(r.inst.n)

/**
 * Fechas de las cuotas: la primera es `start`; la k-ésima, el mismo día del
 * período k posterior (acotado al último día del período).
 * @param {string} start 'AAAA-MM-DD' @param {number} n
 * @param {import('./period.js').PeriodPrefs} [prefs]
 */
export function installmentDates(start, n, prefs = getPeriodPrefs()) {
  const p0 = periodFor(start, undefined, { prefs, scope: 'month' })
  const offset = diffDays(p0.start, start)
  const out = []
  for (let k = 0; k < n; k++) {
    if (k === 0) { out.push(start); continue }
    const p = periodOf(addMonthsYM(p0.key, k), { prefs, scope: 'month' })
    const d = addDays(p.start, offset)
    out.push(d > p.end ? p.end : d)
  }
  return out
}

/**
 * Reparte `total` en `n` montos iguales redondeados a `decimals`; la última
 * cuota absorbe la diferencia, así la suma es exactamente el total.
 * @param {number} total @param {number} n @param {number} [decimals]
 */
export function splitAmount(total, n, decimals = 2) {
  const f = 10 ** Math.max(0, decimals)
  const cents = Math.round((Number(total) || 0) * f)
  const each = Math.floor(cents / n)
  const out = Array.from({ length: n }, () => each)
  out[n - 1] = cents - each * (n - 1)
  return out.map(c => c / f)
}

/**
 * Las N filas de una compra en cuotas (sin id: las crea quien guarda).
 * `base` = los campos del gasto (descripción, categoría, método, notas…).
 * `fx` (opcional) = { origTotal, currency, rate, source, at, origDecimals }:
 * la compra se anotó en otra moneda (utils/fx.js); cada cuota guarda su parte.
 * @param {any} base
 * @param {{ count: number, total: number, start: string, planId: string, free?: boolean, decimals?: number,
 *   prefs?: import('./period.js').PeriodPrefs,
 *   fx?: { origTotal: number, currency: string, rate: number, source?: string, at?: number | null, origDecimals?: number } | null }} o
 */
export function buildInstallmentRows(base, { count, total, start, planId, free = true, decimals = 2, prefs, fx = null }) {
  const n = cuotasCount(count)
  if (!n || !(Number(total) > 0)) return []
  const dates = installmentDates(start, n, prefs)
  const amounts = splitAmount(total, n, decimals)
  const origs = fx ? splitAmount(fx.origTotal, n, fx.origDecimals ?? 2) : null
  return dates.map((date, i) => ({
    ...base,
    amount: amounts[i],
    date,
    inst: { plan: planId, n: i + 1, of: n, free: !!free },
    ...(fx && origs ? {
      origAmount: origs[i], origCurrency: fx.currency, fxRate: Number(fx.rate),
      fxSource: fx.source || 'manual', fxAt: Number(fx.at) || null,
    } : {}),
  }))
}

/** Las cuotas de la misma compra (incluida `rec`), por número. @param {any[]} expenses @param {any} rec */
export function planRows(expenses, rec) {
  if (!isInstallment(rec)) return []
  return (expenses || []).filter(r => isInstallment(r) && r.inst.plan === rec.inst.plan)
    .sort((a, b) => a.inst.n - b.inst.n)
}

/** Las cuotas de la compra que faltan (fecha posterior a hoy), sin `rec`. @param {any[]} expenses @param {any} rec @param {string} today */
export function futureSiblings(expenses, rec, today) {
  return planRows(expenses, rec).filter(r => r.id !== rec.id && String(r.date).slice(0, 10) > today)
}

// Campos que, al editar una cuota, pasan a las que faltan. La fecha no: mover
// una cuota no corre las demás.
const SHARED = ['description', 'category', 'subcategory', 'method', 'type', 'notes', 'project',
  'amount', 'origAmount', 'origCurrency', 'fxRate', 'fxSource', 'fxAt']

/**
 * Las cuotas que faltan, con los cambios que la persona hizo en `after`
 * (la cuota editada, que guarda quien llama). Solo cambia lo que cambió.
 * @param {any[]} expenses @param {any} before @param {any} after @param {string} today
 */
export function siblingUpdates(expenses, before, after, today) {
  if (!isInstallment(before)) return []
  const changed = SHARED.filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
  if (!changed.length) return []
  return futureSiblings(expenses, before, today).map(r => {
    const next = { ...r }
    for (const k of changed) {
      if (after[k] === undefined) delete next[k]
      else next[k] = after[k]
    }
    return next
  })
}

/**
 * Compras en cuotas con algo por pagar (alguna cuota con fecha posterior a
 * hoy), ordenadas por la próxima cuota.
 * @param {any[]} expenses @param {string} today
 */
export function openPlans(expenses, today) {
  /** @type {Map<string, any[]>} */
  const by = new Map()
  for (const r of expenses || []) {
    if (!isInstallment(r)) continue
    const list = by.get(r.inst.plan) || []
    list.push(r)
    by.set(r.inst.plan, list)
  }
  const out = []
  for (const [plan, rows] of by) {
    rows.sort((a, b) => a.inst.n - b.inst.n)
    const left = rows.filter(r => String(r.date).slice(0, 10) > today)
    if (!left.length) continue
    const first = rows[0]
    const sum = (/** @type {any[]} */ l) => Math.round(l.reduce((s, r) => s + (Number(r.amount) || 0), 0) * 100) / 100
    out.push({
      plan,
      name: first.description || '',
      category: first.category || '',
      method: first.method || '',
      of: first.inst.of,
      free: !!first.inst.free,
      // Del resumen de la tarjeta no se sabe si tiene intereses: sin etiqueta.
      freeKnown: typeof first.inst.free === 'boolean',
      total: sum(rows),
      leftCount: left.length,
      leftAmount: sum(left),
      next: left[0],
      last: rows[rows.length - 1],
    })
  }
  return out.sort((a, b) => String(a.next.date).localeCompare(String(b.next.date)))
}

/** Suma de lo que falta pagar en todas las compras abiertas. @param {ReturnType<typeof openPlans>} plans */
export const plansLeftTotal = (plans) => Math.round(plans.reduce((s, p) => s + p.leftAmount, 0) * 100) / 100
