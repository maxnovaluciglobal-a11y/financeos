// @ts-check
// src/core/finance/income.js — ingreso de referencia (D6, 12-dic-2026).
//
// Quien trabaja por su cuenta (perfiles freelancer y pyme, policy.js
// INDEPENDENT_PROFILES) no tiene un sueldo fijo: un mes flojo o uno muy bueno
// no dicen cuánto gana. Para la carga de deuda, el margen para disfrutar y el
// ingreso que sugiere el asistente de Presupuestos se usa el PROMEDIO de los
// últimos `INCOME.averageMonths` meses completos con ingresos.

import { INCOME, isIndependentProfile } from './policy.js'

/** @param {string} ym 'YYYY-MM' @param {number} n */
function shiftMonth(ym, n) {
  const [y, m] = String(ym).split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Promedio de ingreso de los últimos meses completos anteriores a `activeMonth`
 * que tienen ingresos (sin movimientos de inversión). 0 sin historia.
 * @param {{ incomes?: any[], activeMonth: string, months?: number }} p
 */
export function averageMonthlyIncome({ incomes = [], activeMonth, months = INCOME.averageMonths }) {
  const keys = []
  for (let i = 1; i <= months; i++) keys.push(shiftMonth(activeMonth, -i))
  const totals = new Map(keys.map(k => [k, 0]))
  for (const r of Array.isArray(incomes) ? incomes : []) {
    if (!r || r.inv) continue
    const k = String(r.date || '').slice(0, 7)
    if (totals.has(k)) totals.set(k, (totals.get(k) || 0) + (Number(r.amount) || 0))
  }
  const withData = [...totals.values()].filter(v => v > 0)
  return withData.length ? withData.reduce((s, v) => s + v, 0) / withData.length : 0
}

/**
 * Ingreso de referencia del mes: para un perfil independiente, el promedio de
 * 3 meses (si hay historia); para el resto, `fallback` (el ingreso del mes que
 * ya usa quien llama, normalmente el proyectado).
 * @param {{ incomes?: any[], activeMonth: string, settings?: any, fallback?: number }} p
 */
export function referenceIncome({ incomes = [], activeMonth, settings = null, fallback = 0 }) {
  if (!isIndependentProfile(settings)) return Math.max(0, Number(fallback) || 0)
  const avg = averageMonthlyIncome({ incomes, activeMonth })
  return avg > 0 ? avg : Math.max(0, Number(fallback) || 0)
}
