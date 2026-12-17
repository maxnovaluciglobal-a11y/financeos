// @ts-check
// src/utils/projection.js
// Proyección de fin de mes — cálculo ÚNICO compartido por el Dashboard y la
// página Proyección (CashFlow) para que ambos muestren exactamente lo mismo.
//
// Ingreso: el salario NO es un flujo diario → no se extrapola por ritmo.
//   projInc = lo ya recibido + los ingresos fijos que faltan (previstos en el
//   plan). Revisión integral del 17-dic-2026 (D-04, decisión de Walter): la
//   misma regla del Inicio, que nunca cuenta plata que no llegó ni está
//   prevista. Antes era max(recibido + previsto, promedio de 3 meses) y en el
//   mes difícil Cierre del mes proyectaba +$872.400 mientras el Inicio decía
//   −$567.600.
//   refInc = max(recibido + previsto, promedio): el ingreso de REFERENCIA del
//   mes para el IQ Score, la carga de deuda y las señales (cuánto gana la
//   persona en un mes normal). No es la proyección del cierre.
// Gasto: mezcla entre el ritmo diario actual y el promedio histórico,
//   ponderada por % del mes transcurrido (a inicio de mes pesa el histórico;
//   a fin de mes, el gasto real). Evita extrapolar cuotas mensuales pagadas
//   temprano como si fueran gasto diario.
//
// Fijos pendientes (auditoría 360, FIN-1): `pending` = pendingTotals(monthPlan)
// del mes activo. Lo que la app ya sabe que falta (arriendo, sueldo, cuotas)
// se suma a lo registrado; la mediana diaria excluye los fijos (ver abajo)
// para no contarlos dos veces.
// Mes cerrado (FIN-9): la proyección es el resultado real. Mes futuro: solo lo
// registrado más lo previsto, sin ritmo ni promedio.
//
// Gasto VARIABLE (ronda 3, 1-dic-2026): el "día típico" se mide solo con lo
// variable. Antes la mediana del día 1 era el alquiler pagado ese día y la
// proyección daba alquiler × 31 (−$25,8 M en el demo, colchón "0,0 meses",
// IQ 80 → 50) mientras el Inicio decía "vas bien". Fijo = viene de una regla
// de Pagos fijos (`recurringId`), está marcado como recurrente (`recurrence`
// distinto de 'Único'), es una cuota de deuda (categoría 'Deudas') o el plan
// del mes lo concilió con una regla (ocurrencia `confirmed` de `plan`, que
// cubre el alquiler cargado a mano). Los fijos ya pagados quedan en lo gastado
// y los que faltan entran por `pending`: nunca se extrapolan.
// Pocos días (menos de MIN_PACE_DAYS): el ritmo del mes todavía no dice nada;
// se usa el gasto variable diario de los meses anteriores y, sin historia, la
// mediana de lo variable del mes.

import { periodOf, periodPosition, dateInPeriod, periodDayIndex, calendarPeriod } from './period.js'
import { monthPlan } from './recurring.js'

export const MIN_PACE_DAYS = 7

// Ids de los gastos que el plan del mes concilió con una regla de Pagos fijos.
/** @param {any} plan */
export function fixedRecordIds(plan) {
  const ids = new Set()
  for (const o of Array.isArray(plan) ? plan : []) {
    if (o && o.kind === 'expense' && o.status === 'confirmed' && o.record?.id != null) ids.add(o.record.id)
  }
  return ids
}

// Reglas de gasto del plan, para reconocer sus pagos en los meses anteriores
// (el alquiler cargado a mano antes de crear la regla): sin inicio, fin ni
// omitidas, solo para conciliar la historia.
/** @param {any} plan */
function historyRules(plan) {
  const byId = new Map()
  for (const o of Array.isArray(plan) ? plan : []) {
    if (o && o.kind === 'expense' && o.rule?.id && !byId.has(o.rule.id)) byId.set(o.rule.id, { ...o.rule, startDate: null, endDate: null, skipped: [], paused: false })
  }
  return [...byId.values()]
}

// ¿Es un gasto fijo (no entra en el ritmo diario)?
/** @param {any} r @param {Set<any> | null} [fixedIds] */
export function isFixedExpense(r, fixedIds = null) {
  if (!r) return false
  if (r.recurringId) return true
  if (r.recurrence && r.recurrence !== 'Único') return true
  if (r.category === 'Deudas') return true
  return !!(fixedIds && r.id != null && fixedIds.has(r.id))
}

export function projectEndOfMonth({ incomes, expenses, activeMonth, pending = null, plan = null, now: nowArg = null }) {
  const now = nowArg == null ? new Date() : new Date(nowArg)
  const nowMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  // Período de las cifras (utils/period.js): en mes calendario, el mes de
  // siempre; con día de cobro o quincena, su rango. `daysInMonth` y `today`
  // cuentan días del período.
  const per = periodOf(activeMonth, { now })
  const pos = periodPosition(per, now)
  const daysInMonth = per.days
  const mode = pos.mode
  const today = pos.day
  const daysLeft = daysInMonth - today
  const inPer = (r) => typeof r?.date === 'string' && dateInPeriod(r.date, per)
  // Una quincena es media vara: los promedios de meses enteros se llevan a su largo.
  const histScale = per.half ? per.days / calendarPeriod(per.key).days : 1
  const pctElapsed = daysInMonth > 0 ? today / daysInMonth : 1
  const pendInc = mode === 'past' ? 0 : Math.max(0, Number(pending?.income) || 0)
  const pendExp = mode === 'past' ? 0 : Math.max(0, Number(pending?.expense) || 0)

  const sumMonth = (arr, m) => (arr || []).filter(r => r?.date?.startsWith(m)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const sumPer = (arr) => (arr || []).filter(inPer).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const curInc = sumPer(incomes)
  const curExp = sumPer(expenses)

  // Promedios de hasta 3 meses completos anteriores al mes en curso.
  // IMPORTANTE: cada promedio usa SOLO meses que tienen datos de ese tipo —
  // un mes con ingresos pero sin gastos registrados NO diluye el promedio de
  // gastos (típico al empezar a usar la app), y viceversa.
  // BUG FIX: antes esto usaba new Date().toISOString().slice(0,7) (mes en UTC),
  // mientras que `now`/`today` arriba se calculan en hora LOCAL. Para usuarios
  // al oeste de UTC (todo LATAM), cerca de medianoche UTC el mes en UTC ya
  // avanzó al mes siguiente mientras localmente todavía es el último día del
  // mes anterior — el mes activo (aún incompleto) se clasificaba como "mes
  // previo completo" en completeOrAll() y contaminaba el promedio histórico
  // con datos parciales. Se deriva del mismo `now` local para que ambos
  // cálculos coincidan siempre.
  const monthsOf = (arr) => [...new Set((arr || []).map(r => r?.date?.slice(0, 7)).filter(Boolean))].sort()
  const completeOrAll = (ms) => { const prev = ms.filter(m => m < nowMonth); return (prev.length ? prev : ms).slice(-3) }
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0
  const incMonths = completeOrAll(monthsOf(incomes))
  const expMonths = completeOrAll(monthsOf(expenses))
  const avgInc = avg(incMonths.map(m => sumMonth(incomes, m)))
  const avgExp = avg(expMonths.map(m => sumMonth(expenses, m)))
  const avgExpMonths = expMonths.filter(m => m < nowMonth).length

  // Lo variable: sin fijos (registros de reglas, recurrentes, cuotas de deuda,
  // conciliados por el plan). Promedio histórico solo de meses completos.
  const fixedIds = fixedRecordIds(plan)
  const sumVar = (m, ids) => (expenses || []).filter(r => r?.date?.startsWith(m) && !isFixedExpense(r, ids)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const prevExpMonths = expMonths.filter(m => m < nowMonth)
  const histRules = historyRules(plan)
  const avgVarExp = avg(prevExpMonths.map(m => sumVar(m, histRules.length ? fixedRecordIds(monthPlan(histRules, m, { expenses })) : null)))
  const curVar = (expenses || []).filter(r => inPer(r) && !isFixedExpense(r, fixedIds)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const curFixed = curExp - curVar

  // "Gasto diario · promedio hasta hoy": solo lo variable (el alquiler del día 1
  // no es un gasto diario).
  const dailyExp = today > 0 ? curVar / today : 0

  if (mode !== 'current') {
    const projInc = curInc + pendInc
    const projExp = Math.round(curExp + pendExp)
    return { mode, today, daysInMonth, daysLeft, pctElapsed, dailyExp, medianDaily: 0, paceBasis: 'none', curInc, curExp, curVar, curFixed, avgInc, avgExp, avgVarExp, avgExpMonths, pendingInc: pendInc, pendingExp: pendExp, projInc, refInc: projInc, projExp, projBal: projInc - projExp }
  }

  // Día típico (MEDIANA de los totales diarios del mes en curso, incluyendo días
  // en cero): robusto frente a cuentas grandes pagadas a inicio de mes (arriendo,
  // colegio, hipotecas). El promedio diario extrapolaba esas cuentas como si se
  // repitieran; la mediana representa un día normal (supermercado, transporte).
  const byDay = {}
  ;(expenses || []).forEach(r => {
    if (!inPer(r) || isFixedExpense(r, fixedIds)) return
    const d = periodDayIndex(per, r.date)
    if (d >= 1 && d <= today) byDay[d] = (byDay[d] || 0) + (Number(r.amount) || 0)
  })
  const dailyTotals = []
  for (let d = 1; d <= today; d++) dailyTotals.push(byDay[d] || 0)
  dailyTotals.sort((a, b) => a - b)
  const mid = Math.floor(dailyTotals.length / 2)
  const monthMedian = dailyTotals.length === 0 ? 0
    : dailyTotals.length % 2 ? dailyTotals[mid]
    : (dailyTotals[mid - 1] + dailyTotals[mid]) / 2
  // Con menos de una semana, el día típico sale de los meses anteriores.
  const useHistory = today < MIN_PACE_DAYS && prevExpMonths.length > 0
  const medianDaily = useHistory ? avgVarExp / calendarPeriod(per.key).days : monthMedian
  const paceBasis = useHistory ? 'history' : 'month'

  // Proyección de gasto = el MAYOR de:
  //  (a) lo ya gastado + día típico VARIABLE × días restantes + fijos pendientes
  //  (b) promedio histórico mensual                   (cuentas grandes aún pendientes)
  //  (c) lo ya gastado                                 (piso lógico)
  const paceTypical = curExp + medianDaily * daysLeft + pendExp
  const projExp = Math.round(Math.max(curExp, avgExp * histScale, paceTypical))
  // D-04: lo recibido + lo previsto, sin promedio (ver arriba).
  const projInc  = curInc + pendInc
  const refInc   = Math.max(projInc, avgInc || 0)
  const projBal  = projInc - projExp

  return { mode, today, daysInMonth, daysLeft, pctElapsed, dailyExp, medianDaily, paceBasis, curInc, curExp, curVar, curFixed, avgInc, avgExp, avgVarExp, avgExpMonths, pendingInc: pendInc, pendingExp: pendExp, projInc, refInc, projExp, projBal }
}
