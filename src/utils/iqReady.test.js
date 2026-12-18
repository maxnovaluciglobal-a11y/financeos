// C-26 (18-dic-2026): el IQ Score no muestra número ni estado hasta 1 ingreso y 3 gastos.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { iqReady, iqMissing, iqNextStep, IQ_MIN_INCOMES, IQ_MIN_EXPENSES } from './iqReady.js'
import { es } from '../i18n/es.js'
import { en } from '../i18n/en.js'
import { pt } from '../i18n/pt.js'
import { de } from '../i18n/de.js'

const rows = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: i, amount: 10, date: '2026-12-01', ...extra }))

describe('iqReady', () => {
  it('el umbral es 1 ingreso y 3 gastos', () => {
    expect(IQ_MIN_INCOMES).toBe(1)
    expect(IQ_MIN_EXPENSES).toBe(3)
    expect(iqReady({ incomes: rows(1), expenses: rows(3) })).toBe(true)
    expect(iqReady({ incomes: rows(0), expenses: rows(10) })).toBe(false)
    expect(iqReady({ incomes: rows(5), expenses: rows(2) })).toBe(false)
    expect(iqReady({})).toBe(false)
    expect(iqReady()).toBe(false)
  })

  it('los movimientos de Inversiones (inv) no cuentan', () => {
    expect(iqReady({ incomes: rows(1, { inv: true }), expenses: rows(3) })).toBe(false)
    expect(iqMissing({ incomes: rows(1), expenses: [...rows(2), ...rows(4, { inv: true })] })).toEqual({ incomes: 0, expenses: 1 })
  })

  it('el siguiente paso dice qué falta, con singular y plural', () => {
    expect(iqNextStep({ incomes: [], expenses: [] })).toEqual({ key: 'iq.pending.need.both.many', vars: { n: 3 } })
    expect(iqNextStep({ incomes: [], expenses: rows(2) })).toEqual({ key: 'iq.pending.need.both.one', vars: { n: 1 } })
    expect(iqNextStep({ incomes: [], expenses: rows(3) })).toEqual({ key: 'iq.pending.need.income', vars: {} })
    expect(iqNextStep({ incomes: rows(1), expenses: rows(1) })).toEqual({ key: 'iq.pending.need.expense.many', vars: { n: 2 } })
    expect(iqNextStep({ incomes: rows(1), expenses: rows(2) })).toEqual({ key: 'iq.pending.need.expense.one', vars: { n: 1 } })
    expect(iqNextStep({ incomes: rows(1), expenses: rows(3) })).toBe(null)
  })

  it('los textos existen en los 4 idiomas, con {n} donde hace falta', () => {
    const keys = ['iq.pending.title', 'iq.pending.rule', 'iq.pending.aria', 'iq.pending.need.both.one', 'iq.pending.need.both.many',
      'iq.pending.need.income', 'iq.pending.need.expense.one', 'iq.pending.need.expense.many']
    for (const d of [es, en, pt, de]) for (const k of keys) expect(typeof d[k], k).toBe('string')
    for (const d of [es, en, pt, de]) for (const k of ['iq.pending.need.both.many', 'iq.pending.need.expense.many']) expect(d[k], k).toContain('{n}')
    expect(es['iq.pending.title']).toBe('Tu IQ Score aparece con más datos')
  })

  it('el onboarding no muestra el IQ Score y el chip del Inicio usa esta regla (sin cifra ni estado hasta cumplirla)', () => {
    // 1.3 (18-dic-2026): el onboarding cierra con el disponible, no con el IQ Score.
    const onb = readFileSync(new URL('../components/Onboarding.jsx', import.meta.url), 'utf8')
    expect(onb).not.toMatch(/calcFinancialScore/)
    const chip = readFileSync(new URL('../pages/Dashboard/lupa/InicioScene.jsx', import.meta.url), 'utf8')
    expect(chip).toMatch(/ready=\{iqReady\(\{ incomes, expenses \}\)\}/)
    expect(chip).toMatch(/aria-label=\{t\('iq\.pending\.aria'\)\}/)
  })
})
