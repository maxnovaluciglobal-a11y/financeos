// @ts-check
// src/core/finance/templateAlerts.js — alertas de plantilla (D6, 12-dic-2026).
//
// Cada plantilla (data/templates.js) trae 3 alertas en texto, que hasta ahora
// se guardaban en settings.templateAlerts y nunca se evaluaban (auditoría de
// reglas, inconsistencia #8). Acá cada alerta tiene su condición sobre las
// métricas del Coach (calcCoachMetrics). Las que la app no puede medir con
// los datos que tiene (gastos del negocio mezclados con los personales, qué
// parte del gasto cubre cada miembro de la pareja) quedan en null: no se
// muestran nunca en vez de mostrarse siempre.

import { EMERGENCY, SAVINGS, DEBT } from './policy.js'

const goal = (m) => Math.max(Number(m.savingsTarget ?? SAVINGS.targetRate) || 0, SAVINGS.floorRate)

/** @type {Record<string, ((m: any) => boolean) | null>} */
export const TEMPLATE_ALERT_CHECKS = {
  'tpl.personal.alert.0': (m) => m.monthlyIncome > 0 && m.savingsRate < goal(m),
  'tpl.personal.alert.1': (m) => m.entertainmentShare > 0.15,
  'tpl.personal.alert.2': (m) => !m.hasEmergencyGoal,

  'tpl.pareja.alert.0': (m) => m.educationShare > 0.15,
  'tpl.pareja.alert.1': (m) => !m.hasEmergencyGoal,
  'tpl.pareja.alert.2': null,

  'tpl.freelancer.alert.0': (m) => m.incomeAvg3 > 0 && m.monthlyIncome < m.incomeAvg3,
  'tpl.freelancer.alert.1': (m) => m.monthlyIncome > 0 && m.taxProvisionThisMonth <= 0,
  'tpl.freelancer.alert.2': (m) => m.emergencyFundMonths < (Number(m.emergencyTarget) || EMERGENCY.independentMonths),

  'tpl.pyme.alert.0': (m) => m.monthlyIncome > 0 && !m.ownerSalaryRecorded,
  'tpl.pyme.alert.1': null,
  'tpl.pyme.alert.2': (m) => m.monthlyIncome > 0 && m.taxProvisionThisMonth <= 0,

  'tpl.deudas.alert.0': (m) => m.debtLoad > DEBT.loadWarn,
  'tpl.deudas.alert.1': (m) => m.highRateDebts > 0,
  'tpl.deudas.alert.2': (m) => m.emergencyFundMonths < EMERGENCY.firstMonths,

  'tpl.ahorro.alert.0': (m) => m.goalsStalled > 0,
  'tpl.ahorro.alert.1': (m) => m.goalsCount > 0 && m.goalsWithoutDate > 0,
  'tpl.ahorro.alert.2': (m) => m.monthlyIncome > 0 && m.savingsRate < goal(m) && m.wantsShare > 0,

  'tpl.educador.alert.0': (m) => m.monthlyIncome > 0 && m.cashFlow <= 0,
  'tpl.educador.alert.1': (m) => m.monthlyExpense > m.monthlyIncome && m.monthlyIncome > 0,
  'tpl.educador.alert.2': (m) => m.goalsCount === 0,
}

/**
 * Claves de las alertas de la plantilla activa que se cumplen hoy.
 * @param {string|null|undefined} templateId
 * @param {any} metrics salida de calcCoachMetrics
 * @returns {string[]}
 */
export function activeTemplateAlerts(templateId, metrics) {
  if (!templateId || !metrics) return []
  const prefix = `tpl.${templateId}.alert.`
  return Object.entries(TEMPLATE_ALERT_CHECKS)
    .filter(([key, check]) => key.startsWith(prefix) && typeof check === 'function' && check(metrics))
    .map(([key]) => key)
}
