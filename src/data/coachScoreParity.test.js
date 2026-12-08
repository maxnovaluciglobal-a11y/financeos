// Paridad Coach = IQ Score (08-dic-2026). El Coach (calcCoachMetrics) y el IQ
// Score (useIqScore → calcFinancialScore) miden el fondo de emergencia y la
// carga de deuda sobre el MISMO mes proyectado, con los fijos pendientes del
// plan del mes. Antes del 1-dic el Coach proyectaba sin `pending`: el día 1 el
// alquiler se extrapolaba al mes entero y el sueldo previsto no contaba, así
// que el Coach decía "0,0 meses" o carga al 100 % mientras el score daba otra
// cosa. Esta prueba llama a las funciones reales de las dos pantallas.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { calcCoachMetrics } from './coachRules.js'
import { calcFinancialScore } from '../utils/financialScore.js'
import { iqScoreInputs } from '../hooks/useIqScore.js'
import { monthPlan } from '../utils/recurring.js'

const MONTH = '2026-11'
const d = (day) => `${MONTH}-${String(day).padStart(2, '0')}`

function rule(id, kind, day, amount, category) {
  return { id, kind, source: 'manual', description: id, category, amountMode: 'fixed',
    amounts: [{ from: '2026-01', amount }], schedule: { freq: 'monthly', day, anchorDate: `2026-01-${String(day).padStart(2, '0')}` },
    startDate: '2026-01-01', autoConfirm: false, paused: false, skipped: [] }
}

function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

function bothScreens({ incomes, expenses, debts, goals, rules, day }) {
  const now = new Date(2026, 10, day, 12)
  vi.useFakeTimers()
  vi.setSystemTime(now)
  const today = d(day)
  const p = iqScoreInputs({ incomes, expenses, setAsides: [], debts, goals, rules, activeMonth: MONTH, today })
  const score = calcFinancialScore({
    savingRate: p.savingRate, expenses: p.expenses, debts: p.debts, goals: p.goals, incomes: p.incomes,
    activeMonth: MONTH, syncEnabled: false, now: now.getTime(), pending: p.pending, plan: p.plan,
  })
  // El Coach arma el plan igual que su página (useCoachPlan en pages/Coach).
  const plan = monthPlan(rules, MONTH, { incomes, expenses, today })
  const coach = calcCoachMetrics({ incomes, expenses, budgets: [], debts, goals, subs: [], settings: { activeMonth: MONTH }, plan })
  return { score, coach }
}

afterEach(() => { vi.useRealTimers() })

describe('paridad Coach = IQ Score con fijos pendientes', () => {
  it('el día 2, antes del sueldo y con el alquiler pagado, los dos ven el mismo fondo de emergencia y la misma carga de deuda', () => {
    const rules = [rule('sueldo', 'income', 5, 2500, 'Sueldo'), rule('alquiler', 'expense', 1, 800, 'Vivienda')]
    const incomes = []
    const expenses = [{ id: 'e1', date: d(1), amount: 800, category: 'Vivienda', description: 'alquiler', recurringId: 'alquiler' }]
    const debts = [{ id: 1, balance: 5000, minPayment: 300, rate: 20 }]
    const goals = [{ id: 'g', name: 'Fondo de emergencia', target: 6000, saved: 3000 }]
    const { score, coach } = bothScreens({ incomes, expenses, debts, goals, rules, day: 2 })

    const em = score.breakdown.find(b => b.key === 'emergencyCushion')
    expect(coach.emergencyFundMonths).toBeGreaterThan(0)
    expect(coach.emergencyFundMonths).toBeCloseTo(em.months, 6)
    // El sueldo previsto cuenta: la carga es 300 / 2500, no el 100 %, y da los
    // mismos puntos que el IQ Score.
    expect(coach.debtLoad).toBeCloseTo(0.12, 6)
    expect(score.breakdown.find(b => b.key === 'debtLoad').pts).toBe(15)
  })

  it('con datos al azar (semilla fija), el fondo de emergencia del Coach coincide con el del IQ Score', () => {
    const r = rng(11)
    for (let i = 0; i < 200; i++) {
      const day = 1 + Math.floor(r() * 28)
      const rules = [rule('sueldo', 'income', 1 + Math.floor(r() * 28), 1000 + Math.round(r() * 3000), 'Sueldo'),
        rule('alquiler', 'expense', 1 + Math.floor(r() * 10), 300 + Math.round(r() * 900), 'Vivienda')]
      const expenses = []
      for (let k = 0; k < 6; k++) expenses.push({ id: `v${k}`, date: d(1 + Math.floor(r() * day)), amount: Math.round(r() * 15000) / 100, category: 'Alimentación' })
      const incomes = r() < 0.5 ? [] : [{ id: 'i1', date: d(1), amount: 500 + Math.round(r() * 1000) }]
      const goals = [{ id: 'g', name: 'Fondo de emergencia', target: 6000, saved: Math.round(r() * 6000) }]
      const { score, coach } = bothScreens({ incomes, expenses, debts: [], goals, rules, day })
      const em = score.breakdown.find(b => b.key === 'emergencyCushion')
      if (em.months == null) expect(coach.emergencyFundMonths ?? null).toBeNull()
      else expect(coach.emergencyFundMonths).toBeCloseTo(em.months, 6)
    }
  })
})
