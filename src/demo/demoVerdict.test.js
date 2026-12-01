// I-22 / UX-N1: en el demo, el veredicto del mes (utils/monthPace.js, el que
// comparten el Inicio y Panorama) acompaña al escenario. En la segunda mitad
// del mes, ya cobrado todo, el mes bueno va a buen ritmo y el difícil no; el
// veredicto nunca dice "vas bien" con "Te queda" en negativo.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { buildDemoState, DEMO_PERSONAS } from './demoData.js'
import { monthPlan } from '../utils/recurring.js'
import { homeMonthTotals } from '../pages/Dashboard/dashboardModel.js'
import { monthPace } from '../utils/monthPace.js'
import { currentMonth, localDateStr } from '../utils/index.js'

function verdictOf(id, scenario) {
  const st = buildDemoState(id, 'es', scenario)
  const M = currentMonth()
  const personal = (rows) => rows.filter(r => !r.inv)
  const plan = monthPlan(st.recurring || [], M, { incomes: st.incomes, expenses: st.expenses, today: localDateStr() })
  const kp = homeMonthTotals({ incomes: personal(st.incomes), expenses: personal(st.expenses), activeMonth: M, plan })
  return { v: monthPace(kp.cur, M), left: kp.cur.freeFlow }
}

describe.each(Object.keys(DEMO_PERSONAS))('demo %s: veredicto del mes', (id) => {
  afterEach(() => vi.useRealTimers())
  for (const dd of [23, 28]) {
    it(`día ${dd}: mes bueno a buen ritmo, mes difícil "te pasaste"`, () => {
      vi.useFakeTimers()
      // El mes en curso: los datos del demo (demoDates.js) se arman con la fecha real.
      const now = new Date()
      vi.setSystemTime(new Date(now.getFullYear(), now.getMonth(), dd, 12))
      const good = verdictOf(id, 'exitoso')
      const hard = verdictOf(id, 'dificil')
      expect(good.v.level).toBe('ok')
      expect(good.left).toBeGreaterThan(0)
      expect(hard.v.level).toBe('risk')
      expect(hard.left).toBeLessThan(0)
    })
  }
})

// 1-dic-2026: antes solo se miraban los días 23 y 28, y el demo abierto a
// principio o mitad de mes mostraba el "mes bueno" en riesgo o en negativo.
// Ahora se revisa cada día del mes en curso.
describe.each(Object.keys(DEMO_PERSONAS))('demo %s: todos los días del mes', (id) => {
  afterEach(() => vi.useRealTimers())
  it('el mes bueno nunca está en riesgo ni en negativo; el difícil siempre en negativo', () => {
    const now = new Date()
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    for (let dd = 1; dd <= dim; dd++) {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(now.getFullYear(), now.getMonth(), dd, 12))
      const good = verdictOf(id, 'exitoso')
      const hard = verdictOf(id, 'dificil')
      expect(good.v.level, `día ${dd}`).not.toBe('risk')
      expect(good.left, `día ${dd}`).toBeGreaterThan(0)
      expect(hard.left, `día ${dd}`).toBeLessThan(0)
      vi.useRealTimers()
    }
  })
})
