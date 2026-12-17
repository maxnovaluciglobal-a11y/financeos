import { describe, it, expect } from 'vitest'
import { groupBudgets } from './LocalAlertsCard.jsx'

const t = (k, v = {}) => k + JSON.stringify(v)
const fmt = { t, cat: c => c, amounts: true }
const b = (cat, pct) => ({ type: 'budget', key: `b:${cat}`, vars: { cat, pct } })

describe('avisos de presupuesto en Inicio', () => {
  it('uno solo queda como está', () => {
    const list = [b('Ocio', 154), { type: 'payday', key: 'p' }]
    expect(groupBudgets(list, fmt)).toBe(list)
  })
  it('dos o más se juntan en una fila, en el lugar del primero', () => {
    const out = groupBudgets([{ type: 'fixedDue', key: 'f' }, b('Ocio', 154), { type: 'left', key: 'l' }, b('Comida', 108)], fmt)
    expect(out.map(a => a.type)).toEqual(['fixedDue', 'budget', 'left'])
    expect(out[1].keys).toEqual(['b:Ocio', 'b:Comida'])
    expect(out[1].title).toBe('la.budget.group{"n":2}')
    expect(out[1].body).toContain('Ocio')
  })
  it('con montos ocultos no lista categorías', () => {
    const out = groupBudgets([b('Ocio', 154), b('Comida', 108)], { ...fmt, amounts: false })
    expect(out[0].body).toBe('la.budget.groupBodyHidden{}')
  })
})
