import { describe, it, expect } from 'vitest'
import { TEMPLATES } from '../../data/templates.js'
import { TEMPLATE_ALERT_CHECKS, activeTemplateAlerts } from './templateAlerts.js'

const base = {
  monthlyIncome: 1000, monthlyExpense: 800, cashFlow: 200, savingsRate: 0.2, savingsTarget: 0.15,
  entertainmentShare: 0, educationShare: 0, hasEmergencyGoal: true, emergencyFundMonths: 6, emergencyTarget: 6,
  incomeAvg3: 1000, taxProvisionThisMonth: 150, ownerSalaryRecorded: true, debtLoad: 0, highRateDebts: 0,
  goalsStalled: 0, goalsCount: 1, goalsWithoutDate: 0, wantsShare: 0.2,
}

describe('alertas de plantilla (D6, inconsistencia #8)', () => {
  it('cada alerta de cada plantilla tiene una entrada (condición o null explícito)', () => {
    for (const t of TEMPLATES) for (const key of t.alerts) expect(TEMPLATE_ALERT_CHECKS).toHaveProperty(key)
  })
  it('con todo en orden no se dispara ninguna', () => {
    for (const t of TEMPLATES) expect(activeTemplateAlerts(t.id, base)).toEqual([])
  })
  it('freelancer: mes bajo el promedio, sin provisión de impuestos, fondo bajo 6 meses', () => {
    const m = { ...base, monthlyIncome: 700, taxProvisionThisMonth: 0, emergencyFundMonths: 4 }
    expect(activeTemplateAlerts('freelancer', m)).toEqual(['tpl.freelancer.alert.0', 'tpl.freelancer.alert.1', 'tpl.freelancer.alert.2'])
  })
  it('deudas: carga sobre 20 %, deuda cara y menos de 1 mes de fondo', () => {
    const m = { ...base, debtLoad: 0.25, highRateDebts: 1, emergencyFundMonths: 0.5 }
    expect(activeTemplateAlerts('deudas', m)).toEqual(['tpl.deudas.alert.0', 'tpl.deudas.alert.1', 'tpl.deudas.alert.2'])
  })
  it('personal: ahorro bajo la meta del usuario (no un 20 % fijo)', () => {
    expect(activeTemplateAlerts('personal', { ...base, savingsRate: 0.16 })).toEqual([])
    expect(activeTemplateAlerts('personal', { ...base, savingsRate: 0.12 })).toEqual(['tpl.personal.alert.0'])
  })
  it('sin plantilla o con una que no se puede medir, nada', () => {
    expect(activeTemplateAlerts(null, base)).toEqual([])
    expect(TEMPLATE_ALERT_CHECKS['tpl.pyme.alert.1']).toBeNull()
  })
})
