// @ts-check
// src/core/finance/emergency.js — base ÚNICA del fondo de emergencia.
//
// Antes (auditoría de reglas del 08-dic-2026, inconsistencia 1) cada pantalla
// medía "meses de gasto" contra una base distinta: el Coach y el IQ Score
// contra el gasto PROYECTADO del mes, Metas contra el promedio histórico y el
// Asesor contra lo registrado. El mismo fondo daba 2,1 meses en un lado y 3,4
// en otro. Ahora todos leen `emergencyMonthlyBase` y `emergencyMonths`.

import { EMERGENCY } from './policy.js'

/** @param {string} ym  'YYYY-MM' @param {number} n */
function shiftMonth(ym, n) {
  const [y, m] = String(ym).split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Categorías que no son gasto: lo que se aparta para invertir o ahorrar. */
const NOT_SPENDING = new Set(['Inversión', 'Ahorro', 'Ahorro/Inversión'])

/**
 * ¿Cuenta como gasto ESENCIAL para el fondo (D3)? Todo lo que no está marcado
 * 'Deseo', sin movimientos de inversión ni lo que se aparta para ahorrar.
 * @param {any} e
 */
export const isEssentialExpense = (e) => !!e && !e.inv && e.type !== 'Deseo' && !NOT_SPENDING.has(e.category)

/**
 * Gasto mensual de referencia (D3, 12-dic-2026): promedio del gasto ESENCIAL
 * de los últimos `EMERGENCY.baseMonths` meses COMPLETOS anteriores al mes
 * activo que tienen gastos. Sin historia, `fallback` (el gasto proyectado del
 * mes que calcula quien llama) por la parte ESENCIAL de lo registrado en el
 * mes activo; sin eso, 0.
 * @param {{ expenses?: any[], activeMonth: string, fallback?: number }} p
 * @returns {number}
 */
export function emergencyMonthlyBase({ expenses = [], activeMonth, fallback = 0 }) {
  const months = []
  for (let i = 1; i <= EMERGENCY.baseMonths; i++) months.push(shiftMonth(activeMonth, -i))
  const totals = new Map(months.map(m => [m, 0]))
  for (const e of Array.isArray(expenses) ? expenses : []) {
    if (!isEssentialExpense(e)) continue
    const k = String(e.date || '').slice(0, 7)
    if (totals.has(k)) totals.set(k, (totals.get(k) || 0) + (Number(e.amount) || 0))
  }
  const withData = [...totals.values()].filter(v => v > 0)
  if (withData.length) return withData.reduce((s, v) => s + v, 0) / withData.length
  let all = 0, essential = 0
  for (const e of Array.isArray(expenses) ? expenses : []) {
    if (!e || e.inv || String(e.date || '').slice(0, 7) !== activeMonth) continue
    const a = Number(e.amount) || 0
    all += a
    if (isEssentialExpense(e)) essential += a
  }
  const share = all > 0 ? essential / all : 1
  return Math.max(0, (Number(fallback) || 0) * share)
}

/**
 * Meses de gasto que cubre lo ahorrado en la meta de emergencia.
 * @param {{ saved?: unknown } | null | undefined} goal
 * @param {number} base  gasto mensual de referencia (emergencyMonthlyBase)
 */
export function emergencyMonths(goal, base) {
  const b = Number(base) || 0
  return goal && b > 0 ? (Number(goal.saved) || 0) / b : 0
}
