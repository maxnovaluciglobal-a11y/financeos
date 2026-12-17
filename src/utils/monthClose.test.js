// Revisión integral (17-dic-2026, F-06 / D-04, decisión de Walter): Cierre del
// mes y el Inicio leen el mismo mes. (1) El % de gastos fijos se mide contra los
// ingresos TOTALES del mes, nunca solo contra los ingresos fijos (el "424,9 %"
// de la auditoría). (2) La proyección del ingreso es lo recibido + lo previsto,
// la misma regla del Inicio, así que en un "mes difícil" los dos dicen lo mismo.
import { describe, it, expect } from 'vitest'
import { fixedShareOfIncome } from './monthClose.js'
import { projectEndOfMonth } from './projection.js'
import { monthLeft } from './monthLeft.js'
import { pendingTotals } from './recurring.js'
import { fmtPct } from './index.js'

describe('gastos fijos contra los ingresos del mes (F-06)', () => {
  it('el caso de la auditoría: 2.039.600 de fijos ya no da 424,9 %', () => {
    // Antes: 2.039.600 ÷ 480.000 (solo el ingreso FIJO) = 424,9 %.
    const old = 2039600 / 480000
    expect(fmtPct(old)).toMatch(/424/)
    // Ahora: contra el ingreso total del mes (sueldo + honorarios variables).
    const share = fixedShareOfIncome(2039600, 2800000)
    expect(share.over).toBe(false)
    expect(share.pct).toBeCloseTo(0.7284, 3)
    expect(fmtPct(share.pct)).not.toMatch(/424/)
  })
  it('sin ingresos todavía: no hay porcentaje (nunca ∞ ni NaN)', () => {
    expect(fixedShareOfIncome(500000, 0)).toEqual({ pct: null, over: false })
    expect(fixedShareOfIncome(500000, null)).toEqual({ pct: null, over: false })
  })
  it('fijos por encima de todo el ingreso del mes: se marca como "más que tus ingresos"', () => {
    const s = fixedShareOfIncome(1500000, 1000000)
    expect(s.over).toBe(true)
    expect(s.pct).toBeCloseTo(1.5, 5)
  })
})

describe('Inicio y Cierre del mes: la misma regla de ingreso (D-04)', () => {
  // Mes difícil: este mes entró menos que lo habitual y faltan fijos grandes.
  const now = new Date(2026, 11, 17, 12) // 17-dic-2026
  const incomes = [
    { id: 'i9', date: '2026-09-01', amount: 2000000 },
    { id: 'i10', date: '2026-10-01', amount: 2000000 },
    { id: 'i11', date: '2026-11-01', amount: 2000000 },
    { id: 'i12', date: '2026-12-01', amount: 1200000 },
  ]
  const expenses = [
    { id: 'e9', date: '2026-09-10', amount: 900000 },
    { id: 'e10', date: '2026-10-10', amount: 900000 },
    { id: 'e11', date: '2026-11-10', amount: 900000 },
    { id: 'e12', date: '2026-12-05', amount: 1080800 },
  ]
  const plan = [{ kind: 'expense', status: 'pending', date: '2026-12-20', amount: 686800, rule: { id: 'rent' } }]
  const pending = pendingTotals(plan)
  const proj = projectEndOfMonth({ incomes, expenses, activeMonth: '2026-12', pending, plan, now })
  const home = monthLeft({ incomes, expenses, month: '2026-12', plan, today: '2026-12-17' })

  it('el Inicio dice −$567.600 (ingresos − gastos − fijos por pagar)', () => {
    expect(home.left).toBe(-567600)
  })
  it('Cierre proyecta el ingreso como recibido + previsto, sin el promedio de meses buenos', () => {
    expect(proj.projInc).toBe(home.income + pending.income)
    expect(proj.projInc).toBe(1200000)
    // El promedio sigue disponible como ingreso de referencia (IQ Score, señales).
    expect(proj.refInc).toBe(2000000)
  })
  it('los dos dicen "mes difícil": el saldo proyectado no es mejor que el disponible del Inicio', () => {
    expect(proj.projBal).toBeLessThan(0)
    expect(proj.projBal).toBeLessThanOrEqual(home.left)
    // Con la regla vieja (max con el promedio) Cierre daba positivo.
    expect(Math.max(proj.projInc, proj.avgInc) - proj.projExp).toBeGreaterThan(0)
  })
  it('un ingreso fijo previsto cuenta en los dos lados', () => {
    const plan2 = [...plan, { kind: 'income', status: 'pending', date: '2026-12-28', amount: 300000, rule: { id: 'bonus' } }]
    const p2 = projectEndOfMonth({ incomes, expenses, activeMonth: '2026-12', pending: pendingTotals(plan2), plan: plan2, now })
    expect(p2.projInc).toBe(1500000)
  })
})
