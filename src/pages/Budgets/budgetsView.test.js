import { describe, it, expect } from 'vitest'
import { kpiLine, rowLine, rowDetail, parseLimit } from './budgetsView.js'

describe('línea de KPIs (poda P2)', () => {
  it('cuenta las excedidas en singular y plural', () => {
    expect(kpiLine({ overCount: 0, totalBudget: 100, income: 1000 }).over).toEqual({ key: 'budgets.p2.kpi.overNone' })
    expect(kpiLine({ overCount: 1, totalBudget: 100, income: 1000 }).over).toEqual({ key: 'budgets.p2.kpi.overOne', n: 1 })
    expect(kpiLine({ overCount: 3, totalBudget: 100, income: 1000 }).over).toEqual({ key: 'budgets.p2.kpi.overMany', n: 3 })
  })
  it('cobertura con ingreso y sin ingreso', () => {
    expect(kpiLine({ totalBudget: 790, income: 1000 }).coverage).toEqual({ key: 'budgets.p2.kpi.coverage', ratio: 0.79 })
    expect(kpiLine({ totalBudget: 790, income: 0 }).coverage).toEqual({ key: 'budgets.p2.kpi.noIncome' })
  })
  it('tono: excedidas o déficit = riesgo; más de 80 % = atención', () => {
    expect(kpiLine({ overCount: 1, totalBudget: 100, income: 1000 }).tone).toBe('risk')
    expect(kpiLine({ overCount: 0, totalBudget: 1100, income: 1000 }).tone).toBe('risk')
    expect(kpiLine({ overCount: 0, totalBudget: 1002, income: 1000 }).tone).toBe('warn') // dentro de la tolerancia H18
    expect(kpiLine({ overCount: 0, totalBudget: 850, income: 1000 }).tone).toBe('warn')
    expect(kpiLine({ overCount: 0, totalBudget: 500, income: 1000 }).tone).toBe('ok')
    expect(kpiLine({ overCount: 0, totalBudget: 500, income: 0 }).tone).toBe('ok')
  })
})

describe('fila y detalle de categoría (poda P2)', () => {
  it('"Gastado X de Y" con presupuesto y "Gastado X" sin presupuesto', () => {
    // F-19: primero cuánto queda (o cuánto te pasaste).
    expect(rowLine({ spent: 50, limit: 200 })).toEqual({ key: 'budgets.p2.row.leftOf', spent: 50, limit: 200, left: 150 })
    expect(rowLine({ spent: 435, limit: 400 })).toEqual({ key: 'budgets.p2.row.overBy', spent: 435, limit: 400, left: 35 })
    expect(rowLine({ spent: 200, limit: 200 })).toEqual({ key: 'budgets.p2.row.leftOf', spent: 200, limit: 200, left: 0 })
    expect(rowLine({ spent: 50, limit: 0 })).toEqual({ key: 'budgets.p2.row.spent', spent: 50 })
    expect(rowLine(null)).toEqual({ key: 'budgets.p2.row.spent', spent: 0 })
  })
  it('detalle: restante, excedido y arrastre', () => {
    expect(rowDetail({ spent: 50, limit: 220, carry: 20, budget: { limit: 200 } })).toEqual({
      spent: 50, limit: 220, base: 200, carry: 20, left: { key: 'budgets.col.left', value: 170, over: false },
    })
    expect(rowDetail({ spent: 260, limit: 200, carry: 0, budget: { limit: 200 } }).left).toEqual({ key: 'budgets.col.over', value: 60, over: true })
    expect(rowDetail({ spent: 30, limit: 0 })).toEqual({ spent: 30, limit: 0, base: 0, carry: 0, left: null })
  })
  it('límite editado', () => {
    expect(parseLimit('1500')).toBe(1500)
    expect(parseLimit('1500,5')).toBe(1500.5)
    expect(parseLimit('1,500.25')).toBe(1500.25)
    expect(parseLimit(' 0 ')).toBe(null)
    expect(parseLimit('-3')).toBe(null)
    expect(parseLimit('abc')).toBe(null)
    expect(parseLimit('')).toBe(null)
  })
})

describe('UX-N8: la línea de KPIs no repite el exceso que ya dice el titular', () => {
  it('con overStated y categorías excedidas, over es null y el tono es el de la cobertura', () => {
    const kl = kpiLine({ overCount: 3, totalBudget: 100, income: 1000, overStated: true })
    expect(kl.over).toBe(null)
    // la línea solo muestra la cobertura (10 % del ingreso): tono de la cobertura
    expect(kl.tone).toBe('ok')
    expect(kpiLine({ overCount: 3, totalBudget: 1200, income: 1000, overStated: true }).tone).toBe('risk')
  })
  it('sin exceso, overStated no cambia nada', () => {
    expect(kpiLine({ overCount: 0, totalBudget: 100, income: 1000, overStated: true }).over).toEqual({ key: 'budgets.p2.kpi.overNone' })
  })
})

