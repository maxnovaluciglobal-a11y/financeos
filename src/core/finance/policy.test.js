import { describe, it, expect } from 'vitest'
import {
  SAVINGS, BUDGET, DEBT, EMERGENCY, SUBSCRIPTIONS, WANTS,
  savingsRateLevel, debtLoadLevel, emergencyLevel, subscriptionsLevel,
  isHighRateDebt, wantsShareOfIncome, defaultExpenseType,
  savingsTarget, emergencyTargetMonths, highRateThreshold, minPaymentCoversInterest,
  isExcellentSavings, CL_TMC, SPENDING_PLAN, spendingPlanSplit,
} from './policy.js'
import { personalDebtRatio } from '../../utils/personal.js'
import { COACH_CONFIG, calcCoachMetrics, evaluateCoach } from '../../data/coachRules.js'
import { BUDGET_WARN_PCT } from '../../utils/budgets.js'
import { BUDGET_ALERT_PCT } from '../localAlerts/plan.js'
import { NEEDS, DEFAULT_MODEL } from '../../pages/Budgets/budgetWizard.js'
import config from '../../config.js'
import { DEFAULT_SETTINGS } from '../db/index.js'

describe('policy: valores vigentes (cambiarlos es una decisión, ver docs/metodologia-financiera.md)', () => {
  it('fija los números', () => {
    // D2–D4, decisiones de Walter del 12-dic-2026.
    expect(SAVINGS).toEqual({ floorRate: 0.10, targetRate: 0.15, excellentRate: 0.20 })
    expect(BUDGET).toEqual({ warnPct: 0.80, pushAlertPct: 0.90 })
    expect(DEBT).toEqual({ loadWarn: 0.20, loadHigh: 0.35, highRatePct: 15 })
    expect(EMERGENCY).toEqual({ firstMonths: 1, targetMonths: 3, independentMonths: 6, baseMonths: 3 })
    expect(CL_TMC.ratePct).toBe(34.46)
    expect(SUBSCRIPTIONS).toEqual({ lowPct: 0.03, highPct: 0.07, criticalPct: 0.12 })
    // D1: el gasto sin culpa del plan de Sethi va de 20 a 35 % del ingreso.
    expect(WANTS).toEqual({ maxIncomePct: 0.35 })
    expect(SPENDING_PLAN.fixed).toEqual({ min: 0.50, max: 0.60, target: 0.55 })
    expect(SPENDING_PLAN.guiltFree).toEqual({ min: 0.20, max: 0.35, target: 0.30 })
  })

  it('el resto de la app lee los mismos números', () => {
    const th = COACH_CONFIG.thresholds
    expect(th.savingsRateGood).toBe(SAVINGS.targetRate)
    expect(th.savingsRateWarn).toBe(SAVINGS.floorRate)
    expect(th.debtLoadWarn).toBe(DEBT.loadWarn)
    expect(th.debtLoadHigh).toBe(DEBT.loadHigh)
    expect(th.emergencyFundMonthsGood).toBe(EMERGENCY.targetMonths)
    expect(th.emergencyFundMonthsWarn).toBe(EMERGENCY.firstMonths)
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
  it('ahorro (D2): meta 15 % por defecto, piso 10 %, excelente 20 %', () => {
    expect(savingsRateLevel(0.15)).toBe('ok')
    expect(savingsRateLevel(0.12)).toBe('attention')
    expect(savingsRateLevel(0.10)).toBe('attention')
    expect(savingsRateLevel(0.05)).toBe('risk')
    expect(savingsRateLevel(-0.1)).toBe('risk')
    expect(isExcellentSavings(0.20)).toBe(true)
    expect(isExcellentSavings(0.19)).toBe(false)
  })
  it('ahorro (D2): una sola meta configurable, la vieja savingGoalPct no cuenta', () => {
    expect(savingsTarget({})).toBe(0.15)
    expect(savingsTarget({ savingsTargetPct: 20 })).toBe(0.20)
    expect(savingsTarget({ savingsTargetPct: 0 })).toBe(0)
    expect(savingsTarget({ savingGoalPct: 25 })).toBe(0.15)
    expect(savingsRateLevel(0.18, 0.20)).toBe('attention')
    expect(savingsRateLevel(0.20, 0.20)).toBe('ok')
    // Una meta por debajo del piso no vuelve "ok" un ahorro del 5 %.
    expect(savingsRateLevel(0.05, 0)).toBe('risk')
  })
  it('plan de gasto consciente (D1): la meta de 15 % = inversión 10 + metas 5, y el resto 55:30', () => {
    const p = spendingPlanSplit(1000, 0.15)
    expect(p.payYourself).toBeCloseTo(150)
    expect(p.invest).toBeCloseTo(100)
    expect(p.goals).toBeCloseTo(50)
    expect(p.fixed).toBeCloseTo(550)
    expect(p.guiltFree).toBeCloseTo(300)
    const low = spendingPlanSplit(1000, 0.05)
    expect(low.invest).toBeCloseTo(50)
    expect(low.goals).toBeCloseTo(0)
  })
  it('deuda (D4): consumo, atención desde 20 % y alta desde 35 %', () => {
    expect(debtLoadLevel(0.19)).toBe('ok')
    expect(debtLoadLevel(0.20)).toBe('attention')
    expect(debtLoadLevel(0.349)).toBe('attention')
    expect(debtLoadLevel(0.35)).toBe('risk')
  })
  it('deuda (D4): la hipoteca no entra en la carga de consumo', () => {
    const debts = [{ debtType: 'Hipoteca', balance: 90000, minPayment: 500 }, { debtType: 'Tarjeta', balance: 1000, minPayment: 100 }]
    const r = personalDebtRatio(debts, 1000)
    expect(r.ratio).toBeCloseTo(0.1)
    expect(r.monthlyPayments).toBe(600)
  })
  it('deuda (D4): tasa cara por país; Chile contra la TMC', () => {
    expect(highRateThreshold('CL')).toBeCloseTo(17.23)
    expect(highRateThreshold('AR')).toBe(null)
    expect(highRateThreshold('MX')).toBe(15)
    expect(isHighRateDebt({ rate: 17 }, 'CL')).toBe(false)
    expect(isHighRateDebt({ rate: 18 }, 'CL')).toBe(true)
    expect(isHighRateDebt({ rate: 80 }, 'AR')).toBe(false)
    // La tarjeta con saldo e interés es cara en todos los países.
    expect(isHighRateDebt({ debtType: 'Tarjeta', balance: 100, rate: 60 }, 'AR')).toBe(true)
  })
  it('deuda (D4): el mínimo que no cubre el interés', () => {
    // 1.000 al 60 % anual ≈ 39,9 al mes de interés.
    expect(minPaymentCoversInterest({ balance: 1000, minPayment: 30, rate: 60 })).toBe(false)
    expect(minPaymentCoversInterest({ balance: 1000, minPayment: 50, rate: 60 })).toBe(true)
    expect(minPaymentCoversInterest({ balance: 1000, minPayment: 10, rate: 0 })).toBe(true)
  })
  it('emergencia (D3): escalonado 1/3/6 según el perfil', () => {
    expect(emergencyTargetMonths({})).toBe(3)
    expect(emergencyTargetMonths({ activeTemplateId: 'freelancer' })).toBe(6)
    expect(emergencyTargetMonths({ activeTemplateId: 'pyme' })).toBe(6)
    expect(emergencyLevel(3)).toBe('ok')
    expect(emergencyLevel(3, 6)).toBe('attention')
    expect(emergencyLevel(1)).toBe('attention')
    expect(emergencyLevel(0.5)).toBe('risk')
  })
  it('suscripciones', () => {
    expect(subscriptionsLevel(0.069)).toBe('ok')
    expect(subscriptionsLevel(0.07)).toBe('attention')
    expect(subscriptionsLevel(0.12)).toBe('risk')
  })
  it('deuda cara, deseos sobre el ingreso y tipo por categoría', () => {
    expect(isHighRateDebt({ rate: 14.9 })).toBe(false)
    expect(isHighRateDebt({ rate: 15 })).toBe(true)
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

  it('carga de deuda con los mismos cortes que el Asesor y el IQ Score (D4)', () => {
    const m = calcCoachMetrics({ ...base, incomes: inc, expenses: [], debts: [{ balance: 1000, minPayment: 300 }] })
    expect(ids({ ...m, debtLoad: 0.19 })).not.toContain('debt_warn')
    expect(ids({ ...m, debtLoad: 0.20 })).toContain('debt_warn')
    expect(ids({ ...m, debtLoad: 0.34 })).toContain('debt_warn')
    expect(ids({ ...m, debtLoad: 0.35 })).toContain('debt_high')
  })

  it('reglas nuevas de deuda (D4): mínimo que no cubre interés, tarjeta y deuda cara antes de invertir', () => {
    const debts = [{ debtType: 'Tarjeta', creditor: 'Banco', balance: 1000, minPayment: 20, rate: 60 }]
    const expenses = [{ date: `${month}-04`, amount: 200, category: 'Inversión' }]
    const out = ids(calcCoachMetrics({ ...base, incomes: inc, expenses, debts }))
    expect(out).toContain('debt_min_not_interest')
    expect(out).toContain('card_pay_full')
    expect(out).toContain('debt_before_invest')
    const clean = ids(calcCoachMetrics({ ...base, incomes: inc, expenses: [], debts: [{ debtType: 'Crédito', balance: 1000, minPayment: 100, rate: 8 }] }))
    expect(clean).not.toContain('debt_min_not_interest')
    expect(clean).not.toContain('card_pay_full')
    expect(clean).not.toContain('debt_before_invest')
  })

  it('perfil deudas (D6): modo deuda primero solo con deuda cara', () => {
    const debts = [{ debtType: 'Crédito', creditor: 'Banco', balance: 1000, minPayment: 100, rate: 40 }]
    const deudas = { ...settings, activeTemplateId: 'deudas' }
    expect(ids(calcCoachMetrics({ ...base, settings: deudas, incomes: inc, expenses: [], debts }))).toContain('debt_first')
    expect(ids(calcCoachMetrics({ ...base, incomes: inc, expenses: [], debts }))).not.toContain('debt_first')
    const cheap = [{ ...debts[0], rate: 5 }]
    expect(ids(calcCoachMetrics({ ...base, settings: deudas, incomes: inc, expenses: [], debts: cheap }))).not.toContain('debt_first')
  })

  it('perfil freelancer (D6): carga de deuda sobre el ingreso promedio de 3 meses y alertas de plantilla', () => {
    const fl = { ...settings, activeTemplateId: 'freelancer' }
    const incomes = [
      { date: '2026-09-01', amount: 2000 }, { date: '2026-10-01', amount: 2000 }, { date: '2026-11-01', amount: 2000 },
      { date: `${month}-01`, amount: 500 },
    ]
    const debts = [{ debtType: 'Crédito', balance: 3000, minPayment: 200, rate: 8 }]
    const m = calcCoachMetrics({ ...base, settings: fl, incomes, expenses: [], debts })
    expect(m.debtLoad).toBeCloseTo(0.10) // 200 / 2000, no 200 / 500
    expect(m.templateAlerts).toEqual(expect.arrayContaining(['tpl.freelancer.alert.0', 'tpl.freelancer.alert.1']))
    expect(ids(m)).toContain('profile_alerts')
    const personal = calcCoachMetrics({ ...base, incomes, expenses: [], debts })
    expect(personal.templateAlerts).toEqual([])
  })

  it('ahorro entre el piso y la meta: va en camino (D2)', () => {
    const m = calcCoachMetrics({ ...base, incomes: inc, expenses: [{ date: `${month}-02`, amount: 880, category: 'Vivienda' }] })
    expect(ids(m)).toContain('savings_on_way')
    expect(ids(m)).not.toContain('savings_good')
    expect(ids({ ...m, savingsTarget: 0.10 })).toContain('savings_good')
  })

  it('el fondo de emergencia de un perfil independiente pide 6 meses (D3)', () => {
    const m = calcCoachMetrics({ ...base, settings: { ...settings, activeTemplateId: 'freelancer' }, incomes: inc, expenses: [] })
    expect(m.emergencyTarget).toBe(6)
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
