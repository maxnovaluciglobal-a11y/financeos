// @ts-check
// src/utils/period.js — el período de las cifras del mes (decisión 3 de
// Walter, 18-dic-2026; benchmark Finanzas P5).
//
// La persona elige en Ajustes cómo se cuenta "su mes":
//   'calendar'  Mes calendario (por defecto; igual que siempre).
//   'payday'    Desde el día de cobro: del día N de un mes al día N−1 del
//               siguiente. En meses más cortos que N, empieza el último día.
//   'quincena'  Del 1 al 15 y del 16 al último día del mes.
//
// La app sigue navegando por MESES ('AAAA-MM', settings.activeMonth). Cada
// clave de mes se resuelve a un rango de fechas con periodOf():
//   · calendar: el mes.
//   · payday N: el período que pasa la mayor parte de sus días en ese mes.
//     Con N ≤ 15 empieza en ese mes (5-dic → 4-ene es "diciembre"); con
//     N ≥ 16 empieza el mes anterior (30-nov → 29-dic es "diciembre"). N = 1
//     es exactamente el mes calendario.
//   · quincena: el mes en curso se resuelve a la quincena de hoy; los demás
//     meses (historia, futuro) se ven enteros. Los presupuestos y el Cierre
//     del mes miran el mes entero (scope 'month'): los límites son mensuales.
//
// UNA sola fuente: Disponible (monthLeft), el día a día del Inicio, el ritmo de
// Presupuestos, Cierre del mes, el filtro por defecto de Movimientos, Señales y
// los avisos locales llaman a estas funciones. Las preferencias se fijan una vez
// por render desde el contexto (setPeriodPrefs, como setMoneyLocale); sin
// llamarlo (tests, pantallas sueltas) todo es mes calendario.
import { addDays, addMonthsYM, daysInMonth, diffDays, parseYMD } from './recurring.js'

export const PERIOD_MODES = /** @type {const} */ (['calendar', 'payday', 'quincena'])
export const DEFAULT_PERIOD = Object.freeze({ mode: 'calendar', startDay: 1 })

/** @typedef {{ mode: 'calendar' | 'payday' | 'quincena', startDay: number }} PeriodPrefs */
/** @typedef {{ key: string, mode: string, start: string, end: string, days: number, half?: 1 | 2 }} Period */

/** Preferencias normalizadas desde settings. Payday con día 1 = calendario. */
/** @param {any} settings @returns {PeriodPrefs} */
export function periodPrefs(settings) {
  const mode = settings?.periodMode
  if (mode === 'quincena') return { mode: 'quincena', startDay: 1 }
  if (mode === 'payday') {
    const d = Math.trunc(Number(settings?.periodStartDay))
    const day = Number.isFinite(d) ? Math.min(31, Math.max(1, d)) : 1
    return day === 1 ? { mode: 'calendar', startDay: 1 } : { mode: 'payday', startDay: day }
  }
  return { mode: 'calendar', startDay: 1 }
}

/** @type {PeriodPrefs} */
let current = { ...DEFAULT_PERIOD }

/** Lo llaman AppContext y DemoContext en cada render (sincrónico). */
/** @param {any} settings */
export function setPeriodPrefs(settings) { current = periodPrefs(settings) }
export const getPeriodPrefs = () => current
/** @param {PeriodPrefs} [prefs] */
export const isCalendarPeriod = (prefs = current) => prefs.mode === 'calendar'

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0')
/** @param {Date} d */
const ymdOfDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** @param {Date | string | number | null | undefined} v */
function toYMD(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)
  if (typeof v === 'string' && /^\d{4}-\d{2}$/.test(v)) return `${v}-01`
  const d = v instanceof Date ? v : v == null ? new Date() : new Date(v)
  return ymdOfDate(Number.isNaN(d.getTime()) ? new Date() : d)
}
/** @param {string} ym */
const dimOf = (ym) => { const [y, m] = ym.split('-').map(Number); return daysInMonth(y, m) }
/** Día N de `ym`, o el último si el mes es más corto. @param {string} ym @param {number} n */
const dayIn = (ym, n) => `${ym}-${pad(Math.min(n, dimOf(ym)))}`

/** @param {string} key @param {string} start @param {string} end @param {string} mode @param {1|2} [half] @returns {Period} */
function mk(key, start, end, mode, half) {
  const p = /** @type {Period} */ ({ key, mode, start, end, days: diffDays(start, end) + 1 })
  if (half) p.half = half
  return p
}

/** @param {string} ym @returns {Period} */
export function calendarPeriod(ym) {
  return mk(ym, `${ym}-01`, `${ym}-${pad(dimOf(ym))}`, 'calendar')
}

/** Período de pago con clave `ym` (ver arriba). @param {string} ym @param {number} n */
function paydayPeriod(ym, n) {
  const startYm = n <= 15 ? ym : addMonthsYM(ym, -1)
  const start = dayIn(startYm, n)
  const end = addDays(dayIn(addMonthsYM(startYm, 1), n), -1)
  return mk(ym, start, end, 'payday')
}

/** @param {string} ym @param {1|2} half */
function halfPeriod(ym, half) {
  return half === 1
    ? mk(ym, `${ym}-01`, `${ym}-15`, 'quincena', 1)
    : mk(ym, `${ym}-16`, `${ym}-${pad(dimOf(ym))}`, 'quincena', 2)
}

/**
 * Rango de fechas de la clave de mes `key`.
 * `scope: 'month'` = lo que se mide por mes entero aunque la persona use
 * quincenas (presupuestos, Cierre del mes).
 * @param {string} key 'AAAA-MM'
 * @param {{ prefs?: PeriodPrefs, now?: Date | string | number, scope?: 'live' | 'month' }} [opts]
 * @returns {Period}
 */
export function periodOf(key, { prefs = current, now, scope = 'live' } = {}) {
  const ym = String(key || '').slice(0, 7)
  if (!/^\d{4}-\d{2}$/.test(ym)) return calendarPeriod(toYMD(now).slice(0, 7))
  if (prefs.mode === 'payday') return paydayPeriod(ym, prefs.startDay)
  if (prefs.mode === 'quincena' && scope !== 'month') {
    const today = toYMD(now)
    if (today.slice(0, 7) === ym) return halfPeriod(ym, Number(today.slice(8, 10)) <= 15 ? 1 : 2)
  }
  return calendarPeriod(ym)
}

/**
 * El período que contiene `date` (la cuenta que pidió Walter: "periodFor").
 * @param {Date | string | number} date
 * @param {any} [settings] sin settings usa las preferencias fijadas
 * @param {{ scope?: 'live' | 'month', prefs?: PeriodPrefs }} [opts] `prefs` (ya normalizadas) manda sobre `settings`
 * @returns {Period}
 */
export function periodFor(date, settings, { scope = 'live', prefs: given } = {}) {
  const prefs = given || (settings === undefined ? current : periodPrefs(settings))
  const d = toYMD(date)
  const ym = d.slice(0, 7)
  if (prefs.mode === 'payday') {
    const n = prefs.startDay
    // ¿Ya empezó el período que arranca este mes?
    const startYm = d >= dayIn(ym, n) ? ym : addMonthsYM(ym, -1)
    return paydayPeriod(n <= 15 ? startYm : addMonthsYM(startYm, 1), n)
  }
  return periodOf(ym, { prefs, now: d, scope })
}

/** Clave del período de hoy (en payday puede ser el mes siguiente al calendario). */
/** @param {Date | string | number} [now] @param {PeriodPrefs} [prefs] */
export function currentPeriodKey(now, prefs = current) {
  return periodFor(toYMD(now), undefined, { prefs }).key
}

/** ¿La fecha 'AAAA-MM-DD…' cae en el período? @param {any} date @param {Period} period */
export function dateInPeriod(date, period) {
  if (typeof date !== 'string' || date.length < 10) return false
  const d = date.slice(0, 10)
  return d >= period.start && d <= period.end
}

/**
 * ¿La fecha cae en el período de la clave `key`? En mes calendario es el
 * `startsWith(key)` de siempre.
 * @param {any} date @param {string} key
 * @param {{ prefs?: PeriodPrefs, now?: Date | string | number, scope?: 'live' | 'month' }} [opts]
 */
export function inPeriod(date, key, opts = {}) {
  if (typeof date !== 'string') return false
  const prefs = opts.prefs || current
  if (prefs.mode === 'calendar' || (prefs.mode === 'quincena' && opts.scope === 'month')) return date.startsWith(key)
  return dateInPeriod(date, periodOf(key, opts))
}

/** Índice 1-based de `date` dentro del período (puede quedar fuera de 1..days). */
/** @param {Period} period @param {string} date */
export const periodDayIndex = (period, date) => diffDays(period.start, String(date).slice(0, 10)) + 1
/** Fecha del día `idx` (1-based) del período. @param {Period} period @param {number} idx */
export const periodDate = (period, idx) => addDays(period.start, idx - 1)

/**
 * Dónde está hoy respecto del período: pasado (cuenta entero), en curso o
 * futuro (nada pasó). `daysLeft` incluye hoy (todavía se puede gastar hoy).
 * @param {Period} period @param {Date | string | number} [now]
 */
export function periodPosition(period, now) {
  const today = toYMD(now)
  if (today > period.end) return { mode: 'past', day: period.days, days: period.days, ratio: 1, daysLeft: 0 }
  if (today < period.start) return { mode: 'future', day: 0, days: period.days, ratio: 0, daysLeft: period.days }
  const day = periodDayIndex(period, today)
  return { mode: 'current', day, days: period.days, ratio: day / period.days, daysLeft: period.days - day + 1 }
}

/** Meses calendario que toca el período (para armar el plan de fijos). @param {Period} period */
export function periodMonths(period) {
  const out = [period.start.slice(0, 7)]
  let m = out[0]
  const last = period.end.slice(0, 7)
  while (m < last && out.length < 3) { m = addMonthsYM(m, 1); out.push(m) }
  return out
}

/** Período anterior (mismo modo y largo de quincena). @param {Period} period @param {PeriodPrefs} [prefs] @returns {Period} */
export function prevPeriod(period, prefs = current) {
  if (period.mode === 'quincena') {
    if (period.half === 2) return halfPeriod(period.key, 1)
    if (period.half === 1) return halfPeriod(addMonthsYM(period.key, -1), 2)
  }
  const prev = addMonthsYM(period.key, -1)
  if (period.mode === 'payday') {
    // El día de inicio pudo recortarse (febrero): manda el día elegido.
    const n = prefs.mode === 'payday' ? prefs.startDay : (parseYMD(period.start)?.d || 1)
    return paydayPeriod(prev, n)
  }
  return calendarPeriod(prev)
}

/** Etiqueta corta "5 dic – 4 ene" para mostrar el rango (locale de fechas). */
/** @param {Period} period @param {string} [locale] */
export function periodRangeLabel(period, locale) {
  const f = (/** @type {string} */ s) => {
    const p = parseYMD(s)
    if (!p) return s
    try { return new Date(p.y, p.m - 1, p.d).toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace('.', '') } catch { return s }
  }
  return `${f(period.start)} – ${f(period.end)}`
}

