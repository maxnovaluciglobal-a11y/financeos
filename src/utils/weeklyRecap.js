// @ts-check
// src/utils/weeklyRecap.js — «Tu semana» (benchmark 18-dic-2026, LatAm P7;
// Fase 2, punto 2.5). Lógica PURA: todo se calcula en el dispositivo con los
// datos de la persona, nada sale del teléfono.
//
// El día del resumen (lunes por defecto, se elige en Ajustes) cubre los 7 días
// que terminan el día anterior, y lo compara con los 7 de antes. La tarjeta del
// Inicio sale ese día y los RECAP_CARD_DAYS − 1 siguientes, hasta que se
// descarta (una por semana: la clave es la fecha del día del resumen). El aviso
// local (opcional, apagado por defecto) sale a las 9:00 del día del resumen
// (core/localAlerts/plan.js).
//
// Qué trae: lo gastado y la diferencia con la semana anterior, las 3 categorías
// con más gasto, el Disponible del período (la misma cuenta del Inicio,
// utils/availableBreakdown.js) y por día, los pagos fijos pendientes de la
// semana que empieza y una nota positiva. Sin movimientos de inversión (`inv`).
import { addDays, monthPlan, parseYMD } from './recurring.js'
import { periodPlan } from './periodPlan.js'
import { currentPeriodKey, periodOf, isCalendarPeriod, periodPrefs } from './period.js'
import { availableBreakdown } from './availableBreakdown.js'
import { periodDaysLeft, perDayAllowance } from './perDay.js'
import { countBudgetsExceeded } from './budgets.js'
import { roundCents } from './monthFigures.js'

export const DEFAULT_RECAP_DAY = 1 // lunes (0 = domingo, como Date#getDay)
export const RECAP_CARD_DAYS = 3
export const RECAP_DISMISS_KEY = 'fos_recap_week'
export const TOP_CATEGORIES = 3

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0')
/** @param {Date | string | number | null | undefined} v */
export function ymd(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)
  const d = v instanceof Date ? v : v == null ? new Date() : new Date(v)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
/** @param {string} s */
const dow = (s) => { const p = parseYMD(s); return p ? new Date(p.y, p.m - 1, p.d).getDay() : 0 }

/**
 * Preferencias (settings.weeklyRecap). Sin dato: tarjeta encendida, lunes,
 * aviso apagado (es opcional).
 * @param {any} settings
 * @returns {{ card: boolean, day: number, notify: boolean }}
 */
export function recapPrefs(settings) {
  const p = (settings && typeof settings.weeklyRecap === 'object' && settings.weeklyRecap) || {}
  const d = Math.trunc(Number(p.day))
  return {
    card: p.card !== false,
    day: Number.isFinite(d) && d >= 0 && d <= 6 ? d : DEFAULT_RECAP_DAY,
    notify: p.notify === true,
  }
}

/**
 * La semana que resume el día del resumen más reciente (hoy incluido).
 * @param {Date | string} now @param {number} [day]
 */
export function recapWeek(now, day = DEFAULT_RECAP_DAY) {
  const today = ymd(now)
  const back = (dow(today) - day + 7) % 7
  const recapDay = /** @type {string} */ (addDays(today, -back))
  return {
    recapDay,
    start: /** @type {string} */ (addDays(recapDay, -7)),
    end: /** @type {string} */ (addDays(recapDay, -1)),
    prevStart: /** @type {string} */ (addDays(recapDay, -14)),
    prevEnd: /** @type {string} */ (addDays(recapDay, -8)),
    // La semana que empieza (pagos fijos que vienen).
    nextEnd: /** @type {string} */ (addDays(recapDay, 6)),
    daysSince: back,
  }
}

/** Próximo día del resumen estrictamente después de hoy (para el aviso). @param {Date | string} now @param {number} [day] */
export function nextRecapDay(now, day = DEFAULT_RECAP_DAY) {
  const today = ymd(now)
  const ahead = ((day - dow(today) + 7) % 7) || 7
  return /** @type {string} */ (addDays(today, ahead))
}

/**
 * ¿Se muestra la tarjeta hoy? Encendida, dentro de los días de la tarjeta y
 * sin descartar esta semana.
 * @param {{ prefs: { card: boolean, day: number }, now: Date | string, dismissed?: string | null }} p
 */
export function recapCardDue({ prefs, now, dismissed = null }) {
  if (!prefs.card) return false
  const w = recapWeek(now, prefs.day)
  return w.daysSince < RECAP_CARD_DAYS && dismissed !== w.recapDay
}

const inRange = (/** @type {any} */ d, /** @type {string} */ a, /** @type {string} */ b) =>
  typeof d === 'string' && d.slice(0, 10) >= a && d.slice(0, 10) <= b

/**
 * @param {{ incomes?: any[], expenses?: any[], setAsides?: any[], recurring?: any[], budgets?: any[],
 *   settings?: any, now?: Date | string }} data
 */
export function weeklyRecap({ incomes = [], expenses = [], setAsides = [], recurring = [], budgets = [], settings = {}, now = new Date() }) {
  const prefs = recapPrefs(settings)
  const today = ymd(now)
  const w = recapWeek(today, prefs.day)
  const own = (expenses || []).filter(e => e && !e.inv)

  let spent = 0, prevSpent = 0
  /** @type {Record<string, number>} */
  const byCat = {}
  const days = new Set()
  for (const e of own) {
    const amt = Number(e.amount) || 0
    if (inRange(e.date, w.start, w.end)) {
      spent += amt
      byCat[e.category || ''] = (byCat[e.category || ''] || 0) + amt
      days.add(String(e.date).slice(0, 10))
    } else if (inRange(e.date, w.prevStart, w.prevEnd)) prevSpent += amt
  }
  for (const r of incomes || []) if (r && !r.inv && inRange(r.date, w.start, w.end)) days.add(String(r.date).slice(0, 10))
  spent = roundCents(spent)
  prevSpent = roundCents(prevSpent)
  const change = prevSpent > 0 ? (spent - prevSpent) / prevSpent : null
  const top = Object.entries(byCat)
    .filter(([, a]) => a > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_CATEGORIES)
    .map(([cat, amount]) => ({ cat, amount: roundCents(amount), share: spent > 0 ? amount / spent : 0 }))

  // Disponible del período en curso: la misma cuenta que la cifra del Inicio.
  const pp = periodPrefs(settings)
  const key = currentPeriodKey(today, pp)
  const per = periodOf(key, { prefs: pp, now: today })
  const rules = Array.isArray(recurring) ? recurring : []
  const plan = isCalendarPeriod(pp)
    ? monthPlan(rules, key, { incomes, expenses, today })
    : periodPlan(rules, key, { incomes, expenses, today, period: per })
  const b = availableBreakdown({ incomes, expenses, setAsides, plan, month: key, today }, per)
  const perDay = perDayAllowance(b.total, periodDaysLeft(key, { now: today, prefs: pp }))
  const left = b.figures.income > 0 || b.figures.expCount > 0
    ? { total: b.total, perDay: perDay ? perDay.perDay : null, days: perDay ? perDay.days : null }
    : null

  // Pagos fijos (de gasto) pendientes de la semana que empieza.
  const months = [...new Set([w.recapDay.slice(0, 7), w.nextEnd.slice(0, 7)])]
  const fixed = months
    .flatMap(ym => monthPlan(rules, ym, { incomes, expenses, today }))
    .filter(o => o.kind === 'expense' && o.status === 'pending' && !o.rule?.inv && !o.rule?.paused && inRange(o.date, w.recapDay, w.nextEnd))
    .sort((a, b2) => a.date.localeCompare(b2.date))
    .map(o => ({ name: String(o.rule?.description || '').trim() || String(o.rule?.category || ''), amount: Number(o.amount) || 0, date: o.date }))
  const fixedTotal = roundCents(fixed.reduce((s, f) => s + f.amount, 0))

  const exceeded = (budgets || []).length
    ? countBudgetsExceeded({ budgets, expenses: own, activeMonth: key, settings })
    : null

  return {
    ...w, spent, prevSpent, change, top, left, fixed, fixedTotal,
    daysLogged: days.size,
    note: positiveNote({ spent, prevSpent, daysLogged: days.size, exceeded, left }),
    hasData: spent > 0 || prevSpent > 0 || days.size > 0,
  }
}

/**
 * Una sola nota positiva, la primera que se cumpla.
 * @param {{ spent: number, prevSpent: number, daysLogged: number, exceeded: number | null, left: any }} p
 * @returns {{ key: string, vars?: any }}
 */
export function positiveNote({ spent, prevSpent, daysLogged, exceeded, left }) {
  if (prevSpent > 0 && spent < prevSpent) return { key: 'less', vars: { pct: (prevSpent - spent) / prevSpent } }
  if (daysLogged >= 4) return { key: 'days', vars: { n: daysLogged } }
  if (exceeded === 0) return { key: 'budgets' }
  if (left && left.perDay > 0) return { key: 'left' }
  return { key: 'habit' }
}
