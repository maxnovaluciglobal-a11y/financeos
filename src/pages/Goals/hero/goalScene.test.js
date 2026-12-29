import { describe, it, expect } from 'vitest'
import { goalBg, goalPct, pointAt, traveled, END, GOAL_COLORS } from './goalScene.js'

describe('fondo de la meta', () => {
  it('sin fondo o con uno desconocido usa el horizonte', () => {
    for (const g of [undefined, {}, { bg: '' }, { bg: 'photo' }]) expect(goalBg(g)).toBe('horizon')
    for (const c of GOAL_COLORS) expect(goalBg({ bg: c })).toBe(c)
  })
  it('el avance queda entre 0 y 1', () => {
    expect(goalPct({ target: 0, saved: 5 })).toBe(0)
    expect(goalPct({ target: 10, saved: -5 })).toBe(0)
    expect(goalPct({ target: 10, saved: 50 })).toBe(1)
    expect(goalPct({ target: 10, saved: 2.5 })).toBe(0.25)
  })
  it('la línea recorrida crece y llega al final con la meta cumplida', () => {
    expect(traveled(0)).toBe(0)
    expect(traveled(1)).toBe(100)
    expect(traveled(0.6)).toBeGreaterThan(traveled(0.3))
    expect(pointAt(1)).toEqual(END)
  })
})
