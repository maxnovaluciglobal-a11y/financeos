// @ts-check
// src/utils/budgets.js
// Cálculo ÚNICO del límite efectivo de presupuesto por categoría, honrando el
// rollover opt-in (settings.budgetRollover). Compartido por la página
// Presupuestos, el diagnóstico (coachRules), el score y el Modo Asesor, para
// que "presupuesto excedido" signifique lo mismo en todas partes.
//
// Rollover: lo NO gastado el mes anterior (acotado a [0, limit]) se suma al
// límite base del mes actual, SOLO si el presupuesto ya existía ese mes
// (`createdAt`; los viejos sin fecha cuentan como existentes) y si ese mes
// tiene al menos un gasto registrado. Antes, el primer mes (o uno sin cargar)
// arrastraba el 100 % y duplicaba el límite (auditoría 360, FIN-8).
//
// Estado de cada categoría (FIN-13, FIN-16): una sola regla para Presupuestos,
// Coach e Inicio. Atención desde el 80 %, excedido solo si el gasto SUPERA el
// límite, comparando en centavos (50,10 + 50,20 no "excede" 100,30).

import { BUDGET } from '../core/finance/policy.js'
import { inPeriod, periodOf, periodPosition, periodPrefs, getPeriodPrefs } from './period.js'

// Presupuestos miden el PERÍODO de la persona (utils/period.js): mes
// calendario por defecto, o desde el día de cobro. Con quincenas, el mes
// entero (los límites son mensuales): scope 'month'.
const MONTH = { scope: /** @type {'month'} */ ('month') }
// Con `settings.periodMode` presente, mandan esos ajustes; si no, los fijados por el contexto.
const prefsOf = (settings) => (settings && 'periodMode' in settings ? periodPrefs(settings) : getPeriodPrefs())
const inBudgetPeriod = (date, key, settings) => inPeriod(date, key, { ...MONTH, prefs: prefsOf(settings) })

// Fuente única: core/finance/policy.js (BUDGET.warnPct).
export const BUDGET_WARN_PCT = BUDGET.warnPct

const cents = (n) => Math.round((Number(n) || 0) * 100 + Number.EPSILON * 100)

export function budgetStatus(spent, limit) {
  const s = cents(spent), l = cents(limit)
  const pct = l > 0 ? s / l : 0
  const over = s > l
  const warn = !over && l > 0 && pct >= BUDGET_WARN_PCT
  return { pct, over, warn, level: over ? 'risk' : warn ? 'attention' : 'ok' }
}

const monthOfIso = (iso) => (typeof iso === 'string' && /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : null)

function prevMonthOf(activeMonth) {
  const [y, m] = String(activeMonth).split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

// Devuelve { [categoria]: limiteEfectivo }. Con rollover OFF = límite base.
export function budgetRollover({ budgets, expenses, activeMonth, settings }) {
  const out = {}
  const bs = Array.isArray(budgets) ? budgets : []
  if (!settings?.budgetRollover) return out
  const prev = prevMonthOf(activeMonth)
  const prevByCat = {}
  let prevHasData = false
  ;(expenses || []).forEach(e => {
    if (inBudgetPeriod(e?.date, prev, settings) && !e?.inv) {
      prevHasData = true
      prevByCat[e.category] = (prevByCat[e.category] || 0) + (Number(e.amount) || 0)
    }
  })
  bs.forEach(b => {
    const limit = Number(b.limit) || 0
    const created = monthOfIso(b.createdAt)
    const existedPrev = !created || created <= prev
    out[b.category] = prevHasData && existedPrev
      ? Math.max(0, Math.min(limit - (prevByCat[b.category] || 0), limit))
      : 0
  })
  return out
}

// Devuelve { [categoria]: limiteEfectivo }. Con rollover OFF = límite base.
export function effectiveBudgetLimits({ budgets, expenses, activeMonth, settings }) {
  const out = {}
  const carry = budgetRollover({ budgets, expenses, activeMonth, settings })
  ;(Array.isArray(budgets) ? budgets : []).forEach(b => {
    out[b.category] = (Number(b.limit) || 0) + (carry[b.category] || 0)
  })
  return out
}

// Cuenta cuántas categorías superaron su límite EFECTIVO este mes (excluye
// gastos de inversión 💼, coherente con el presupuesto personal).
export function countBudgetsExceeded({ budgets, expenses, activeMonth, settings }) {
  const limits = effectiveBudgetLimits({ budgets, expenses, activeMonth, settings })
  const spent = {}
  ;(expenses || []).forEach(e => {
    if (inBudgetPeriod(e?.date, activeMonth, settings) && !e?.inv) {
      spent[e.category] = (spent[e.category] || 0) + (Number(e.amount) || 0)
    }
  })
  return (Array.isArray(budgets) ? budgets : []).filter(
    b => budgetStatus(spent[b.category] || 0, limits[b.category] || 0).over
  ).length
}

// Uso total del presupuesto del mes (tarjeta "Has usado el X %" del Inicio y
// Panorama), con la misma cuenta que el anillo de Presupuestos: gasto de las
// categorías con presupuesto contra la suma de los límites EFECTIVOS, sin topar
// cada categoría en su límite. Antes la tarjeta topaba por categoría y usaba el
// límite base: Ocio 200/100 y Salud 10/100 daba "55 % · Sigue así" mientras
// Presupuestos decía 105 % y 1 excedida (auditoría 360, G2-N2; FIN-16).
export function budgetUsage({ budgets, expenses, activeMonth, settings }) {
  const bs = (Array.isArray(budgets) ? budgets : []).filter(b => b && b.category)
  const limits = effectiveBudgetLimits({ budgets: bs, expenses, activeMonth, settings })
  const spent = {}
  ;(expenses || []).forEach(e => {
    if (inBudgetPeriod(e?.date, activeMonth, settings) && !e?.inv) spent[e.category] = (spent[e.category] || 0) + (Number(e.amount) || 0)
  })
  const cats = [...new Set(bs.map(b => b.category))]
  const total = cats.reduce((s, c) => s + (limits[c] || 0), 0)
  const used = cats.reduce((s, c) => s + (spent[c] || 0), 0)
  const overCount = cats.filter(c => budgetStatus(spent[c] || 0, limits[c] || 0).over).length
  const st = budgetStatus(used, total)
  const level = overCount > 0 || st.over ? 'risk' : st.warn ? 'attention' : 'ok'
  return { total, used, pct: st.pct, overCount, level }
}

// Ritmo del presupuesto en Cierre del mes, con la cuenta de budgetUsage (solo
// las categorías con presupuesto). Antes Cierre dividía TODO el gasto del mes
// (también lo que no tiene presupuesto) por la suma de presupuestos y daba
// 105 % donde Presupuestos decía 95 % (barrido 2 de texto, 16-dic, A1).
// `projBudgeted`: la proyección del gasto del mes (`projExp`) llevada a la
// parte que tiene presupuesto, para el "sobre el presupuesto" de la alerta.
export function eomBudgetPace({ budgets, expenses, activeMonth, settings, pctElapsed = 0, curExp = 0, projExp = 0 }) {
  const u = budgetUsage({ budgets, expenses, activeMonth, settings })
  const pctBudgetUsed = u.total > 0 ? u.used / u.total : null
  const pace = pctBudgetUsed !== null ? pctBudgetUsed - pctElapsed : null
  const projBudgeted = curExp > 0 ? projExp * (u.used / curExp) : u.used
  return { totalBudget: u.total, budgetSpent: u.used, pctBudgetUsed, pace, projBudgeted }
}

// ── Presupuestos legibles de un vistazo (UI-M5) ─────────────────────────────
// Estado por categoría en palabras: A tiempo · Cerca del límite · Excedido ·
// Sin asignar (gasto en una categoría sin presupuesto). Misma regla de umbral
// que budgetStatus (80 %, excedido solo si supera).
// H19 (ola A6, 30-oct-2026): 'idle' = presupuesto sin ningún gasto en el mes.
// Antes salía "A tiempo"/"En rango" con check verde, que no informa nada.
// 'full' (revisión 30-nov-2026, #6): gastado justo el límite. Antes decía
// "Cerca del límite" con 950.000 de 950.000; no se pasó, pero ya está al límite.
export const CATEGORY_STATE_TONE = { ok: 'ok', near: 'warn', full: 'warn', over: 'risk', unassigned: 'muted', idle: 'muted' }

export function categoryState(spent, limit) {
  if (!(Number(limit) > 0)) return 'unassigned'
  if (!(Number(spent) > 0)) return 'idle'
  const { over, warn } = budgetStatus(spent, limit)
  if (over) return 'over'
  if (cents(spent) >= cents(limit)) return 'full'
  return warn ? 'near' : 'ok'
}

// H18 (ola A6): "supera" solo si la diferencia es real. Tolerancia: 0,5 % del
// valor de referencia y nunca menos de 1 unidad de la moneda (un peso no es
// un déficit). Sirve en los dos sentidos: déficit y "ingreso sin asignar".
export const BUDGET_TOLERANCE = 0.005
export function exceedsWithTolerance(value, reference) {
  const v = Number(value) || 0, ref = Number(reference) || 0
  return v - ref > Math.max(Math.abs(ref) * BUDGET_TOLERANCE, 1)
}

// Cuánto del mes pasó. Un mes ya cerrado cuenta entero; uno futuro, nada.
// daysLeft incluye el día de hoy (todavía se puede gastar hoy).
// Con día de cobro, cuenta días del período (utils/period.js).
export function monthElapsed(activeMonth, today = new Date()) {
  const pos = periodPosition(periodOf(activeMonth, { now: today, ...MONTH }), today)
  return { day: pos.day, days: pos.days, ratio: pos.ratio, daysLeft: pos.daysLeft, closed: pos.mode === 'past' }
}

// Ritmo del presupuesto: cuánto se usó contra cuánto del mes pasó.
// pace: 'ok' (a buen ritmo, hasta 2 puntos por encima del tiempo), 'fast'
// (más rápido de lo previsto), 'over' (ya se pasó del total), null sin total.
export function budgetPace({ spent, total, activeMonth, today = new Date() }) {
  const e = monthElapsed(activeMonth, today)
  const s = Number(spent) || 0, tot = Number(total) || 0
  const used = tot > 0 ? s / tot : 0
  const left = tot - s
  const pace = tot <= 0 ? null : cents(s) > cents(tot) ? 'over' : used - e.ratio <= 0.02 ? 'ok' : 'fast'
  // El último día "por día" es el total que queda (revisión 30-nov, #6):
  // perDay va en 0. `lastDay` queda para quien lo necesite; Presupuestos ya no
  // repite "te quedan X para hoy", que es la misma cifra del titular.
  const lastDay = !e.closed && e.daysLeft === 1
  const perDay = e.daysLeft > 1 && left > 0 ? left / e.daysLeft : 0
  return { ...e, used, left, pace, perDay, lastDay }
}

// Etiqueta del ritmo junto al titular de Presupuestos. Con el total a buen
// ritmo pero alguna categoría excedida, no puede decir solo "van a buen ritmo"
// al lado de "2 categorías pasaron su presupuesto" (revisión 30-nov, #6).
// `overStated`: el titular ya nombra las categorías excedidas; entonces la
// etiqueta no lo repite y no se muestra (texto-ux, 30-nov: un dato, una vez).
// @returns {{ tone: 'ok'|'warn'|'risk', key: string, n?: number } | null}
export function budgetPaceTag(pace, overCount = 0, { overStated = false } = {}) {
  if (!pace || pace.pace == null) return null
  if (pace.pace === 'over') return { tone: 'risk', key: 'budgets.state.over' }
  if (pace.pace === 'fast') return { tone: 'warn', key: 'budgets.pace.fast' }
  const n = Math.max(0, Number(overCount) || 0)
  if (n > 0 && overStated) return null
  if (n > 0) return { tone: 'warn', key: n === 1 ? 'budgets.pace.okButOver.one' : 'budgets.pace.okButOver.many', n }
  return { tone: 'ok', key: 'budgets.pace.ok' }
}

// R8a (ola C, patrón de rial "Ahorro / Gastos / Libre"), 30-oct-2026: cómo se
// reparte el ingreso del mes entre lo presupuestado, el ahorro objetivo y lo
// que queda libre. `over` > 0 si presupuesto + ahorro superan el ingreso.
export const SAVINGS_PCT_MAX = 90
export function clampSavingsPct(v) {
  const n = Math.round(Number(String(v ?? '').replace(',', '.')))
  return Number.isFinite(n) ? Math.min(SAVINGS_PCT_MAX, Math.max(0, n)) : 0
}
export function budgetSplit({ income = 0, budgeted = 0, savingsPct = 0 } = {}) {
  const inc = Math.max(0, Number(income) || 0)
  const bud = Math.max(0, Number(budgeted) || 0)
  const savings = Math.round(inc * clampSavingsPct(savingsPct)) / 100
  const used = bud + savings
  return {
    income: inc, budgeted: bud, savings,
    free: Math.max(0, inc - used),
    over: Math.max(0, used - inc),
    share: inc > 0 ? { budgeted: bud / inc, savings: savings / inc, free: Math.max(0, inc - used) / inc } : null,
  }
}
// Gasto del mes en categorías sin presupuesto (el "Gasto libre" de rial).
export function unbudgetedSpent(expByCat = {}, budgetedCats = new Set()) {
  return Object.entries(expByCat).reduce((s, [cat, v]) => s + (budgetedCats.has(cat) ? 0 : (Number(v) > 0 ? Number(v) : 0)), 0)
}
