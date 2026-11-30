// Inicio (texto-ux, 30-nov-2026): si los avisos ya dicen que hay presupuestos
// pasados, la frase del mes no lo repite y pasa a lo siguiente.
import { describe, it, expect } from 'vitest'
import { monthReading } from './monthReading.js'
import { homeMonthTotals, budgetRows } from '../pages/Dashboard/dashboardModel.js'

const NOW = new Date(2026, 9, 20)
const M = '2026-10'
const exp = (date, amount, category) => ({ date, amount, category })
const incomes = [{ date: '2026-10-01', amount: 5000, category: 'Salario' }]
const expenses = [
  exp('2026-10-02', 150, 'Ropa'), exp('2026-10-03', 130, 'Ocio'),
  exp('2026-10-04', 50, 'Transporte'), exp('2026-10-05', 40, 'Transporte'),
]
const budgets = [{ category: 'Ropa', limit: 100 }, { category: 'Ocio', limit: 100 }]

function read(extra = {}) {
  const totals = homeMonthTotals({ incomes, expenses, activeMonth: M, now: NOW })
  const rows = budgetRows({ budgets, monthExpenses: expenses, limits: {} })
  return monthReading({ activeMonth: M, now: NOW, totals, expenses, rows, country: 'CL', ...extra })
}

describe('monthReading · skipBudgetOver', () => {
  it('sin avisos, la frase corta dice que se pasaron', () => {
    expect(read().short.key).toBe('reading.overMany')
  })
  it('con el aviso a la vista, no lo repite en ninguna línea', () => {
    const r = read({ skipBudgetOver: true })
    expect(r.facts.map(f => f.key)).not.toContain('reading.overMany')
    expect(r.facts.map(f => f.key)).not.toContain('reading.overOne')
    expect(r.short?.key).not.toBe('reading.overMany')
  })
})
