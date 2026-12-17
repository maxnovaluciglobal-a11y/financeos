// A-08: los desplazamientos 'smooth' pedidos desde JS respetan "Reducir movimiento".
import { describe, it, expect, vi } from 'vitest'
import { calmScrollArgs, installReducedMotionScroll, scrollBehavior } from './reducedMotion.js'

function fakeWin(reduce) {
  const calls = []
  class El {}
  El.prototype.scrollIntoView = function (...a) { calls.push(['into', ...a]) }
  El.prototype.scrollTo = function (...a) { calls.push(['to', ...a]) }
  const win = { Element: El, matchMedia: vi.fn(() => ({ matches: reduce.value })), scrollTo: (...a) => calls.push(['win', ...a]) }
  return { win, El, calls }
}

describe('calmScrollArgs', () => {
  it('sin reducir movimiento no toca nada', () => {
    const args = [{ behavior: 'smooth', block: 'center' }]
    expect(calmScrollArgs(args, false)).toBe(args)
  })
  it('con reducir movimiento cambia smooth por auto y conserva lo demás', () => {
    expect(calmScrollArgs([{ behavior: 'smooth', block: 'center' }], true)).toEqual([{ behavior: 'auto', block: 'center' }])
  })
  it('deja pasar booleanos y coordenadas sueltas', () => {
    expect(calmScrollArgs([true], true)).toEqual([true])
    expect(calmScrollArgs([0, 120], true)).toEqual([0, 120])
  })
})

describe('installReducedMotionScroll', () => {
  it('envuelve scrollIntoView, scrollTo del elemento y de la ventana, una sola vez', () => {
    const reduce = { value: true }
    const { win, El, calls } = fakeWin(reduce)
    installReducedMotionScroll(win)
    installReducedMotionScroll(win)
    const el = new El()
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el.scrollTo({ top: 0, behavior: 'smooth' })
    win.scrollTo({ top: 0, behavior: 'smooth' })
    reduce.value = false
    el.scrollIntoView({ behavior: 'smooth' })
    expect(calls).toEqual([
      ['into', { behavior: 'auto', block: 'start' }],
      ['to', { top: 0, behavior: 'auto' }],
      ['win', { top: 0, behavior: 'auto' }],
      ['into', { behavior: 'smooth' }],
    ])
  })
  it('scrollBehavior da auto o smooth según la preferencia', () => {
    expect(scrollBehavior({ matchMedia: () => ({ matches: true }) })).toBe('auto')
    expect(scrollBehavior({ matchMedia: () => ({ matches: false }) })).toBe('smooth')
  })
})
