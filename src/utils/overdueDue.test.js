// F-04 / P-15 (revisión 17-dic-2026): una cuota vencida sin confirmar es el
// "próximo pago" (no la fecha del mes siguiente) y los vencidos se cuentan
// igual que los "Vencido" de Próximos pagos.
import { describe, it, expect } from 'vitest'
import { monthPlan, overdueExpenses, nextDueOccurrence } from './recurring.js'
import { debtDueInfo, debtRuleId } from './recurringSources.js'
import { upcomingFromRules } from '../pages/Dashboard/dashboardModel.js'

function rule(id, kind, day, amount, extra = {}) {
  return { id, kind, source: 'manual', description: id, category: 'Otros', amountMode: 'fixed',
    amounts: [{ from: '2026-01', amount }], schedule: { freq: 'monthly', day, anchorDate: `2026-01-${String(day).padStart(2, '0')}` },
    startDate: '2026-01-01', autoConfirm: false, paused: false, skipped: [], ...extra }
}

const TODAY = '2026-12-17'
const cuota = rule(debtRuleId('d2'), 'expense', 5, 320000, { source: 'debt', sourceId: 'd2', description: 'Crédito de consumo' })
const tarjeta = rule(debtRuleId('d1'), 'expense', 15, 190000, { source: 'debt', sourceId: 'd1', description: 'Tarjeta de crédito' })
const arriendo = rule('arriendo', 'expense', 1, 800000)
const netflix = rule('netflix', 'expense', 28, 10000)
const sueldo = rule('sueldo', 'income', 1, 3000000)
const rules = [cuota, tarjeta, arriendo, netflix, sueldo]
// El arriendo ya se pagó; las dos cuotas y el sueldo quedaron sin confirmar.
const expenses = [{ id: 'e1', date: '2026-12-01', amount: 800000, category: 'Vivienda', description: 'arriendo', recurringId: 'arriendo', occurrenceDate: '2026-12-01' }]
const plan = monthPlan(rules, '2026-12', { incomes: [], expenses, today: TODAY })

describe('overdueExpenses', () => {
  it('cuenta solo gastos pendientes con fecha pasada del mes en curso', () => {
    const o = overdueExpenses(plan, TODAY)
    expect(o.count).toBe(2)
    expect(o.amount).toBe(510000)
    expect(o.items.map(i => i.ruleId).sort()).toEqual([debtRuleId('d1'), debtRuleId('d2')].sort())
  })
  it('coincide con los "Vencido" de Próximos pagos del Inicio', () => {
    const up = upcomingFromRules(rules, { incomes: [], expenses, today: TODAY, days: 7, limit: Infinity, includeOverdue: true }).items
    expect(up.filter(i => i.overdue).length).toBe(overdueExpenses(plan, TODAY).count)
  })
  it('sin vencidos devuelve cero', () => {
    expect(overdueExpenses(plan, '2026-12-01')).toEqual({ items: [], count: 0, amount: 0 })
    expect(overdueExpenses([], TODAY).count).toBe(0)
  })
})

describe('nextDueOccurrence (Pagos fijos, reglas activas)', () => {
  it('una cuota vencida sin confirmar es la próxima, no la del mes siguiente', () => {
    expect(nextDueOccurrence(cuota, TODAY, plan)).toEqual({ date: '2026-12-05', overdue: true })
  })
  it('confirmada, la próxima pasa al mes siguiente', () => {
    const paid = [...expenses, { id: 'e2', date: '2026-12-06', amount: 320000, category: 'Deudas', description: 'cuota', recurringId: cuota.id, occurrenceDate: '2026-12-05' }]
    const p2 = monthPlan(rules, '2026-12', { incomes: [], expenses: paid, today: TODAY })
    expect(nextDueOccurrence(cuota, TODAY, p2)).toEqual({ date: '2027-01-05', overdue: false })
  })
  it('omitida, también pasa al mes siguiente', () => {
    const skipped = { ...cuota, skipped: ['2026-12-05'] }
    const p2 = monthPlan([skipped], '2026-12', { incomes: [], expenses: [], today: TODAY })
    expect(nextDueOccurrence(skipped, TODAY, p2)).toEqual({ date: '2027-01-05', overdue: false })
  })
  it('una regla al día muestra su próxima fecha', () => {
    expect(nextDueOccurrence(netflix, TODAY, plan)).toEqual({ date: '2026-12-28', overdue: false })
  })
})

describe('debtDueInfo (Deudas y Modo Profesional)', () => {
  it('la tarjeta con la cuota del 15 vencida no dice "Próximo pago: 15 ene"', () => {
    expect(debtDueInfo({ id: 'd1', dueDate: '2027-01-15' }, { plan, today: TODAY })).toEqual({ date: '2026-12-15', overdue: true })
  })
  it('sin cuota vencida usa la fecha guardada', () => {
    expect(debtDueInfo({ id: 'd9', dueDate: '2027-01-15' }, { plan, today: TODAY })).toEqual({ date: '2027-01-15', overdue: false })
    expect(debtDueInfo({ id: 'd9' }, { plan, today: TODAY })).toBeNull()
  })
})
