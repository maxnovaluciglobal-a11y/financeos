import { describe, it, expect } from 'vitest'
import { categoryState, monthElapsed, budgetPace, budgetPaceTag, exceedsWithTolerance, CATEGORY_STATE_TONE } from './budgets.js'
import { es } from '../i18n/es.js'
import { en } from '../i18n/en.js'
import { pt } from '../i18n/pt.js'
import { de } from '../i18n/de.js'

describe('categoryState (UI-M5): estado en palabras por categoría', () => {
  it('sin límite = sin asignar', () => {
    expect(categoryState(50, 0)).toBe('unassigned')
    expect(categoryState(50, undefined)).toBe('unassigned')
  })
  it('a tiempo, cerca del límite (desde el 80 %) y excedido (solo si supera)', () => {
    expect(categoryState(10, 100)).toBe('ok')
    expect(categoryState(80, 100)).toBe('near')
    expect(categoryState(99.99, 100)).toBe('near')
    expect(categoryState(100.01, 100)).toBe('over')
  })
  // F-10 (18-dic-2026): justo en el límite sigue siendo su propio estado, pero
  // su etiqueta es la de la escala única ("Atención"), no "Al límite".
  it('revisión 30-nov #6: gastado justo el límite es "full" y se nombra con la escala única', () => {
    expect(categoryState(950000, 950000)).toBe('full')
    expect(categoryState(100.004, 100)).toBe('full')
    expect(CATEGORY_STATE_TONE.full).toBe('warn')
    for (const d of [es, en, pt, de]) expect(typeof d['budgets.state.full']).toBe('string')
    expect(es['budgets.state.full']).toBe('Atención')
  })
})

describe('monthElapsed', () => {
  const today = new Date(2026, 9, 21) // 21-oct-2026
  it('mes en curso', () => {
    expect(monthElapsed('2026-10', today)).toMatchObject({ day: 21, days: 31, daysLeft: 11, closed: false })
  })
  it('mes cerrado cuenta entero; futuro, nada', () => {
    expect(monthElapsed('2026-09', today)).toMatchObject({ ratio: 1, daysLeft: 0, closed: true })
    expect(monthElapsed('2026-11', today)).toMatchObject({ ratio: 0, daysLeft: 30 })
  })
})

describe('budgetPace', () => {
  const today = new Date(2026, 9, 21)
  it('a buen ritmo cuando el uso no supera al tiempo', () => {
    const p = budgetPace({ spent: 600, total: 1000, activeMonth: '2026-10', today })
    expect(p.pace).toBe('ok')
    expect(p.left).toBe(400)
    expect(p.perDay).toBeCloseTo(400 / 11)
  })
  it('más rápido de lo previsto', () => {
    expect(budgetPace({ spent: 800, total: 1000, activeMonth: '2026-10', today }).pace).toBe('fast')
  })
  it('excedido y sin gasto por día', () => {
    const p = budgetPace({ spent: 1001, total: 1000, activeMonth: '2026-10', today })
    expect(p.pace).toBe('over')
    expect(p.perDay).toBe(0)
  })
  it('sin presupuesto no hay ritmo', () => {
    expect(budgetPace({ spent: 10, total: 0, activeMonth: '2026-10', today }).pace).toBe(null)
  })
  it('revisión 30-nov #6: el último día no hay "por día" (sería el total); queda lastDay', () => {
    const last = budgetPace({ spent: 900, total: 1000, activeMonth: '2026-11', today: new Date(2026, 10, 30) })
    expect(last.daysLeft).toBe(1)
    expect(last.perDay).toBe(0)
    expect(last.lastDay).toBe(true)
    expect(last.left).toBe(100)
    expect(budgetPace({ spent: 600, total: 1000, activeMonth: '2026-10', today }).lastDay).toBe(false)
    expect(budgetPace({ spent: 600, total: 1000, activeMonth: '2026-09', today }).lastDay).toBe(false)
  })
})

describe('budgetPaceTag (revisión 30-nov #6): el ritmo no contradice a las categorías excedidas', () => {
  const today = new Date(2026, 9, 21)
  const ok = budgetPace({ spent: 600, total: 1000, activeMonth: '2026-10', today })
  it('a buen ritmo sin excedidas: verde', () => {
    expect(budgetPaceTag(ok, 0)).toEqual({ tone: 'ok', key: 'budgets.pace.ok' })
  })
  it('a buen ritmo con excedidas: advertencia que nombra cuántas', () => {
    expect(budgetPaceTag(ok, 2)).toEqual({ tone: 'warn', key: 'budgets.pace.okButOver.many', n: 2 })
    expect(budgetPaceTag(ok, 1).key).toBe('budgets.pace.okButOver.one')
    expect(es['budgets.pace.okButOver.many'].replace('{n}', '2')).toBe('En total vas bien, pero 2 categorías se pasaron')
  })
  it('rápido o pasado del total, como antes', () => {
    expect(budgetPaceTag(budgetPace({ spent: 800, total: 1000, activeMonth: '2026-10', today }), 3).tone).toBe('warn')
    expect(budgetPaceTag(budgetPace({ spent: 1001, total: 1000, activeMonth: '2026-10', today }), 1)).toEqual({ tone: 'risk', key: 'budgets.state.over' })
    expect(budgetPaceTag(budgetPace({ spent: 1, total: 0, activeMonth: '2026-10', today }), 0)).toBeNull()
  })
})

describe('ola A6 (H18, H19)', () => {
  it('presupuesto sin gasto: idle (no "en rango")', () => {
    expect(categoryState(0, 100)).toBe('idle')
    expect(CATEGORY_STATE_TONE.idle).toBe('muted')
  })
  it('déficit de $1 no cuenta; uno real sí', () => {
    expect(exceedsWithTolerance(5031837, 5031836)).toBe(false)
    expect(exceedsWithTolerance(1010, 1000)).toBe(true)
    expect(exceedsWithTolerance(1004, 1000)).toBe(false)
  })
  it('nunca menos de una unidad de tolerancia', () => {
    expect(exceedsWithTolerance(101, 100)).toBe(false)
    expect(exceedsWithTolerance(102, 100)).toBe(true)
  })
})

describe('budgetPaceTag · overStated (texto-ux, 30-nov-2026)', () => {
  const today = new Date(2026, 9, 21)
  const ok = budgetPace({ spent: 600, total: 1000, activeMonth: '2026-10', today })
  it('si el titular ya nombra las excedidas, la etiqueta no lo repite', () => {
    expect(budgetPaceTag(ok, 2, { overStated: true })).toBeNull()
    expect(budgetPaceTag(ok, 1, { overStated: true })).toBeNull()
  })
  it('sin excedidas o con el total pasado, igual que antes', () => {
    expect(budgetPaceTag(ok, 0, { overStated: true })).toEqual({ tone: 'ok', key: 'budgets.pace.ok' })
    expect(budgetPaceTag(budgetPace({ spent: 1001, total: 1000, activeMonth: '2026-10', today }), 1, { overStated: true }).tone).toBe('risk')
  })
})
