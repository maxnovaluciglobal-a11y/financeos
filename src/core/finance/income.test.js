import { describe, it, expect } from 'vitest'
import { averageMonthlyIncome, referenceIncome } from './income.js'

const inc = (date, amount, extra = {}) => ({ date, amount, ...extra })
const incomes = [inc('2026-09-01', 900), inc('2026-10-01', 1200), inc('2026-11-01', 1500), inc('2026-12-01', 300)]

describe('averageMonthlyIncome (D6)', () => {
  it('promedia los 3 meses completos anteriores, sin el mes activo', () => {
    expect(averageMonthlyIncome({ incomes, activeMonth: '2026-12' })).toBe(1200)
  })
  it('ignora meses sin ingresos y movimientos de inversión', () => {
    const r = averageMonthlyIncome({ incomes: [inc('2026-11-01', 1000), inc('2026-10-05', 500, { inv: true })], activeMonth: '2026-12' })
    expect(r).toBe(1000)
  })
  it('cruza el año y da 0 sin historia', () => {
    expect(averageMonthlyIncome({ incomes: [inc('2026-12-01', 600)], activeMonth: '2027-01' })).toBe(600)
    expect(averageMonthlyIncome({ incomes: [], activeMonth: '2027-01' })).toBe(0)
  })
})

describe('referenceIncome (D6)', () => {
  it('perfil independiente: el promedio de 3 meses', () => {
    expect(referenceIncome({ incomes, activeMonth: '2026-12', settings: { activeTemplateId: 'freelancer' }, fallback: 300 })).toBe(1200)
    expect(referenceIncome({ incomes, activeMonth: '2026-12', settings: { activeTemplateId: 'pyme' }, fallback: 300 })).toBe(1200)
  })
  it('otros perfiles o sin historia: el ingreso que pasa quien llama', () => {
    expect(referenceIncome({ incomes, activeMonth: '2026-12', settings: { activeTemplateId: 'personal' }, fallback: 300 })).toBe(300)
    expect(referenceIncome({ incomes: [], activeMonth: '2026-12', settings: { activeTemplateId: 'freelancer' }, fallback: 300 })).toBe(300)
  })
})
