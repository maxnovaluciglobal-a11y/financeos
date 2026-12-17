// Período de las cifras (decisión 3, 18-dic-2026): las cuentas del Inicio,
// Presupuestos y el cierre usan el mismo período. Con mes calendario (por
// defecto) todo queda como siempre; estos casos cubren día de cobro y quincena.
import { describe, it, expect, afterEach } from 'vitest'
import { monthLeft } from './monthLeft.js'
import { monthElapsed, budgetUsage } from './budgets.js'
import { periodOf, setPeriodPrefs } from './period.js'
import { homeMonthTotals, monthCloseDue } from '../pages/Dashboard/dashboardModel.js'
import { planConfirmations } from './recurringConfirm.js'

const PAY25 = { mode: 'payday', startDay: 25 }
const Q = { mode: 'quincena', startDay: 1 }
const inc = (date, amount) => ({ id: `i${date}`, date, amount, source: 'Sueldo', category: 'Sueldo' })
const exp = (date, amount, category = 'Comida') => ({ id: `e${date}${amount}`, date, amount, description: 'x', category })

afterEach(() => setPeriodPrefs({}))

describe('día de cobro (25)', () => {
  const incomes = [inc('2026-11-25', 1000), inc('2026-12-25', 1200)]
  const expenses = [exp('2026-11-24', 50), exp('2026-11-30', 100), exp('2026-12-10', 200), exp('2026-12-24', 30), exp('2026-12-26', 400)]

  it('Disponible cuenta del 25 al 24 del mes siguiente', () => {
    const per = periodOf('2026-12', { prefs: PAY25, now: '2026-12-20' })
    expect([per.start, per.end]).toEqual(['2026-11-25', '2026-12-24'])
    const m = monthLeft({ incomes, expenses, month: '2026-12', today: '2026-12-20', range: per })
    expect(m.income).toBe(1000)
    expect(m.spent).toBe(330) // 30-nov, 10-dic y 24-dic; el 24-nov y el 26-dic quedan fuera
    expect(m.left).toBe(670)
  })

  it('el ritmo del presupuesto avanza por días del período', () => {
    setPeriodPrefs({ periodMode: 'payday', periodStartDay: 25 })
    const e = monthElapsed('2026-12', new Date(2026, 11, 9))
    expect(e.days).toBe(30)           // 25-nov … 24-dic
    expect(e.day).toBe(15)
    expect(e.daysLeft).toBe(16)
    const u = budgetUsage({ budgets: [{ category: 'Comida', limit: 1000 }], expenses, activeMonth: '2026-12', settings: { periodMode: 'payday', periodStartDay: 25 } })
    expect(u.used).toBe(330)
  })

  it('el cierre de mes llega cuando empieza el período nuevo, no el 1 del calendario', () => {
    setPeriodPrefs({ periodMode: 'payday', periodStartDay: 5 })
    // cobro el 5: el período "2026-12" va del 5-dic al 4-ene
    expect(monthCloseDue({ activeMonth: '2026-12', now: new Date(2027, 0, 3), hasData: true })).toBe(false)
    expect(monthCloseDue({ activeMonth: '2026-12', now: new Date(2027, 0, 5), hasData: true })).toBe(true)
  })
})

describe('quincena', () => {
  const incomes = [inc('2027-02-01', 500), inc('2027-02-16', 500)]
  const expenses = [exp('2027-02-03', 100), exp('2027-02-15', 50), exp('2027-02-16', 70), exp('2027-02-27', 10)]

  it('en la segunda quincena compara contra la primera', () => {
    const t = homeMonthTotals({ incomes, expenses, activeMonth: '2027-02', now: new Date(2027, 1, 20), prefs: Q })
    expect(t.cur.totalInc).toBe(500)
    expect(t.cur.totalExp).toBe(80)
    expect(t.prev.totalInc).toBe(500)
    expect(t.prev.totalExp).toBe(150)
    expect(t.prevCutDay).toBe(5)
  })

  it('los presupuestos siguen midiendo el mes completo', () => {
    setPeriodPrefs({ periodMode: 'quincena' })
    const e = monthElapsed('2027-02', new Date(2027, 1, 20))
    expect(e.days).toBe(28)
    expect(e.day).toBe(20)
  })
})

describe('mes calendario por defecto: sin cambios', () => {
  it('Disponible del mes calendario', () => {
    const m = monthLeft({ incomes: [inc('2026-12-01', 900)], expenses: [exp('2026-11-30', 5), exp('2026-12-31', 100)], month: '2026-12', today: '2026-12-17' })
    expect(m.income).toBe(900)
    expect(m.spent).toBe(100)
  })
  it('cierre de mes el 1 del calendario', () => {
    expect(monthCloseDue({ activeMonth: '2026-12', now: new Date(2027, 0, 1), hasData: true })).toBe(true)
    expect(monthCloseDue({ activeMonth: '2026-12', now: new Date(2026, 11, 31), hasData: true })).toBe(false)
  })
})

describe('"Pagado" en un toque', () => {
  const rule = { id: 'r1', kind: 'expense', description: 'Arriendo', category: 'Vivienda', method: 'Débito', schedule: { freq: 'monthly', day: 5 }, amounts: [{ from: '2026-01', amount: 400 }] }
  it('registra el gasto con fecha de hoy aunque la ocurrencia haya vencido', () => {
    const w = planConfirmations([{ rule, date: '2026-12-05', paidToday: true }], [], new Map(), { today: '2026-12-17', now: 'x' })
    expect(w).toHaveLength(1)
    expect(w[0].record).toMatchObject({ date: '2026-12-17', occurrenceDate: '2026-12-05', amount: 400, category: 'Vivienda', method: 'Débito', recurringId: 'r1' })
  })
  it('sin paidToday mantiene la fecha de la ocurrencia (confirmar de siempre)', () => {
    const w = planConfirmations([{ rule, date: '2026-12-05' }], [], new Map(), { today: '2026-12-17', now: 'x' })
    expect(w[0].record.date).toBe('2026-12-05')
  })
})
