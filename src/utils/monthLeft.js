// @ts-check
// src/utils/monthLeft.js — "Te queda este mes": UNA sola cuenta para toda la
// app (F-1 hilo del dinero, 20-nov-2026; I-16 de benchmark/05-coherencia-360).
//
// Antes cada pantalla la hacía a su manera: el Inicio redondeaba a centavos y
// excluía la inversión, Metas sumaba con `+ r.amount` ("Disponible este mes
// para ahorrar"), Movimientos restaba aparte lo marcado 💼 y la ChartLupa
// tenía su propio "te quedaban". Ahora Inicio, Panorama (vía useHomeData),
// Metas, Movimientos y el día a día de la lupa llaman a esta función.
//
//   Te queda = ingresos − gastos − apartado − fijos por pagar
//
//  · UX-N2 (decisión de Walter, 23-nov-2026): también descuenta los GASTOS
//    fijos del mes que todavía faltan (previstos y sin registrar). Antes era
//    solo lo real (decisión del 08-oct-2026) y lo previsto iba aparte.
//    `leftReal` sigue siendo la cuenta vieja (solo lo registrado).
//  · Fijos por pagar = pendingTotals(monthPlan(...)).expense, la MISMA cuenta
//    de "Previsto pendiente" (utils/recurring.js): solo ocurrencias `pending`
//    de reglas de gasto, sin las omitidas ni las confirmadas (una ocurrencia ya
//    registrada, vinculada o reconocida a mano, es `confirmed` y nunca se
//    cuenta dos veces) y sin las reglas de inversión (`rule.inv`). Los
//    ingresos fijos que faltan NO se suman: "Te queda" no cuenta plata que no
//    llegó.
//  · Por mes: el mes en curso descuenta lo que falta; un mes pasado no tiene
//    nada pendiente (lo que no se registró, no se pagó); un mes futuro
//    descuenta todos sus fijos de gasto, porque en el plan todos están
//    pendientes (sin movimientos, el Inicio muestra "sin datos" igual).
//    Con `untilDay` (cortes por día: comparación con el mes anterior, la
//    lupa) no se descuenta nada: es la foto de lo registrado hasta ese día.
//  · Sin los movimientos marcados como inversión (`r.inv`: flujo de una
//    propiedad o negocio), como hasta ahora.
//  · Apartar (utils/setAside.js) no es gasto: resta de "Te queda" pero no de
//    la tasa de ahorro, que lo cuenta como ahorro. Los fijos por pagar tampoco
//    mueven la tasa de ahorro: todavía no son gasto.
import { roundCents } from './monthFigures.js'
import { isSetAside, monthSetAsides, uniqueSetAsides } from './setAside.js'
import { pendingTotals } from './recurring.js'
import { periodOf, dateInPeriod, periodDate } from './period.js'

// Período de las cifras (utils/period.js): en mes calendario es el mes de
// siempre; con "desde el día de cobro" o quincena, su rango de fechas.
// `untilDay` cuenta días DEL PERÍODO (en calendario, el día del mes).
/** @param {string} month @param {any} range @param {any} today */
const rangeOf = (month, range, today) => range || periodOf(month, { now: today || undefined })
/**
 * @param {any} r @param {any} per @param {number | null} untilDay
 */
const inRange = (r, per, untilDay) => typeof r?.date === 'string' && dateInPeriod(r.date, per)
  && (untilDay == null || r.date.slice(0, 10) <= periodDate(per, untilDay))

// 'AAAA-MM-DD' de hoy, en hora LOCAL. `today` = Date o 'AAAA-MM-DD' (o 'AAAA-MM').
/** @param {Date | string | null | undefined} today */
function dayOfToday(today) {
  if (typeof today === 'string' && /^\d{4}-\d{2}-\d{2}/.test(today)) return today.slice(0, 10)
  if (typeof today === 'string' && /^\d{4}-\d{2}/.test(today)) return `${today.slice(0, 7)}-01`
  const d = today instanceof Date ? today : new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Fijos de gasto que faltan en `month` según el plan (monthPlan de ese mes).
/** @param {any[]} plan @param {string} month @param {Date | string | null | undefined} today @param {any} [range] */
export function pendingFixedOf(plan, month, today, range = null) {
  if (!Array.isArray(plan) || plan.length === 0) return { amount: 0, count: 0 }
  const per = rangeOf(month, range, today)
  // Un período ya terminado no tiene nada pendiente.
  if (per.end < dayOfToday(today)) return { amount: 0, count: 0 }
  const own = plan.filter(o => o && o.kind === 'expense' && typeof o.date === 'string' && dateInPeriod(o.date, per))
  const p = pendingTotals(own)
  return { amount: roundCents(p.expense), count: p.count }
}

// I-22: fijos de gasto YA pagados en `month` (ocurrencias `confirmed` del plan
// con su movimiento registrado en ese mes). Ya están dentro de `spent`; el
// veredicto del mes (utils/monthPace.js) los separa del gasto variable para
// que el arriendo del día 1 no se lea como "gasto rápido". Sin reglas de
// inversión ni movimientos `inv` o apartados, como el resto de "Te queda".
/** @param {any[]} plan @param {string} month @param {any} [range] */
export function fixedPaidOf(plan, month, range = null) {
  if (!Array.isArray(plan) || plan.length === 0) return 0
  const per = rangeOf(month, range, null)
  let sum = 0
  const seen = new Set()
  for (const o of plan) {
    if (!o || o.kind !== 'expense' || o.status !== 'confirmed' || o.rule?.inv) continue
    const rec = o.record
    if (!rec || rec.inv || isSetAside(rec) || !inRange(rec, per, null)) continue
    const key = rec.id ?? o.key
    if (seen.has(key)) continue
    seen.add(key)
    sum += Number(rec.amount) || 0
  }
  return roundCents(sum)
}

/**
 * @param {{ incomes?: any[], expenses?: any[], setAsides?: any[], month: string, untilDay?: number | null,
 *   plan?: any[] | null, today?: Date | string | null, range?: any }} p
 *   `range` (opcional) = un período ya resuelto (utils/period.js); sin él, el de `month`.
 *   `plan` = monthPlan() del mes (utils/recurring.js); sin plan no hay fijos por pagar.
 */
export function monthLeft({ incomes = [], expenses = [], setAsides = [], month, untilDay = null, plan = null, today = null, range = null }) {
  const per = rangeOf(month, range, today)
  let income = 0, spent = 0, incCount = 0, expCount = 0
  for (const r of incomes || []) {
    if (!r || r.inv || !inRange(r, per, untilDay)) continue
    income += Number(r.amount) || 0
    incCount++
  }
  // Un apartado que llegue mezclado con los gastos (lista cruda de la store)
  // cuenta como apartado, nunca dos veces (aunque también venga en setAsides:
  // se deduplica por id).
  const mixed = []
  for (const r of expenses || []) {
    if (!r || r.inv) continue
    if (isSetAside(r)) { mixed.push(r); continue }
    if (!inRange(r, per, untilDay)) continue
    spent += Number(r.amount) || 0
    expCount++
  }
  income = roundCents(income)
  spent = roundCents(spent)
  const sa = monthSetAsides(uniqueSetAsides(setAsides, mixed), month, { untilDay, range: per })
  const leftReal = roundCents(income - spent - sa.total)
  const fixed = untilDay == null ? pendingFixedOf(plan || [], month, today, per) : { amount: 0, count: 0 }
  const left = roundCents(leftReal - fixed.amount)
  return {
    income, spent,
    setAside: sa.total, setAsideGoals: sa.goals, setAsideInvest: sa.invest, setAsideReserve: sa.reserve, setAsideCount: sa.count,
    // UX-N2: lo que ya descuenta de fijos por pagar, para explicar la cifra.
    pendingFixed: fixed.amount, pendingFixedCount: fixed.count,
    // I-22: la parte de `spent` que son fijos ya pagados (para el veredicto).
    fixedPaid: untilDay == null ? Math.min(spent, fixedPaidOf(plan || [], month, per)) : 0,
    leftReal,
    left,
    // Tasa de ahorro: lo que no se gastó (lo apartado es ahorro) ÷ ingresos.
    // Los fijos por pagar no la mueven: todavía no son gasto.
    savingRate: income > 0 ? roundCents(income - spent) / income : 0,
    incCount, expCount,
  }
}

// Tasa de ahorro del mes: LA definición para toda pantalla (QA pre-tiendas
// 23-nov-2026, I3). Inicio, Panorama, Reportes (y su PDF), Modo Asesor (y su
// PDF) y Diagnóstico muestran este número: (ingresos − gastos registrados) ÷
// ingresos del mes, con lo apartado contado como ahorro y sin movimientos
// `inv`. Antes Diagnóstico usaba el mes PROYECTADO y daba 34,5 % contra el
// 40,5 % del resto, con los mismos ingresos y gastos a la vista.
/** @param {{ incomes?: any[], expenses?: any[], setAsides?: any[], month: string }} p */
export function monthSavingRate({ incomes = [], expenses = [], setAsides = [], month }) {
  return monthLeft({ incomes, expenses, setAsides, month }).savingRate
}

// D-13 (revisión 17-dic-2026): la tasa de ahorro no tiene piso en la cuenta
// (las señales la necesitan tal cual), pero en pantalla un "−4.900,0 %" no se
// lee. Por debajo de −100 % (gastó más del doble de lo que ingresó) se muestra
// "menos de −100 %". `fmt` es fmtPct; `t` la traducción.
export const SAVING_RATE_FLOOR = -1
export function savingRateText(rate, fmt, t) {
  const r = Number(rate) || 0
  if (r < SAVING_RATE_FLOOR) return t('savingRate.belowFloor', { pct: fmt(SAVING_RATE_FLOOR, { decimals: 0 }) })
  return fmt(r)
}
