// @ts-check
// src/pages/Budgets/buckets/bucketsModel.js — el presupuesto en tres partes
// (benchmark de mercado 18-dic-2026, Finanzas P4; Fase 2, punto 2.4):
//
//   Ingreso − Fijos − No mensuales = Flexible disponible
//
//  · Fijos: lo que trae Pagos fijos en el período (pagado + por pagar). No se
//    carga acá: sale del plan (utils/recurring.js) y de monthLeft.
//  · No mensuales: gastos anuales o irregulares (seguro, matrícula, impuestos)
//    guardados en settings.nonMonthly como { id, name, amount (al año),
//    months (1–12, meses en que vence) }. Cada mes se aparta la parte que
//    falta hasta el próximo vencimiento con el mecanismo de siempre (Apartar,
//    utils/setAside.js, dest 'reserve'): el Disponible ya lo descuenta. Al
//    pagarlo, "usar lo apartado" lo devuelve (apartado negativo).
//  · Flexible: los presupuestos por categoría de siempre.
//
// Paridad con el Disponible (utils/availableBreakdown.js, la cifra del
// Inicio): flexLeft + toSetAside === breakdown.total. Es decir, lo que queda
// para lo flexible es el Disponible menos lo que falta apartar este mes.
// bucketsModel.test.js lo vigila con las personas del demo.
import { roundCents } from '../../../utils/monthFigures.js'
import { monthSetAsides } from '../../../utils/setAside.js'
import { periodOf, dateInPeriod } from '../../../utils/period.js'
import { addMonthsYM } from '../../../utils/recurring.js'

export const MAX_NON_MONTHLY = 40
const num = (/** @type {any} */ v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

/** @typedef {{ id: string, name: string, amount: number, months: number[] }} NonMonthlyItem */

/**
 * Ítems válidos de settings.nonMonthly (lo demás se ignora sin romper).
 * @param {any} settings @returns {NonMonthlyItem[]}
 */
export function nonMonthlyItems(settings) {
  const list = Array.isArray(settings?.nonMonthly) ? settings.nonMonthly : []
  const out = []
  for (const it of list) {
    if (!it || it.id == null) continue
    const amount = roundCents(num(it.amount))
    const months = [...new Set((Array.isArray(it.months) ? it.months : []).map(m => Math.trunc(num(m))).filter(m => m >= 1 && m <= 12))].sort((a, b) => a - b)
    if (!(amount > 0) || months.length === 0) continue
    out.push({ id: String(it.id), name: String(it.name || '').trim(), amount, months })
  }
  return out.slice(0, MAX_NON_MONTHLY)
}

/**
 * Ítem listo para guardar desde el formulario. null si falta algo.
 * @param {{ id?: any, name?: any, amount?: any, months?: any[] }} draft
 * @param {() => string} [makeId]
 */
export function buildNonMonthly(draft, makeId = () => `nm-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`) {
  const name = String(draft?.name || '').trim().slice(0, 60)
  const amount = roundCents(num(String(draft?.amount ?? '').replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')))
  const months = [...new Set((draft?.months || []).map(m => Math.trunc(num(m))).filter(m => m >= 1 && m <= 12))].sort((a, b) => a - b)
  if (!name || !(amount > 0) || months.length === 0) return null
  return { id: draft?.id != null ? String(draft.id) : makeId(), name, amount, months }
}

/** Mes de vencimiento siguiente (incluido `key`) y el anterior. @param {number[]} months @param {string} key */
export function dueWindow(months, key) {
  const y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7))
  const next = months.find(d => d >= m)
  const dueKey = next != null ? `${y}-${String(next).padStart(2, '0')}` : `${y + 1}-${String(months[0]).padStart(2, '0')}`
  const dy = Number(dueKey.slice(0, 4)), dm = Number(dueKey.slice(5, 7))
  const before = [...months].reverse().find(d => d < dm)
  const prevDueKey = before != null ? `${dy}-${String(before).padStart(2, '0')}` : `${dy - 1}-${String(months[months.length - 1]).padStart(2, '0')}`
  const monthsLeft = (dy * 12 + dm) - (y * 12 + m) + 1
  return { dueKey, prevDueKey, monthsLeft }
}

/**
 * Estado de un ítem en el mes `key`.
 * `month` = el mes de las cuotas (scope 'month' de utils/period.js: con
 * quincena es el mes entero); `live` = el período del Disponible.
 * @param {NonMonthlyItem} item @param {any[]} setAsides
 * @param {{ key: string, live: any, prefs?: any }} ctx
 */
export function reserveStatus(item, setAsides, { key, live, prefs }) {
  const perDue = roundCents(item.amount / item.months.length)
  const { dueKey, prevDueKey, monthsLeft } = dueWindow(item.months, key)
  const monthPer = periodOf(key, { prefs, scope: 'month' })
  const cycleStart = periodOf(addMonthsYM(prevDueKey, 1), { prefs, scope: 'month' }).start
  const cycleEnd = periodOf(dueKey, { prefs, scope: 'month' }).end
  const own = (setAsides || []).filter(r => r && r.dest === 'reserve' && String(r.reserveId) === item.id && typeof r.date === 'string')
  let before = 0, thisMonth = 0, saved = 0, released = 0
  for (const r of own) {
    const d = r.date.slice(0, 10)
    if (d < cycleStart || d > cycleEnd) continue
    const a = num(r.amount)
    if (a < 0) { released += -a; continue }
    saved += a
    if (d < monthPer.start) before += a
    else if (d <= monthPer.end) thisMonth += a
  }
  const thisPeriod = monthSetAsides(own, key, { range: live }).reserve
  const paid = released > 0
  const share = paid ? 0 : roundCents(Math.max(0, perDue - before) / monthsLeft)
  const toSetAside = paid ? 0 : roundCents(Math.max(0, share - thisMonth))
  const tone = paid || saved >= perDue ? 'ok' : toSetAside > 0 ? 'warn' : 'ok'
  return {
    item, perDue, dueKey, monthsLeft, share, toSetAside,
    saved: roundCents(saved), released: roundCents(released), net: roundCents(saved - released),
    thisPeriod, paid, dueNow: monthsLeft === 1, full: saved >= perDue,
    state: paid ? 'paid' : saved >= perDue ? 'full' : toSetAside > 0 ? 'toSetAside' : 'onTrack',
    tone,
  }
}

/**
 * Filas de Fijos del período (solo lectura): ocurrencias de gasto del plan,
 * pagadas (con su movimiento en el período) o por pagar (si el período no
 * terminó), sin reglas ni movimientos de inversión.
 * @param {any[] | null} plan @param {any} live @param {string} today 'AAAA-MM-DD'
 */
export function fixedRows(plan, live, today) {
  const out = []
  const seen = new Set()
  const open = live.end >= today
  for (const o of Array.isArray(plan) ? plan : []) {
    if (!o || o.kind !== 'expense' || o.rule?.inv || typeof o.date !== 'string' || !dateInPeriod(o.date, live)) continue
    if (o.status === 'confirmed') {
      const rec = o.record
      if (!rec || rec.inv || rec.kind === 'setAside' || !dateInPeriod(rec.date, live)) continue
      const k = rec.id ?? o.key
      if (seen.has(k)) continue
      seen.add(k)
      out.push({ key: o.key, name: o.rule?.description || '', date: o.date, amount: num(rec.amount), paid: true })
    } else if (o.status === 'pending' && open) {
      out.push({ key: o.key, name: o.rule?.description || '', date: o.date, amount: num(o.amount), paid: false })
    }
  }
  return out
}

/**
 * Las tres partes y la cuenta de arriba.
 * @param {{ breakdown: any, items: NonMonthlyItem[], setAsides: any[], key: string, prefs?: any }} p
 *   `breakdown` = availableBreakdown() del período (la cifra del Inicio).
 */
export function budgetBuckets({ breakdown, items, setAsides, key, prefs }) {
  const f = breakdown.figures
  const live = breakdown.period
  const reserves = (items || []).map(it => reserveStatus(it, setAsides, { key, live, prefs }))
  const income = f.income
  const fixedPaid = f.fixedPaid
  const fixedPending = f.pendingFixed
  const fixed = roundCents(fixedPaid + fixedPending)
  // Lo apartado para no mensuales en el período (incluye lo de ítems ya
  // borrados: sigue apartado) y lo que falta apartar este mes.
  const reserveSetAside = num(f.setAsideReserve)
  const toSetAside = roundCents(reserves.reduce((s, r) => s + r.toSetAside, 0))
  const nonMonthly = roundCents(reserveSetAside + toSetAside)
  const flexibleAvailable = roundCents(income - fixed - nonMonthly)
  const flexSpent = roundCents(f.spent - fixedPaid)
  const otherSetAside = roundCents(f.setAside - reserveSetAside)
  const flexLeft = roundCents(flexibleAvailable - flexSpent - otherSetAside)
  return {
    income, fixed, fixedPaid, fixedPending, fixedCount: f.pendingFixedCount,
    nonMonthly, reserveSetAside, toSetAside, reserves,
    flexibleAvailable, flexSpent, otherSetAside, flexLeft,
    available: breakdown.total, period: live,
  }
}
