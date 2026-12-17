// D-07 (revisión 17-dic-2026): el estado de cada meta es el mismo en Metas,
// Modo Profesional, Diagnóstico (Coach) e IQ Score. Antes Metas descontaba los
// fijos por pagar y Modo Profesional y el Coach no: la misma meta salía
// "Atrasada" en Metas y "al día" en Modo Profesional.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { monthGoalStatuses, goalStatuses, paceBudget } from './goalStatus.js'
import { monthLeft } from '../../utils/monthLeft.js'
import { monthPlan } from '../../utils/recurring.js'
import { calcCoachMetrics } from '../../data/coachRules.js'
import { iqScoreInputs } from '../../hooks/useIqScore.js'
import { calcTrafficLight } from '../Advisor/trafficLight.js'

const here = dirname(fileURLToPath(import.meta.url))
const MONTH = '2026-12'
const TODAY = '2026-12-10'

function rule(id, kind, day, amount) {
  return { id, kind, source: 'manual', description: id, category: 'Vivienda', amountMode: 'fixed',
    amounts: [{ from: '2026-01', amount }], schedule: { freq: 'monthly', day, anchorDate: `2026-01-${String(day).padStart(2, '0')}` },
    startDate: '2026-01-01', autoConfirm: false, paused: false, skipped: [] }
}

// Ingreso registrado 3.000; un fijo de 2.500 que vence el 20 todavía falta.
// La meta pide 1.000 al mes: sin el fijo "entra", con el fijo no.
const rules = [rule('arriendo', 'expense', 20, 2500)]
const incomes = [{ id: 'i1', date: `${MONTH}-01`, amount: 3000, source: 'Sueldo' }]
const expenses = []
const goals = [{ id: 'g1', name: 'Viaje', target: 12000, saved: 0, targetDate: '2027-11', priority: 'Alta' }]

afterEach(() => { vi.useRealTimers() })

function screens() {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 10, 12))
  const plan = monthPlan(rules, MONTH, { incomes, expenses, today: TODAY })
  // Metas y Modo Profesional llaman a monthGoalStatuses con el plan del mes.
  const shared = monthGoalStatuses({ goals, incomes, expenses, setAsides: [], plan, activeMonth: MONTH, today: TODAY })
  const coach = calcCoachMetrics({ incomes, expenses, budgets: [], debts: [], goals, subs: [], settings: { activeMonth: MONTH }, plan, today: TODAY })
  const iq = iqScoreInputs({ incomes, expenses, setAsides: [], debts: [], goals, rules, activeMonth: MONTH, today: TODAY })
  const advisor = calcTrafficLight({ savingRate: 0.2, savingTarget: 0.2, debtRatio: 0, mBalance: 3000, pendingFixed: 2500, sym: '$',
    goals, goalStatus: shared.statuses, budgets: [], overBudgetCount: 0, debtDue: [] }, (k) => k).find(s => s.id === 'goals')
  return { plan, shared, coach, iq, advisor }
}

describe('paridad del estado de metas (D-07)', () => {
  it('Metas, Modo Profesional, Diagnóstico e IQ Score ven la misma meta atrasada', () => {
    const { shared, coach, iq, advisor } = screens()
    expect(shared.statuses.g1).toBe('behind')
    expect(coach.goalsStalled).toBe(1)
    expect(coach.goalsOnTrack).toBe(0)
    expect(iq.goalAvailable).toBe(shared.available)
    expect(advisor.value).toBe('0/1')
  })

  it('la cuenta compartida descuenta los fijos por pagar (lo que antes hacía solo Metas)', () => {
    const { plan, shared } = screens()
    const withPlan = paceBudget(monthLeft({ incomes, expenses, setAsides: [], month: MONTH, plan, today: TODAY }))
    const withoutPlan = paceBudget(monthLeft({ incomes, expenses, setAsides: [], month: MONTH }))
    expect(shared.available).toBe(withPlan)
    expect(withPlan).toBe(500)
    // Sin el plan (el cálculo viejo de Modo Profesional y del Coach) la meta salía al día.
    expect(goalStatuses(goals, { activeMonth: MONTH, available: withoutPlan }).g1).toBe('onTrack')
  })

  it('ninguna de las pantallas arma su propio estado de metas', () => {
    for (const rel of ['./index.jsx', '../Advisor/index.jsx', '../../data/coachRules.js']) {
      const src = readFileSync(join(here, rel), 'utf8')
      expect(src, rel).toMatch(/monthGoalStatuses\(/)
      expect(src, rel).not.toMatch(/[^h]goalStatuses\(/)
    }
  })
})
