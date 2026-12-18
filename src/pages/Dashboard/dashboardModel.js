// @ts-check
// src/pages/Dashboard/dashboardModel.js — lógica pura del Inicio (M5), sin React.
// Responde las tres preguntas del mockup M5: ¿cuánto me queda? (variación de
// los KPIs vs. el mes anterior), ¿en qué me estoy pasando? (presupuesto por
// categoría) y ¿qué viene? (próximos pagos). Testeado en dashboardModel.test.js.

import { localDateStr, fmtPct } from '../../utils/index.js'
import { budgetStatus } from '../../utils/budgets.js'
import { addDays, monthOf, monthPlan } from '../../utils/recurring.js'
import { monthLeft } from '../../utils/monthLeft.js'
import { availableBreakdown } from '../../utils/availableBreakdown.js'
import { periodOf, prevPeriod, periodPosition, currentPeriodKey } from '../../utils/period.js'

// ── Variación vs. mes anterior ───────────────────────────────────────────────
// null = no hay base para comparar (el mes anterior no tiene datos o su valor es
// 0) → la línea no se muestra. |Δ| < 0.5 % cuenta como "igual".
// `invert`: en Gastos bajar es lo bueno.
// R5a (ola A1, 30-oct-2026): `abs` es la diferencia en dinero y `usePct` dice
// si el porcentaje informa. No informa cuando cambia el signo, cuando el mes
// anterior es chico frente al actual (< 10 %) o cuando |Δ| > 200 % ("+1.247 %
// vs. sep." no dice nada): ahí se muestra el monto. `preferAmount` fuerza el
// monto (VE y AR: con inflación alta el porcentaje nominal engaña).
export const DELTA_SMALL_BASE = 0.1
export const DELTA_MAX_PCT = 200
export function monthDelta(cur, prev, { invert = false, hasPrev = true, preferAmount = false } = {}) {
  const c = Number(cur) || 0
  const p = Number(prev) || 0
  if (!hasPrev || p === 0) return null
  const pct = ((c - p) / Math.abs(p)) * 100
  const abs = c - p
  if (Math.abs(pct) < 0.5) return { dir: 'flat', pct: 0, good: null, abs: 0, usePct: true }
  const dir = pct > 0 ? 'up' : 'down'
  const good = invert ? dir === 'down' : dir === 'up'
  const signFlip = (c < 0 && p > 0) || (c > 0 && p < 0)
  const smallBase = Math.abs(p) < DELTA_SMALL_BASE * Math.abs(c)
  const usePct = !preferAmount && !signFlip && !smallBase && Math.abs(pct) <= DELTA_MAX_PCT
  return { dir, pct, good, abs, usePct }
}

// B5 (R5b): fechas cuya tasa representa cada período de la comparación. Mes
// en curso: hoy, contra el mes anterior hasta el mismo día (FIN-14). Mes
// cerrado: último día de cada mes.
export function deltaRateDates({ activeMonth, cutDay = null, now = new Date() }) {
  const pad = (n) => String(n).padStart(2, '0')
  const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate() }
  const prev = prevMonthOf(activeMonth)
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const isCurrent = today.startsWith(activeMonth)
  const curDate = isCurrent ? today : `${activeMonth}-${pad(lastDay(activeMonth))}`
  const prevDay = cutDay != null ? Math.min(cutDay, lastDay(prev)) : lastDay(prev)
  return { curDate, prevDate: `${prev}-${pad(prevDay)}` }
}

// B5: variación en US$ con la tasa de CADA período. null si falta una tasa.
/** @param {*} cur @param {*} prev @param {{ curRate?: number, prevRate?: number, invert?: boolean, hasPrev?: boolean }} [opts] */
export function usdMonthDelta(cur, prev, { curRate, prevRate, invert = false, hasPrev = true } = {}) {
  if (!(curRate > 0) || !(prevRate > 0)) return null
  return monthDelta((Number(cur) || 0) / curRate, (Number(prev) || 0) / prevRate, { invert, hasPrev, preferAmount: true })
}

// Países donde la variación siempre va en monto (W5, plan consolidado §1).
export const DELTA_AMOUNT_COUNTRIES = ['VE', 'AR']
export const prefersAmountDelta = (country) => DELTA_AMOUNT_COUNTRIES.includes(String(country || '').toUpperCase())

export function prevMonthOf(month) {
  const [y, m] = String(month).split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

// Nombre del mes ("septiembre", "September") en el idioma de la interfaz.
// width 'short' → "sept", "Sep", "Sept" (sin el punto final de algunos idiomas):
// la variación de los KPIs dice "vs. sept al día 21" en una columna angosta (UI-M7).
/** @param {'long'|'short'|'narrow'} [width] */
export function monthName(month, lang = 'es', width = 'long') {
  const [y, m] = String(month).split('-').map(Number)
  if (!y || !m) return ''
  try { return new Date(y, m - 1, 1).toLocaleDateString(lang, { month: width }).replace(/\.$/, '') }
  catch { return '' }
}

// Delta en puntos enteros con el formato único de porcentaje (UI-Q2):
// "+24 %", "−6 %" (U+2212 y U+202F). `locale` opcional (por defecto, el del dinero).
export function fmtSignedPct(pct, locale) {
  return fmtPct((Number(pct) || 0) / 100, { decimals: 0, signed: true, ...(locale ? { locale } : {}) })
}

// ── Presupuesto por categoría ────────────────────────────────────────────────
// ok < 80 % · near 80–100 % · over > 100 %. Mismo umbral que la página
// Presupuestos (Budgets/index.jsx), para que Inicio y Presupuestos coincidan.
export const BUDGET_NEAR = 0.8

// FIN-13: delega en budgetStatus (comparación en centavos). Con la división
// en coma flotante, 50,10 + 50,20 contra un límite de 100,30 daba "over" en
// Inicio y "atención" en Presupuestos.
export function budgetState(spent, limit) {
  const st = budgetStatus(spent, limit)
  return st.over ? 'over' : st.warn ? 'near' : 'ok'
}

// FIN-14: totales del mes activo y del anterior. Con el mes en curso, la
// comparación usa el mes anterior HASTA EL MISMO DÍA (prevToDate); con un mes
// cerrado, el mes anterior completo. `now` se inyecta para poder probarlo.
// "Te queda" sale de monthLeft (utils/monthLeft.js), la única cuenta de la app
// (F-1): ingresos − gastos − apartado − fijos por pagar (UX-N2, 23-nov-2026).
// `plan` = monthPlan() del mes activo; solo el mes activo completo descuenta
// fijos (el anterior está cerrado y los cortes por día son solo lo real).
// `leftReal` = lo registrado, para comparar contra el mes anterior.
export function homeMonthTotals({ incomes = [], expenses = [], setAsides = [], activeMonth, now = new Date(), plan = null, prefs = undefined }) {
  // Período de las cifras (utils/period.js): en mes calendario, el mes y el
  // mes anterior de siempre; con día de cobro o quincena, sus rangos.
  const curPer = periodOf(activeMonth, { now, prefs })
  const prevPer = prevPeriod(curPer, prefs)
  const prevMo = prevPer.key
  // ENG-N5: totales y saldo redondeados a centavos; un mes cuadrado al
  // centavo da 0, no −0,00 en rojo.
  const shape = (m) => {
    return { totalInc: m.income, totalExp: m.spent, setAside: m.setAside,
             setAsideGoals: m.setAsideGoals, setAsideInvest: m.setAsideInvest,
             pendingFixed: m.pendingFixed, pendingFixedCount: m.pendingFixedCount, fixedPaid: m.fixedPaid, leftReal: m.leftReal,
             balance: m.left, freeFlow: m.left, savingRate: m.savingRate,
             incCount: m.incCount, expCount: m.expCount, setAsideCount: m.setAsideCount }
  }
  const totals = (month, untilDay = null, monthPlanOf = null, range = curPer) =>
    shape(monthLeft({ incomes, expenses, setAsides, month, untilDay, plan: monthPlanOf, today: now, range }))
  // Fase 1 · 1.1: la cifra del mes sale de availableBreakdown (la escalera de
  // la hoja «Cómo se calcula»), que envuelve el mismo monthLeft.
  const breakdown = availableBreakdown({ incomes, expenses, setAsides, plan, month: activeMonth, today: now }, curPer)
  const cur = { ...shape(breakdown.figures), breakdown }
  const prev = totals(prevMo, null, null, prevPer)
  const pos = periodPosition(curPer, now)
  const prevCutDay = pos.mode === 'current' ? pos.day : null
  const prevToDate = prevCutDay == null ? prev : totals(prevMo, prevCutDay, null, prevPer)
  return { cur, prev, prevToDate, prevCutDay }
}

// Filas ordenadas por riesgo (proporción gastada, de mayor a menor). `limits`
// = límites efectivos por categoría (utils/budgets.js, honra el rollover).
export function budgetRows({ budgets, monthExpenses, limits = {} }) {
  const spentByCat = {}
  for (const e of monthExpenses || []) {
    if (!e || e.inv) continue
    spentByCat[e.category] = (spentByCat[e.category] || 0) + (Number(e.amount) || 0)
  }
  return (Array.isArray(budgets) ? budgets : [])
    .filter(b => b && b.category)
    .map(b => {
      const limit = Number(limits[b.category] ?? b.limit) || 0
      const spent = spentByCat[b.category] || 0
      const ratio = limit > 0 ? spent / limit : (spent > 0 ? Infinity : 0)
      return { id: b.id ?? b.category, category: b.category, spent, limit, ratio, state: budgetState(spent, limit) }
    })
    .sort((a, b) => b.ratio - a.ratio || b.spent - a.spent)
}

// ── Próximos pagos ───────────────────────────────────────────────────────────
// Fechas en hora LOCAL (B1): nunca toISOString(). Una fecha 'YYYY-MM-DD' se
// arma con new Date(y, m-1, d) para que no se corra un día en LatAm.
function parseLocalDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''))
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function addMonthsClamped(date, n, anchorDay) {
  const y = date.getFullYear(), mo = date.getMonth() + n
  const last = new Date(y, mo + 1, 0).getDate()
  return new Date(y, mo, Math.min(anchorDay, last))
}

// Siguiente ocurrencia >= hoy de una fecha que se repite cada `months` meses
// (o cada 7 días si `weekly`). Si la fecha guardada ya es futura, es esa.
export function nextOccurrence(dateStr, todayDate, { months = 1, weekly = false } = {}) {
  const base = parseLocalDate(dateStr)
  if (!base) return null
  const t0 = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate())
  if (base >= t0) return base
  if (weekly) {
    const diff = Math.ceil((t0.getTime() - base.getTime()) / (7 * 86400000))
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diff * 7)
    return d < t0 ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7) : d
  }
  const anchor = base.getDate()
  let d = base
  for (let i = 1; i <= 600 && d < t0; i++) d = addMonthsClamped(base, i * months, anchor)
  return d
}

const SUB_MONTHS = { monthly: 1, quarterly: 3, annual: 12, anual: 12 }

// Mezcla cuotas de deudas (dueDate, se repite cada mes) y cobros de
// suscripciones activas (nextPaymentDate, según su frecuencia) dentro de los
// próximos `days` días, ordenados por fecha. Devuelve { items, total }.
export function upcomingPayments({ debts, subscriptions, today = new Date(), days = 30, limit = 5 }) {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const end = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + days)
  const out = []

  for (const d of Array.isArray(debts) ? debts : []) {
    const balance = Number(d?.balance) || 0
    const min = Number(d?.minPayment) || 0
    if (!d?.dueDate || balance <= 0 || min <= 0) continue
    const when = nextOccurrence(d.dueDate, t0)
    if (!when || when > end) continue
    out.push({ id: `debt-${d.id}`, kind: 'debt', name: d.creditor || '', amount: Math.min(min, balance), date: localDateStr(when) })
  }

  for (const s of Array.isArray(subscriptions) ? subscriptions : []) {
    if (!s || s.status !== 'active' || !s.nextPaymentDate) continue
    const freq = s.frequency || 'monthly'
    const when = nextOccurrence(s.nextPaymentDate, t0, freq === 'weekly' ? { weekly: true } : { months: SUB_MONTHS[freq] || 1 })
    if (!when || when > end) continue
    out.push({ id: `sub-${s.id}`, kind: 'sub', name: s.name || '', amount: Number(s.amount) || 0, date: localDateStr(when) })
  }

  out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount)
  return { items: out.slice(0, limit), total: out.length }
}

// ── Historiales mensuales (IQ Score y patrimonio) ────────────────────────────
// fos_score_history guarda semanas ({ w: '2026-W40', s }); las entradas nuevas
// llevan también la fecha local (d). Para las viejas sin `d`, el mes se estima
// desde el número de semana (mismo cálculo con el que se generó).
export function weekToMonth(w) {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(String(w || ''))
  if (!m) return null
  const y = Number(m[1]), n = Number(m[2])
  // Inverso de Dashboard: n = ceil((díaDelAño + díaSemana(1-ene) + 1) / 7) →
  // primer día de esa semana. Una semana partida entre dos meses cae en el primero.
  const dow = new Date(y, 0, 1).getDay()
  const d = new Date(y, 0, 1 + Math.max(0, (n - 1) * 7 - dow))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Último valor registrado en un mes ANTERIOR a `month`, o null.
export function lastValueBefore(history, month, { monthOf, valueOf }) {
  let best = null
  for (const e of Array.isArray(history) ? history : []) {
    const m = monthOf(e)
    if (!m || m >= month) continue
    if (!best || m >= best.m) best = { m, v: valueOf(e) }
  }
  return best
}

export function prevMonthScore(history, month) {
  return lastValueBefore(history, month, {
    monthOf: e => (e?.d ? String(e.d).slice(0, 7) : weekToMonth(e?.w)),
    valueOf: e => Number(e?.s),
  })
}

// Patrimonio: una entrada por mes ({ m: '2026-10', v }), se pisa la del mes en
// curso y se conservan las últimas 13.
export function upsertMonthly(history, month, value, keep = 13) {
  const arr = (Array.isArray(history) ? history : []).filter(e => e && e.m !== month)
  arr.push({ m: month, v: value })
  return arr.sort((a, b) => a.m.localeCompare(b.m)).slice(-keep)
}

// ── Siguiente paso del IQ Score ──────────────────────────────────────────────
// Página donde se trabaja cada factor del score (weakestFactor de financialScore.js).
export const FACTOR_PAGE = {
  cashFlow: 'budgets',
  emergencyCushion: 'goals',
  debtLoad: 'debts',
  goalsProgress: 'goals',
  enjoyMargin: 'budgets',
  dataConsistency: 'movements',
}

// ── Próximos pagos desde los fijos (unificación, 08-oct-2026) ───────────────
// Suscripciones, cuotas de deudas y gastos fijos manuales son reglas: los
// próximos pagos son sus ocurrencias PREVISTAS (no confirmadas ni omitidas)
// entre hoy y hoy + `days`. Lo ya registrado este mes no vuelve a aparecer.
// `includeOverdue` (UX-N12): suma también los previstos de este mes cuya fecha
// ya pasó, marcados `overdue: true`; por orden de fecha quedan primero.
export function upcomingFromRules(rules, { incomes = [], expenses = [], today = new Date(), days = 30, limit = 5, includeOverdue = false } = {}) {
  const t0 = typeof today === 'string' ? today : localDateStr(today)
  const end = addDays(t0, days)
  const months = [...new Set([monthOf(t0), monthOf(addDays(t0, 15)), monthOf(end)])]
  const out = []
  for (const ym of months) {
    for (const o of monthPlan(rules, ym, { incomes, expenses })) {
      if (o.status !== 'pending' || o.kind !== 'expense' || o.date > end) continue
      const overdue = o.date < t0
      if (overdue && !(includeOverdue && monthOf(o.date) === monthOf(t0))) continue
      // `occ`: la ocurrencia, para "Pagado" en un toque (useOccurrenceActions.markPaid).
      out.push({ id: o.key, kind: o.rule.source === 'debt' ? 'debt' : o.rule.source === 'subscription' ? 'sub' : 'manual', name: o.rule.description || '', amount: Number(o.amount) || 0, date: o.date, occ: o, ...(overdue ? { overdue: true } : {}) })
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount)
  return { items: out.slice(0, limit), total: out.length }
}

// ── Cierre de mes ────────────────────────────────────────────────────────────
// La hoja "Cierre de mes" sale SOLO cuando el mes activo quedó atrás porque
// pasó el calendario (el mes guardado sigue siendo el anterior). Si la persona
// eligió ese mes a propósito en el selector de la cabecera (Inicio v2), está
// mirando un mes pasado: no se le ofrece "pasar al mes siguiente" (revisión
// del 24-nov-2026: el botón principal deshacía la elección).
export const MONTH_BROWSE_KEY = 'fos_month_browsed'
export function monthCloseDue({ activeMonth, now = new Date(), dismissed = false, browsed = null, hasData = false }) {
  // Período de la persona (utils/period.js): con mes calendario es lo de
  // siempre; con día de cobro, el mes se cierra cuando empieza el período nuevo.
  const closed = currentPeriodKey(now) > String(activeMonth)
  return closed && !dismissed && browsed !== activeMonth && hasData
}
