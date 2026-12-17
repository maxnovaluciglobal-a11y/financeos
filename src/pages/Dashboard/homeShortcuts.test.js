import { describe, it, expect } from 'vitest'
import { homePlanShortcut } from './homeShortcuts.js'

const t = (k) => k

describe('atajo del Inicio (F-30)', () => {
  it('con Presupuestos como pestaña, el atajo es Deudas', () => {
    const pages = []
    const s = homePlanShortcut(true, t, (p) => pages.push(p))
    expect(s).toMatchObject({ key: 'debts', label: 'nav.debts' })
    s.run()
    expect(pages).toEqual(['debts'])
  })
  it('con Inversiones en su lugar (decisión 10), vuelve Presupuestos', () => {
    const pages = []
    const s = homePlanShortcut(false, t, (p) => pages.push(p))
    expect(s).toMatchObject({ key: 'bud', label: 'nav.budgets' })
    s.run()
    expect(pages).toEqual(['budgets'])
  })
})
