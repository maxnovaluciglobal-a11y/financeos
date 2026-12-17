// src/data/coachRules.js
// Import de solo es.js (no del agregador translations.js con los 4 idiomas):
// esFallback de abajo solo se usa si evaluateCoach() se llama sin `t` (fallback
// de seguridad; en la app real siempre se pasa t() de useT()), así que nunca
// necesita otro idioma que español.
import { es } from '../i18n/es.js'
import { effectiveBudgetLimits, budgetStatus } from '../utils/budgets.js'
import { SAVINGS, BUDGET, DEBT, EMERGENCY, SUBSCRIPTIONS, savingsTarget, emergencyTargetMonths, debtLoadLevel, emergencyLevel, isHighRateDebt, minPaymentCoversInterest, isCardWithBalance } from '../core/finance/policy.js'
import { monthGoalStatuses } from '../pages/Goals/goalStatus.js'
import { fmtSignedMoney, fmtPct, currencySymbol, fmtDecimal } from '../utils/index.js'
import { personalDebtRatio, personalDebts } from '../utils/personal.js'
import { findEmergencyGoal } from '../utils/emergencyGoal.js'
import { emergencyMonthlyBase, emergencyMonths as coverMonths } from '../core/finance/emergency.js'
import { maskMoney } from '../utils/money.js'
import { projectEndOfMonth } from '../utils/projection.js'
import { pendingTotals } from '../utils/recurring.js'
import { monthSavingRate } from '../utils/monthLeft.js'
import { inPeriod, currentPeriodKey } from '../utils/period.js'
import { referenceIncome, averageMonthlyIncome } from '../core/finance/income.js'
import { isDebtFirstProfile, TAX_PROVISION_CATEGORIES } from '../core/finance/policy.js'
import { activeTemplateAlerts } from '../core/finance/templateAlerts.js'
// Motor de reglas del FinanceOS Coach
// Configurable sin tocar componentes React
// Cada regla: id, categoría, condición, severidad, mensaje, acción sugerida

export const COACH_CONFIG = {
  // Umbrales: alias de core/finance/policy.js (fuente única, auditoría de
  // reglas del 08-dic-2026). Se mantienen los nombres para no tocar a quien
  // los lee (IQ Score, Asesor, Coach).
  // Las metas ya no se marcan por porcentaje (antes < 25 %): se miden por
  // ritmo, como la página Metas (goalStatus.js).
  // Ahorro y fondo de emergencia: estos son los valores POR DEFECTO. Cada
  // persona tiene los suyos (meta de ahorro elegida, 6 meses si trabaja por su
  // cuenta) y las reglas leen m.savingsTarget y m.emergencyTarget.
  thresholds: {
    savingsRateGood:        SAVINGS.targetRate,
    savingsRateWarn:        SAVINGS.floorRate,
    subscriptionRatioWarn:  SUBSCRIPTIONS.highPct,
    subscriptionRatioHigh:  SUBSCRIPTIONS.criticalPct,
    budgetOverUsePct:       BUDGET.warnPct,
    budgetExceededPct:      1.00,   // gasto > límite = excedido (budgetStatus)
    // Carga de deuda: hasta 30 % incluido está bien (como el IQ Score y el Asesor).
    debtLoadWarn:           DEBT.loadWarn,
    debtLoadHigh:           DEBT.loadHigh,
    emergencyFundMonthsGood: EMERGENCY.targetMonths,
    emergencyFundMonthsWarn: EMERGENCY.firstMonths,
    backupDaysWarn:         14,     // sin backup en 14 días = atención
    backupDaysHigh:         30,     // sin backup en 30 días = warning
  },

  // Severidades disponibles: info | attention | warning
  severityColors: {
    info:       'var(--grn)',
    attention:  'var(--amb)',
    warning:    'var(--red)',
  },
}

// Plural real en vez de "meta(s)" / "mes(es)" (texto-ux P8, 30-nov-2026):
// la clave base lleva .one o .many según n.
export const pl = (key, n) => `${key}.${Number(n) === 1 ? 'one' : 'many'}`

// ── REGLAS ────────────────────────────────────────────────────────────────────
// Cada regla recibe `metrics` y retorna null si no aplica,
// o un objeto { id, category, severity, title, msg, action } si aplica

export const COACH_RULES = [

  // ── FLUJO DE CAJA ──────────────────────────────────────────────────────────
  {
    id: 'cashflow_positive',
    category: 'ccat.cashflow',
    evaluate: (m, tr) => m.cashFlow > 0 ? {
      severity: 'info',
      title: tr('cr.cashflowPos.title'),
      msg: tr('cr.cashflowPos.msg', { v: money(m, m.cashFlow) }),
      action: tr('cr.cashflowPos.action'),
    } : null,
  },
  {
    id: 'cashflow_negative',
    category: 'ccat.cashflow',
    evaluate: (m, tr) => m.cashFlow < 0 ? {
      severity: 'warning',
      title: tr('cr.cashflowNeg.title'),
      msg: tr('cr.cashflowNeg.msg', { v: money(m, Math.abs(m.cashFlow)) }),
      action: tr('cr.cashflowNeg.action'),
    } : null,
  },
  {
    id: 'no_income',
    category: 'ccat.cashflow',
    evaluate: (m, tr) => m.monthlyIncome === 0 ? {
      severity: 'attention',
      title: tr('cr.noIncome.title'),
      msg: tr('cr.noIncome.msg'),
      action: tr('cr.noIncome.action'),
    } : null,
  },

  // ── TASA DE AHORRO ─────────────────────────────────────────────────────────
  {
    id: 'savings_good',
    category: 'ccat.savings',
    evaluate: (m, tr) => m.monthlyIncome > 0 && m.savingsRate >= savingsGoal(m) - 1e-9 ? {
      severity: 'info',
      title: tr('cr.savGood.title'),
      msg: tr('cr.savGood.msg', { rate: pct(m.savingsRate), goal: pct(savingsGoal(m)) }),
      action: tr('cr.savGood.action'),
    } : null,
  },
  // Entre el piso y la meta: va en camino (D2 + D7). Antes no decía nada.
  {
    id: 'savings_on_way',
    category: 'ccat.savings',
    evaluate: (m, tr) => m.monthlyIncome > 0 && m.savingsRate >= SAVINGS.floorRate - 1e-9 && m.savingsRate < savingsGoal(m) - 1e-9 ? {
      severity: 'info',
      title: tr('cr.savOnWay.title'),
      msg: tr('cr.savOnWay.msg', { rate: pct(m.savingsRate), goal: pct(savingsGoal(m)) }),
      action: tr('cr.savOnWay.action'),
    } : null,
  },
  {
    id: 'savings_warn',
    category: 'ccat.savings',
    evaluate: (m, tr) => m.monthlyIncome > 0 && m.savingsRate >= 0 && m.savingsRate < SAVINGS.floorRate - 1e-9 ? {
      severity: 'attention',
      title: tr('cr.savWarn.title'),
      msg: tr('cr.savWarn.msg', { rate: pct(m.savingsRate), min: pct(SAVINGS.floorRate) }),
      action: tr('cr.savWarn.action'),
    } : null,
  },
  {
    id: 'savings_negative',
    category: 'ccat.savings',
    evaluate: (m, tr) => m.monthlyIncome > 0 && m.savingsRate < 0 ? {
      severity: 'warning',
      title: tr('cr.savNeg.title'),
      msg: tr('cr.savNeg.msg', { rate: pct(m.savingsRate) }),
      action: tr('cr.savNeg.action'),
    } : null,
  },

  // ── SUSCRIPCIONES ──────────────────────────────────────────────────────────
  {
    id: 'subscriptions_high',
    category: 'ccat.subs',
    evaluate: (m, tr) => m.subscriptionRatio >= COACH_CONFIG.thresholds.subscriptionRatioHigh ? {
      severity: 'warning',
      title: tr('cr.subsHigh.title'),
      msg: tr('cr.subsHigh.msg', { pct: pct(m.subscriptionRatio), m: money(m, m.subscriptionMonthly), a: money(m, m.subscriptionAnnual) }),
      action: tr('cr.subsHigh.action'),
    } : null,
  },
  {
    id: 'subscriptions_warn',
    category: 'ccat.subs',
    evaluate: (m, tr) => m.subscriptionRatio >= COACH_CONFIG.thresholds.subscriptionRatioWarn && m.subscriptionRatio < COACH_CONFIG.thresholds.subscriptionRatioHigh ? {
      severity: 'attention',
      title: tr('cr.subsWarn.title'),
      msg: tr('cr.subsWarn.msg', { pct: pct(m.subscriptionRatio), a: money(m, m.subscriptionAnnual) }),
      action: tr('cr.subsWarn.action'),
    } : null,
  },
  {
    id: 'subscriptions_info',
    category: 'ccat.subs',
    evaluate: (m, tr) => m.subscriptionCount > 0 && m.subscriptionRatio < COACH_CONFIG.thresholds.subscriptionRatioWarn ? {
      severity: 'info',
      title: tr('cr.subsInfo.title'),
      msg: tr(pl('cr.subsInfo.msg', m.subscriptionCount), { n: m.subscriptionCount, m: money(m, m.subscriptionMonthly), pct: pct(m.subscriptionRatio) }),
      action: null,
    } : null,
  },

  // ── PRESUPUESTOS ───────────────────────────────────────────────────────────
  {
    id: 'budget_exceeded',
    category: 'ccat.budgets',
    evaluate: (m, tr) => m.budgetsExceeded > 0 ? {
      severity: 'warning',
      title: tr(pl('cr.budExceeded.title', m.budgetsExceeded), { n: m.budgetsExceeded }),
      msg: tr(pl('cr.budExceeded.msg', m.budgetsExceeded), { n: m.budgetsExceeded }),
      action: tr('cr.budExceeded.action'),
    } : null,
  },
  {
    id: 'budget_near',
    category: 'ccat.budgets',
    evaluate: (m, tr) => m.budgetsNearLimit > 0 && m.budgetsExceeded === 0 ? {
      severity: 'attention',
      title: tr(pl('cr.budNear.title', m.budgetsNearLimit), { n: m.budgetsNearLimit }),
      msg: tr(pl('cr.budNear.msg', m.budgetsNearLimit), { n: m.budgetsNearLimit, pct: pct(BUDGET.warnPct) }),
      action: tr('cr.budNear.action'),
    } : null,
  },

  // ── DEUDAS ─────────────────────────────────────────────────────────────────
  {
    id: 'debt_high',
    category: 'ccat.debts',
    evaluate: (m, tr) => m.monthlyIncome > 0 && debtLoadLevel(m.debtLoad) === 'risk' ? {
      severity: 'warning',
      title: tr('cr.debtHigh.title'),
      msg: tr('cr.debtHigh.msg', { v: money(m, m.debtMonthlyPayments), pct: pct(m.debtLoad) }),
      action: tr('cr.debtHigh.action'),
    } : null,
  },
  {
    id: 'debt_warn',
    category: 'ccat.debts',
    evaluate: (m, tr) => m.monthlyIncome > 0 && debtLoadLevel(m.debtLoad) === 'attention' ? {
      severity: 'attention',
      title: tr('cr.debtWarn.title'),
      msg: tr('cr.debtWarn.msg', { pct: pct(m.debtLoad) }),
      action: tr('cr.debtWarn.action'),
    } : null,
  },

  // D4 (12-dic-2026): reglas nuevas de deuda.
  {
    id: 'debt_min_not_interest',
    category: 'ccat.debts',
    evaluate: (m, tr) => m.debtsNotCovering > 0 ? {
      severity: 'warning',
      title: tr('cr.debtMinInterest.title'),
      msg: tr(pl('cr.debtMinInterest.msg', m.debtsNotCovering), { n: m.debtsNotCovering }),
      action: tr('cr.debtMinInterest.action'),
    } : null,
  },
  {
    id: 'debt_before_invest',
    category: 'ccat.debts',
    evaluate: (m, tr) => m.highRateDebts > 0 && m.investedThisMonth > 0 ? {
      severity: 'attention',
      title: tr('cr.debtBeforeInvest.title'),
      msg: tr('cr.debtBeforeInvest.msg', { v: money(m, m.investedThisMonth) }),
      action: tr('cr.debtBeforeInvest.action'),
    } : null,
  },
  {
    // D6: perfil "Salir de deudas". Mientras quede deuda con tasa alta, cada
    // peso extra va a esa deuda antes que a metas que no sean el primer mes
    // de fondo de emergencia.
    id: 'debt_first',
    category: 'ccat.debts',
    evaluate: (m, tr) => m.debtFirst && m.highRateDebts > 0 ? {
      severity: 'attention',
      title: tr('cr.debtFirst.title'),
      msg: tr(pl('cr.debtFirst.msg', m.highRateDebts), { n: m.highRateDebts }),
      action: tr('cr.debtFirst.action'),
    } : null,
  },
  {
    id: 'card_pay_full',
    category: 'ccat.debts',
    evaluate: (m, tr) => m.cardsWithBalance > 0 ? {
      severity: 'attention',
      title: tr('cr.cardFull.title'),
      msg: tr(pl('cr.cardFull.msg', m.cardsWithBalance), { n: m.cardsWithBalance }),
      action: tr('cr.cardFull.action'),
    } : null,
  },

  // ── FONDO DE EMERGENCIA ────────────────────────────────────────────────────
  {
    id: 'emergency_fund_good',
    category: 'ccat.emergency',
    evaluate: (m, tr) => m.emergencyFundMonths >= emergencyGoalMonths(m) ? {
      severity: 'info',
      title: tr('cr.emGood.title'),
      msg: tr('cr.emGood.msg', { n: fmtDecimal(m.emergencyFundMonths), target: emergencyGoalMonths(m) }),
      action: null,
    } : null,
  },
  {
    id: 'emergency_fund_warn',
    category: 'ccat.emergency',
    // F-10 (18-dic-2026): la tarjeta dice el mismo nivel que la barra del fondo
    // de emergencia (emergencyLevel): antes la barra decía "Riesgo" y la
    // tarjeta "Atención" para el mismo colchón.
    evaluate: (m, tr) => m.emergencyFundMonths > 0 && m.emergencyFundMonths < emergencyGoalMonths(m) ? {
      severity: emergencyLevel(m.emergencyFundMonths, emergencyGoalMonths(m)) === 'risk' ? 'warning' : 'attention',
      title: tr('cr.emWarn.title'),
      msg: tr(pl('cr.emWarn.msg', m.emergencyFundMonths), { n: fmtDecimal(m.emergencyFundMonths), target: emergencyGoalMonths(m) }),
      action: tr('cr.emWarn.action'),
    } : null,
  },
  {
    id: 'emergency_fund_none',
    category: 'ccat.emergency',
    evaluate: (m, tr) => !m.hasEmergencyGoal && m.monthlyExpense > 0 ? {
      severity: 'warning',
      title: tr('cr.emNone.title'),
      msg: tr('cr.emNone.msg'),
      action: tr('cr.emNone.action'),
    } : null,
  },
  // La meta existe pero todavía sin ahorro: antes decía "No se detectó una meta".
  {
    id: 'emergency_fund_empty',
    category: 'ccat.emergency',
    evaluate: (m, tr) => m.hasEmergencyGoal && m.emergencyFundMonths === 0 && m.monthlyExpense > 0 ? {
      severity: 'attention',
      title: tr('cr.emEmpty.title'),
      msg: tr('cr.emEmpty.msg', { n: emergencyGoalMonths(m) }),
      action: tr('cr.emEmpty.action'),
    } : null,
  },

  // ── METAS ──────────────────────────────────────────────────────────────────
  {
    id: 'goals_progress_warn',
    category: 'ccat.goals',
    evaluate: (m, tr) => m.goalsStalled > 0 ? {
      severity: 'attention',
      title: tr(pl('cr.goalsWarn.title', m.goalsStalled), { n: m.goalsStalled }),
      msg: tr(pl('cr.goalsWarn.msg', m.goalsStalled), { n: m.goalsStalled }),
      action: tr('cr.goalsWarn.action'),
    } : null,
  },
  {
    id: 'goals_good',
    category: 'ccat.goals',
    evaluate: (m, tr) => m.goalsOnTrack > 0 && m.goalsStalled === 0 ? {
      severity: 'info',
      title: tr('cr.goalsGood.title'),
      msg: tr(pl('cr.goalsGood.msg', m.goalsOnTrack), { n: m.goalsOnTrack }),
      action: null,
    } : null,
  },

  // ── PERFIL (D6) ────────────────────────────────────────────────────────────
  // Las alertas de la plantilla activa que se cumplen hoy (templateAlerts.js).
  {
    id: 'profile_alerts',
    category: 'ccat.profile',
    evaluate: (m, tr) => Array.isArray(m.templateAlerts) && m.templateAlerts.length ? {
      severity: 'attention',
      title: tr('cr.profileAlerts.title'),
      msg: m.templateAlerts.map(k => tr(k)).join(' · '),
      action: tr('cr.profileAlerts.action'),
    } : null,
  },

  // ── BACKUP ─────────────────────────────────────────────────────────────────
  {
    id: 'backup_warn',
    category: 'ccat.backup',
    evaluate: (m, tr) => m.daysSinceBackup >= COACH_CONFIG.thresholds.backupDaysWarn && m.daysSinceBackup < COACH_CONFIG.thresholds.backupDaysHigh ? {
      severity: 'attention',
      title: tr('cr.backupWarn.title'),
      msg: tr('cr.backupWarn.msg', { n: m.daysSinceBackup }),
      action: tr('cr.backupWarn.action'),
    } : null,
  },
  {
    id: 'backup_high',
    category: 'ccat.backup',
    evaluate: (m, tr) => m.daysSinceBackup >= COACH_CONFIG.thresholds.backupDaysHigh ? {
      severity: 'warning',
      title: m.neverBackedUp ? tr('cr.backupNever.title') : tr('cr.backupHigh.title'),
      msg: m.neverBackedUp ? tr('cr.backupNever.msg') : tr('cr.backupHigh.msg', { n: m.daysSinceBackup }),
      action: tr('cr.backupHigh.action'),
    } : null,
  },
  {
    id: 'backup_ok',
    category: 'ccat.backup',
    evaluate: (m, tr) => m.daysSinceBackup >= 0 && m.daysSinceBackup < COACH_CONFIG.thresholds.backupDaysWarn ? {
      severity: 'info',
      title: tr('cr.backupOk.title'),
      msg: tr('cr.backupOk.msg', { n: m.daysSinceBackup }),
      action: null,
    } : null,
  },
]

// ── HELPERS ───────────────────────────────────────────────────────────────────
// Ocultar montos (T13): si la pantalla tiene los montos ocultos, las frases del
// diagnóstico reciben la máscara en vez de la cifra (Dashboard, Coach, Reportes).
function money(m, n) { return maskMoney(!!m.hideAmounts, fmtSignedMoney(n, m.sym)) }
const pct = (n) => fmtPct(n)
// Meta de ahorro y de fondo de la persona (con los valores por defecto si la
// métrica viene de una llamada vieja sin settings).
const savingsGoal = (m) => Math.max(Number(m.savingsTarget ?? SAVINGS.targetRate) || 0, SAVINGS.floorRate)
const emergencyGoalMonths = (m) => Number(m.emergencyTarget) || EMERGENCY.targetMonths

// ── EVALUADOR DE REGLAS ───────────────────────────────────────────────────────
// Fallback: si no se pasa t (p.ej. llamadas antiguas), resuelve las keys en español.
function esFallback(key, vars) {
  const str = es?.[key] ?? key
  if (!vars) return str
  return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

export function evaluateCoach(metrics, t) {
  const tr = t || esFallback
  const results = []
  for (const rule of COACH_RULES) {
    try {
      const result = rule.evaluate(metrics, tr)
      if (result) {
        results.push({ id: rule.id, category: tr(rule.category), categoryKey: rule.category, ...result })
      }
    } catch (e) {
      console.warn(`Coach rule ${rule.id} error:`, e)
    }
  }
  // Ordenar: warning primero, luego attention, luego info. Con `|| 2` el 0 de
  // warning caía al final y Panorama listaba dos "Atención" bajo "2 para
  // revisar" (barrido 2 de texto, 16-dic, A2).
  return sortSignalsBySeverity(results)
}

const SEVERITY_ORDER = { warning: 0, attention: 1, info: 2 }
export function sortSignalsBySeverity(signals) {
  const rank = s => SEVERITY_ORDER[s?.severity] ?? 2
  return [...(signals || [])].sort((a, b) => rank(a) - rank(b))
}

// ── CALCULADOR DE MÉTRICAS PARA EL COACH ─────────────────────────────────────
export function calcCoachMetrics({ incomes, expenses, budgets, debts, goals, subs, settings, plan = null, setAsides = [], today = null }) {
  // Mes activo y su período (utils/period.js): en mes calendario, el mes de
  // siempre; con día de cobro o quincena, el mismo rango que el Disponible.
  const activeMonth = settings?.activeMonth || currentPeriodKey()
  const sym = currencySymbol(settings?.currency, settings?.language)

  // Ingresos y gastos del mes activo
  const monthlyIncome  = incomes.filter(r => inPeriod(r.date, activeMonth)).reduce((s, r) => s + (r.amount || 0), 0)
  const monthlyExpense = expenses.filter(r => inPeriod(r.date, activeMonth)).reduce((s, r) => s + (r.amount || 0), 0)
  const cashFlow       = monthlyIncome - monthlyExpense
  // FIN-2: colchón y carga de deuda sobre el mes PROYECTADO (mismo criterio
  // que el IQ Score). La TASA DE AHORRO es la de toda la app (monthSavingRate,
  // QA pre-tiendas I3): lo registrado, igual que Inicio, Panorama, Reportes y
  // Modo Asesor, para que la cifra cuadre con los ingresos y gastos a la vista.
  // Ronda 3 (1-dic-2026): con el plan del mes (monthPlan), los fijos pendientes
  // y los ya pagados entran como en el IQ Score; sin él, el día 1 el alquiler
  // se extrapolaba al mes entero y el fondo de emergencia daba "0,0 meses".
  const ref = projectEndOfMonth({ incomes, expenses, activeMonth, plan, pending: plan ? pendingTotals(plan) : null })
  const refIncome  = ref.refInc
  const refExpense = ref.projExp
  const savingsRate    = monthSavingRate({ incomes, expenses, month: activeMonth })

  // Suscripciones
  const activeSubs = (subs || []).filter(s => s.status === 'active')
  const toMonthly = (amount, freq) => {
    const a = parseFloat(amount) || 0
    return freq === 'weekly' ? a * 4.33 : freq === 'quarterly' ? a / 3 : freq === 'annual' ? a / 12 : a
  }
  const toAnnual = (amount, freq) => {
    const a = parseFloat(amount) || 0
    return freq === 'weekly' ? a * 52 : freq === 'quarterly' ? a * 4 : freq === 'annual' ? a : a * 12
  }
  const subscriptionMonthly = activeSubs.reduce((s, sub) => s + toMonthly(sub.amount, sub.frequency), 0)
  const subscriptionAnnual  = activeSubs.reduce((s, sub) => s + toAnnual(sub.amount, sub.frequency), 0)
  const subscriptionRatio   = monthlyIncome > 0 ? subscriptionMonthly / monthlyIncome : 0
  const subscriptionCount   = activeSubs.length

  // Presupuestos
  const expByCat = {}
  // Sin gastos de inversión, como Presupuestos (countBudgetsExceeded).
  expenses.filter(r => inPeriod(r.date, activeMonth) && !r?.inv).forEach(e => {
    expByCat[e.category] = (expByCat[e.category] || 0) + e.amount
  })
  // Límite EFECTIVO (con rollover si está activo) — coincide con la página Presupuestos.
  const effLimits = effectiveBudgetLimits({ budgets, expenses, activeMonth, settings })
  const budgetsExceeded  = budgets.filter(b => budgetStatus(expByCat[b.category] || 0, effLimits[b.category] || 0).over).length
  const budgetsNearLimit = budgets.filter(b => budgetStatus(expByCat[b.category] || 0, effLimits[b.category] || 0).warn).length

  // Deudas — solo ámbito personal (excluye deudas de propiedad/inversión), mismo
  // cálculo que el score y el Modo Asesor (ver personalDebtRatio en utils/personal.js).
  // D6: un perfil independiente usa el ingreso promedio de 3 meses (income.js).
  const debtIncome = referenceIncome({ incomes, activeMonth, settings, fallback: refIncome })
  const { totalDebt, monthlyPayments: debtMonthlyPayments, ratio: debtLoad } = personalDebtRatio(debts, debtIncome)
  const ownDebts = personalDebts(debts).filter(d => (Number(d.balance) || 0) > 0)
  const highRateDebts = ownDebts.filter(d => isHighRateDebt(d, settings?.country)).length
  const debtsNotCovering = ownDebts.filter(d => !minPaymentCoversInterest(d)).length
  const cardsWithBalance = ownDebts.filter(isCardWithBalance).length
  const investedThisMonth = expenses.filter(r => inPeriod(r.date, activeMonth) && r.category === 'Inversión').reduce((s, r) => s + (Number(r.amount) || 0), 0)

  // Fondo de emergencia
  const emergencyGoal = findEmergencyGoal(goals)
  // Base única (core/finance/emergency.js): promedio de los últimos meses
  // completos; sin historia, el gasto proyectado del mes.
  const emergencyBase = emergencyMonthlyBase({ expenses, activeMonth, fallback: refExpense })
  const emergencyFundMonths = coverMonths(emergencyGoal, emergencyBase)

  // Metas
  // Por ritmo, igual que la página Metas: "atrasada" si lo disponible del mes
  // no alcanza el aporte que pide su fecha. Una meta sin fecha no cuenta ni
  // como atrasada ni como al día. D-07: misma función que Metas y Modo
  // Profesional (monthGoalStatuses), con los fijos por pagar del plan.
  const { statuses } = monthGoalStatuses({ goals: goals || [], incomes, expenses, setAsides, plan, activeMonth, today })
  const goalsStalled  = Object.values(statuses).filter(s => s === 'behind').length
  const goalsOnTrack  = Object.values(statuses).filter(s => s === 'onTrack' || s === 'done').length

  // Backup
  // M6 (QA): sin respaldo, `neverBackedUp` (el mensaje lo dice con palabras;
  // antes se veía el centinela "999 días").
  let daysSinceBackup = 999
  let neverBackedUp = true
  try {
    const lastBackup = localStorage.getItem('fos_last_backup')
    if (lastBackup) {
      neverBackedUp = false
      daysSinceBackup = Math.floor((Date.now() - new Date(lastBackup).getTime()) / 86400000)
    }
  } catch { /* sin acceso a localStorage: se asume que nunca hubo respaldo */ }

  // D6: datos para las alertas de la plantilla activa (templateAlerts.js).
  const monthExp = expenses.filter(r => inPeriod(r.date, activeMonth) && !r?.inv)
  const sumWhere = (pred) => monthExp.filter(pred).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const monthExpTotal = sumWhere(() => true)
  const shareOfIncome = (v) => (monthlyIncome > 0 ? v / monthlyIncome : 0)
  const goalList = Array.isArray(goals) ? goals : []
  const profile = {
    templateId: settings?.activeTemplateId || null,
    debtFirst: isDebtFirstProfile(settings),
    incomeAvg3: averageMonthlyIncome({ incomes, activeMonth }),
    taxProvisionThisMonth: sumWhere(r => TAX_PROVISION_CATEGORIES.has(r.category)),
    entertainmentShare: shareOfIncome(sumWhere(r => r.category === 'Entretención')),
    educationShare: shareOfIncome(sumWhere(r => String(r.category || '').startsWith('Educación'))),
    wantsShare: monthExpTotal > 0 ? sumWhere(r => r.type === 'Deseo') / monthExpTotal : 0,
    ownerSalaryRecorded: incomes.some(r => inPeriod(r.date, activeMonth) && r.category === 'Sueldo del dueño'),
    goalsCount: goalList.length,
    goalsWithoutDate: goalList.filter(g => !g?.targetDate).length,
  }

  const metrics = {
    sym, activeMonth,
    hideAmounts: !!settings?.hideAmounts,
    monthlyIncome, monthlyExpense, cashFlow, savingsRate, savingsTarget: savingsTarget(settings),
    subscriptionMonthly, subscriptionAnnual, subscriptionRatio, subscriptionCount,
    budgetsExceeded, budgetsNearLimit,
    totalDebt, debtMonthlyPayments, debtLoad, highRateDebts, debtsNotCovering, cardsWithBalance, investedThisMonth,
    emergencyFundMonths, emergencyBase, emergencyTarget: emergencyTargetMonths(settings), hasEmergencyGoal: !!emergencyGoal,
    goalsStalled, goalsOnTrack,
    daysSinceBackup, neverBackedUp,
    ...profile,
  }
  metrics.templateAlerts = activeTemplateAlerts(profile.templateId, metrics)
  return metrics
}
