import { describe, it, expect } from 'vitest'
import { emergencyMonthlyBase, emergencyMonths } from './emergency.js'

const e = (date, amount, extra = {}) => ({ date, amount, ...extra })

describe('emergencyMonthlyBase: una sola base para Coach, IQ Score, Asesor y Metas', () => {
  it('promedia los 3 meses completos anteriores con gastos', () => {
    const expenses = [e('2026-09-10', 900), e('2026-10-05', 1000), e('2026-11-02', 1100), e('2026-12-01', 5000), e('2026-08-01', 99999)]
    expect(emergencyMonthlyBase({ expenses, activeMonth: '2026-12' })).toBe(1000)
  })
  it('no diluye con meses vacíos y deja afuera la inversión', () => {
    const expenses = [e('2026-11-02', 1200), e('2026-11-03', 800, { inv: true })]
    expect(emergencyMonthlyBase({ expenses, activeMonth: '2026-12' })).toBe(1200)
  })
  it('cuenta solo el gasto esencial: sin deseos ni lo apartado para ahorrar (D3)', () => {
    const expenses = [
      e('2026-11-02', 1000, { type: 'Necesidad' }),
      e('2026-11-05', 400, { type: 'Deseo' }),
      e('2026-11-06', 300, { category: 'Ahorro' }),
      e('2026-11-07', 200, { category: 'Inversión' }),
    ]
    expect(emergencyMonthlyBase({ expenses, activeMonth: '2026-12' })).toBe(1000)
  })
  it('sin historia usa el fallback del mes', () => {
    expect(emergencyMonthlyBase({ expenses: [e('2026-12-01', 50)], activeMonth: '2026-12', fallback: 700 })).toBe(700)
    expect(emergencyMonthlyBase({ expenses: [], activeMonth: '2026-01' })).toBe(0)
  })
  it('sin historia, el fallback se recorta a la parte esencial de lo registrado en el mes', () => {
    const expenses = [e('2026-12-01', 600, { type: 'Necesidad' }), e('2026-12-02', 400, { type: 'Deseo' })]
    expect(emergencyMonthlyBase({ expenses, activeMonth: '2026-12', fallback: 1000 })).toBe(600)
  })
  it('cruza el año', () => {
    expect(emergencyMonthlyBase({ expenses: [e('2025-12-15', 600)], activeMonth: '2026-01' })).toBe(600)
  })
})

describe('emergencyMonths', () => {
  it('divide lo ahorrado por la base', () => {
    expect(emergencyMonths({ saved: 3000 }, 1000)).toBe(3)
    expect(emergencyMonths(null, 1000)).toBe(0)
    expect(emergencyMonths({ saved: 3000 }, 0)).toBe(0)
  })
})
