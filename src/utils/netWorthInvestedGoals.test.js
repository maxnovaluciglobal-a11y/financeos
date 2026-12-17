// F-34 (decisión de Walter, 18-dic-2026): "Está invertido" por meta en
// Patrimonio. La meta marcada sale del total mientras el portafolio suma.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { calcNetWorth, excludeInvestedGoals, isInvestedGoal } from './netWorth.js'
import { withInvest } from './investNetWorth.js'
import { es, en, pt, de } from '../i18n/withSections.js'

const goals = [
  { id: 1, name: 'Viaje', saved: 300 },
  { id: 2, name: 'Retiro', saved: 1000, inInvestments: true },
]
const base = calcNetWorth({ goals, debts: [], receivables: [], incomes: [], expenses: [], settings: {} })
const inv = { amount: 5000, usd: 5000 }

describe('metas marcadas "Está invertido" (F-34)', () => {
  it('se suman aparte y solo cuenta la marca explícita', () => {
    expect(base.savedInGoals).toBe(1300)
    expect(base.savedInvestedGoals).toBe(1000)
    expect(isInvestedGoal({ inInvestments: 'yes' })).toBe(false)
  })
  it('con el portafolio en el patrimonio, la meta marcada no se cuenta dos veces', () => {
    const nw = excludeInvestedGoals(withInvest(base, inv), inv)
    const sinMarca = withInvest(base, inv)
    expect(nw.netWorth).toBe(sinMarca.netWorth - 1000)
    expect(nw.totalActivos).toBe(sinMarca.totalActivos - 1000)
    expect(nw.savedInGoals).toBe(300)
    expect(nw.goalsInInvestments).toBe(1000)
  })
  it('sin portafolio que sume (módulo apagado o sin tasa), nada se saca', () => {
    for (const i of [null, { amount: null, usd: 5000 }, { amount: 0 }]) {
      const nw = excludeInvestedGoals(withInvest(base, i), i)
      expect(nw.netWorth).toBe(withInvest(base, i).netWorth)
      expect(nw.goalsInInvestments).toBe(0)
    }
  })
  it('Patrimonio muestra el interruptor por meta en lugar del aviso, y lo guarda en la meta', () => {
    const src = readFileSync(new URL('../pages/NetWorth/index.jsx', import.meta.url), 'utf8')
    expect(src).not.toContain('networth.investments.overlap')
    expect(src).toContain('<InvestedGoals')
    expect(src).toContain('inInvestments: !isInvestedGoal(g)')
    // El Inicio y Patrimonio usan el mismo total.
    expect(readFileSync(new URL('../hooks/useNetWorth.js', import.meta.url), 'utf8')).toContain('excludeInvestedGoals(withInvest(base, inv), inv)')
    expect(readFileSync(new URL('../pages/Dashboard/NetWorthCard.jsx', import.meta.url), 'utf8')).toContain('excludeInvestedGoals(withInvest(base, inv), inv)')
  })
  it('textos en los 4 idiomas', () => {
    for (const d of [es, en, pt, de]) for (const k of ['networth.goalsInvested.title', 'networth.goalsInvested.sub', 'networth.goalInvested', 'networth.goalInvested.aria']) expect(d[k], k).toBeTruthy()
    expect(es['networth.goalInvested']).toBe('Está invertido')
  })
})
