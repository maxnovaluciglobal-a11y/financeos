// Barrido 16-dic (P10): Inicio usa los mismos estados que Presupuestos;
// una categoría justo al 100 % dice "Al límite" en las dos pantallas.
import { describe, it, expect } from 'vitest'
import { homeBudgetState } from './BudgetByCategory.jsx'
import { es } from '../../i18n/es.js'

describe('estado de presupuesto en Inicio', () => {
  it('al 100 % justo es "full"; debajo sigue "near"; arriba "over"', () => {
    expect(homeBudgetState({ state: 'near', spent: 1000, limit: 1000 })).toBe('full')
    expect(homeBudgetState({ state: 'near', spent: 900, limit: 1000 })).toBe('near')
    expect(homeBudgetState({ state: 'over', spent: 1100, limit: 1000 })).toBe('over')
    expect(homeBudgetState({ state: 'ok', spent: 100, limit: 1000 })).toBe('ok')
  })
  it('mismas palabras que Presupuestos', () => {
    expect(es['budgets.cat.warn']).toBe(es['budgets.state.near'])
    expect(es['budgets.cat.over']).toBe(es['budgets.state.over'])
    expect(es['budgets.cat.ok']).toBe(es['budgets.state.ok'])
  })
})
