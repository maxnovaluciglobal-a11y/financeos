import { describe, it, expect } from 'vitest'
import {
  SAVINGS, BUDGET, DEBT, EMERGENCY, SUBSCRIPTIONS, WANTS,
  savingsRateLevel, debtLoadLevel, emergencyLevel, subscriptionsLevel,
  isHighRateDebt, wantsShareOfIncome, defaultExpenseType,
} from './policy.js'
import { COACH_CONFIG, calcCoachMetrics, evaluateCoach } from '../../data/coachRules.js'
import { BUDGET_WARN_PCT } from '../../utils/budgets.js'
import { BUDGET_ALERT_PCT } from '../localAlerts/plan.js'
import { NEEDS, DEFAULT_MODEL } from '../../pages/Budgets/budgetWizard.js'
import config from '../../config.js'
import { DEFAULT_SETTINGS } from '../db/index.js'

describe('policy: valores vigentes (cambiarlos es una decisión, ver docs/metodologia-financiera.md)', () => {
  it('fija los números', () => {
    expect(SAVINGS).toEqual({ goodRate: 0.20, minRate: 0.10 })
    expect(BUDGET).toEqual({ warnPct: 0.80, pushAlertPct: 0.90 })
    expect(DEBT).toEqual({ loadWarn: 0.30, loadHigh: 0.40, highRatePct: 15 })
    expect(EMERGENCY).toEqual({ targetMonths: 3, extendedMonths: 6, warnMonths: 1, baseMonths: 3 })
    expect(SUBSCRIPTIONS).toEqual({ lowPct: 0.03, highPct: 0.07, criticalPct: 0.12 })
    expect(WANTS).toEqual({ maxIncomePct: 0.30 })
  })

  it('el resto de la app lee los mismos números', () => {
    const th = COACH_CONFIG.thresholds
    expect(th.savingsRateGood).toBe(SAVINGS.goodRate)
    expect(th.savingsRateWarn).toBe(SAVINGS.minRate)
    expect(th.debtLoadWarn).toBe(DEBT.loadWarn)
    expect(th.debtLoadHigh).toBe(DEBT.loadHigh)
    expect(th.emergencyFundMonthsGood).toBe(EMERGENCY.targetMonths)
    expect(th.emergencyFundMonthsWarn).toBe(EMERGENCY.warnMonths)
    expect(th.subscriptionRatioWarn).toBe(SUBSCRIPTIONS.highPct)
    expect(th.subscriptionRatioHigh).toBe(SUBSCRIPTIONS.criticalPct)
    expect(BUDGET_WARN_PCT).toBe(BUDGET.warnPct)
    expect(BUDGET_ALERT_PCT).toBe(BUDGET.pushAlertPct)
  })

  it('no queda el ajuste muerto de 5 meses de fondo de emergencia', () => {
    expect(config.defaults).not.toHaveProperty('emergencyFundMonths')
    expect(DEFAULT_SETTINGS).not.toHaveProperty('emergencyFundMonths')
  })
})

describe('niveles', () => {
  it('ahorro: 20 % ok, 10 % atención, menos riesgo', () => {
    expect(savingsRateLevel(0.20)).toBe('ok')
    expect(savingsRateLevel(0.15)).toBe('attention')
    expect(savingsRateLevel(0.10)).toBe('attention')
    expect(savingsRateLevel(0.05)).toBe('risk')
    expect(savingsRateLevel(-0.1)).toBe('risk')
  })
  it('deuda: 30 % exacto es ok en todas partes', () => {
    expect(debtLoadLevel(0.30)).toBe('ok')
    expect(debtLoadLevel(0.35)).toBe('attention')
    expect(debtLoadLevel(0.40)).toBe('attention')
    expect(debtLoadLevel(0.41)).toBe('risk')
  })
  it('emergencia y suscripciones', () => {
    expect(emergencyLevel(3)).toBe('ok')
    expect(emergencyLevel(1)).toBe('attention')
    expect(emergencyLevel(0.5)).toBe('risk')
    expect(subscriptionsLevel(0.069)).toBe('ok')
    expect(subscriptionsLevel(0.07)).toBe('attention')
    expect(subscriptionsLevel(0.12)).toBe('risk')
  })
  it('deuda cara, deseos sobre el ingreso y tipo por categoría', () => {
    expect(isHighRateDebt({ rate: 15 })).toBe(false)
    expect(isHighRateDebt({ rate: 15.1 })).toBe(true)
    expect(wantsShareOfIncome({ wants: 300, income: 1000 })).toBeCloseTo(0.3)
    expect(wantsShareOfIncome({ wants: 300, income: 0 })).toBe(0)
    expect(defaultExpenseType('Entretención')).toBe('Deseo')
    expect(defaultExpenseType('Vivienda')).toBe('Necesidad')
    expect(defaultExpenseType(undefined)).toBe('Necesidad')
  })
  it('Educación es gusto en el asistente, el modelo por defecto y el tipo', () => {
    expect(NEEDS.has('Educación')).toBe(false)
    expect(DEFAULT_MODEL.find(r => r.category === 'Educación').need).toBe(false)
    expect(defaultExpenseType('Educación')).toBe('Deseo')
    expect(NEEDS.has('Educación hijos')).toBe(true)
  })
})

describe('Coach con la política', () => {
  const month = '2026-12'
  const settings = { activeMonth: month, currency: 'USD', language: 'es' }
  const base = { budgets: [], debts: [], goals: [], subs: [], settings }
  const inc = [{ date: `${month}-01`, amount: 1000 }]
  const ids = (m) => evaluateCoach(m).map(s => s.id)

  it('carga de deuda de 30 % exacto no es atención (antes sí en el Coach y no en el Asesor)', () => {
    const m = calcCoachMetrics({ ...base, incomes: inc, expenses: [], debts: [{ balance: 1000, minPayment: 300 }] })
    const out = ids({ ...m, debtLoad: 0.30 })
    expect(out).not.toContain('debt_warn')
    expect(ids({ ...m, debtLoad: 0.31 })).toContain('debt_warn')
    expect(ids({ ...m, debtLoad: 0.40 })).toContain('debt_warn')
    expect(ids({ ...m, debtLoad: 0.41 })).toContain('debt_high')
  })

  it('meta de emergencia creada sin ahorro: no dice "no se detectó una meta"', () => {
    const goals = [{ id: 1, name: 'Fondo de emergencia', target: 3000, saved: 0 }]
    const m = calcCoachMetrics({ ...base, goals, incomes: inc, expenses: [{ date: `${month}-02`, amount: 500, category: 'Vivienda' }] })
    const out = ids(m)
    expect(out).toContain('emergency_fund_empty')
    expect(out).not.toContain('emergency_fund_none')
  })

  it('metas por ritmo: una meta al 10 % con fecha lejana no está atrasada', () => {
    const goals = [{ id: 1, name: 'Viaje', target: 1000, saved: 100, targetDate: '2027-12', priority: 'Media' }]
    const m = calcCoachMetrics({ ...base, goals, incomes: inc, expenses: [{ date: `${month}-02`, amount: 500, category: 'Vivienda' }] })
    expect(m.goalsStalled).toBe(0)
    expect(m.goalsOnTrack).toBe(1)
  })

  it('metas por ritmo: si lo disponible no alcanza el aporte, está atrasada', () => {
    const goals = [{ id: 1, name: 'Auto', target: 10000, saved: 0, targetDate: month, priority: 'Media' }]
    const m = calcCoachMetrics({ ...base, goals, incomes: inc, expenses: [{ date: `${month}-02`, amount: 500, category: 'Vivienda' }] })
    expect(m.goalsStalled).toBe(1)
  })

  it('los gastos de inversión no cuentan para presupuestos excedidos', () => {
    const budgets = [{ category: 'Otros', limit: 100 }]
    const expenses = [{ date: `${month}-03`, amount: 500, category: 'Otros', inv: true }]
    const m = calcCoachMetrics({ ...base, budgets, incomes: inc, expenses })
    expect(m.budgetsExceeded).toBe(0)
  })
})
