// @ts-check
// src/utils/availableBreakdown.js — el «Disponible del mes» como una resta a la
// vista (benchmark de mercado 18-dic-2026, Finanzas P1; Fase 1, punto 1.1).
//
// No es otra cuenta: envuelve monthLeft() (utils/monthLeft.js), LA definición
// de toda la app, y devuelve sus tramos en el orden en que se restan:
//
//   Ingresos cobrados − Gastos registrados − Pagos fijos que faltan
//   − Apartado para metas e inversión = Disponible del mes
//
// La cifra del Inicio (dashboardModel.homeMonthTotals), la hoja «Cómo se
// calcula», el Cierre de mes y Cierre del mes (CashFlow) salen de aquí; el
// test de paridad (availableBreakdown.test.js) lo vigila con las personas del
// demo. `total` es exactamente monthLeft().left.
//
// Lo que NO entra se devuelve aparte (`excluded`), para mostrarlo en gris con
// su motivo: los ingresos fijos que todavía no llegaron (monthLeft no cuenta
// plata que no llegó) y el flujo de inversiones y propiedades (`r.inv`).
//
// Respeta el período elegido (utils/period.js): `period` es un período ya
// resuelto; sin él, el de `month` con las preferencias fijadas.
import { monthLeft } from './monthLeft.js'
import { pendingTotals } from './recurring.js'
import { roundCents } from './monthFigures.js'
import { periodOf, dateInPeriod } from './period.js'

/** @typedef {{ key: 'income' | 'spent' | 'pendingFixed' | 'setAside', op: '+' | '-', amount: number, count: number, page: string, filter?: string }} BreakdownLine */
/** @typedef {{ key: 'pendingIncome' | 'inv', amount: number, count: number, page: string }} ExcludedLine */

/** @param {Date | string | null | undefined} today */
function ymdOf(today) {
  if (typeof today === 'string' && /^\d{4}-\d{2}-\d{2}/.test(today)) return today.slice(0, 10)
  const d = today instanceof Date ? today : new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * @param {{ incomes?: any[], expenses?: any[], setAsides?: any[], plan?: any[] | null,
 *   month?: string, today?: Date | string | null }} data
 *   Las listas pueden traer movimientos `inv`: no entran en la cuenta y se
 *   informan en `excluded`.
 * @param {any} [period] período resuelto (utils/period.js)
 */
export function availableBreakdown(data, period = null) {
  const { incomes = [], expenses = [], setAsides = [], plan = null, today = null } = data || {}
  const per = period || periodOf(String(data?.month || ''), { now: today || undefined })
  const month = data?.month || per.key
  const figures = monthLeft({ incomes, expenses, setAsides, month, plan, today, range: per })

  /** @type {BreakdownLine[]} */
  const lines = [
    { key: 'income', op: '+', amount: figures.income, count: figures.incCount, page: 'movements', filter: 'income' },
    { key: 'spent', op: '-', amount: figures.spent, count: figures.expCount, page: 'movements', filter: 'expense' },
    { key: 'pendingFixed', op: '-', amount: figures.pendingFixed, count: figures.pendingFixedCount, page: 'recurring' },
    { key: 'setAside', op: '-', amount: figures.setAside, count: figures.setAsideCount, page: 'goals' },
  ]

  /** @type {ExcludedLine[]} */
  const excluded = []
  // Ingresos fijos que faltan: mismo criterio que los fijos de gasto (solo
  // ocurrencias `pending` del período, que todavía no terminó).
  if (Array.isArray(plan) && plan.length && per.end >= ymdOf(today)) {
    const own = plan.filter(o => o && o.kind === 'income' && typeof o.date === 'string' && dateInPeriod(o.date, per))
    const p = pendingTotals(own)
    if (p.income > 0) excluded.push({ key: 'pendingIncome', amount: p.income, count: p.count, page: 'recurring' })
  }
  // Inversiones y propiedades: su flujo neto del período, aparte.
  let inv = 0, invCount = 0
  for (const [rows, sign] of /** @type {[any[], number][]} */ ([[incomes, 1], [expenses, -1]])) {
    for (const r of rows || []) {
      if (!r?.inv || typeof r.date !== 'string' || !dateInPeriod(r.date, per)) continue
      inv += sign * (Number(r.amount) || 0)
      invCount++
    }
  }
  if (invCount > 0) excluded.push({ key: 'inv', amount: roundCents(inv), count: invCount, page: 'movements' })

  return { total: figures.left, lines, excluded, period: per, month, figures }
}

/** La resta de los tramos (para comprobar que la escalera cuadra con `total`). */
/** @param {{ lines: BreakdownLine[] }} b */
export const ladderTotal = (b) => roundCents(b.lines.reduce((s, l) => s + (l.op === '+' ? l.amount : -l.amount), 0))
