// @ts-check
// src/utils/periodPlan.js — el plan de fijos (monthPlan) de un PERÍODO
// (utils/period.js). En mes calendario es exactamente monthPlan del mes; con
// "desde el día de cobro" o quincena, junta los meses que toca el período y
// deja solo las ocurrencias que caen adentro.
import { monthPlan } from './recurring.js'
import { periodOf, periodMonths, dateInPeriod } from './period.js'

/**
 * @param {any[]} rules @param {string} key 'AAAA-MM'
 * @param {{ incomes?: any[], expenses?: any[], today?: string | null, period?: import('./period.js').Period }} [opts]
 */
export function periodPlan(rules, key, opts = {}) {
  const { period, ...rest } = opts
  const p = period || periodOf(key, { now: rest.today || undefined })
  if (p.mode === 'calendar' && p.key === key) return monthPlan(rules, key, rest)
  const out = []
  for (const m of periodMonths(p)) for (const o of monthPlan(rules, m, rest)) if (dateInPeriod(o.date, p)) out.push(o)
  return out
}
