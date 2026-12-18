// Presupuesto en tres partes (benchmark P4, Fase 2 · 2.4). Lo central es la
// paridad con el Disponible del Inicio: lo que queda para lo flexible más lo
// que falta apartar este mes es exactamente availableBreakdown().total, para
// cada persona del demo, escenario y modo de período, con y sin apartados.
import { describe, it, expect } from 'vitest'
import { budgetBuckets, nonMonthlyItems, buildNonMonthly, dueWindow, reserveStatus, fixedRows } from './bucketsModel.js'
import { availableBreakdown } from '../../../utils/availableBreakdown.js'
import { periodPlan } from '../../../utils/periodPlan.js'
import { periodOf, periodPrefs, setPeriodPrefs } from '../../../utils/period.js'
import { addMonthsYM } from '../../../utils/recurring.js'
import { buildSetAside } from '../../../utils/setAsideGoal.js'
import { monthSetAsides } from '../../../utils/setAside.js'
import { localDateStr } from '../../../utils/index.js'
import { buildDemoState, DEMO_PERSONAS } from '../../../demo/demoData.js'
import { M0 } from '../../../demo/demoDates.js'

const SETTINGS = { calendar: {}, payday: { periodMode: 'payday', periodStartDay: 5 }, quincena: { periodMode: 'quincena' } }

function compute(state, settings, setAsides = []) {
  const prefs = periodPrefs(settings)
  setPeriodPrefs(settings)
  try {
    const today = localDateStr()
    const period = periodOf(M0, { prefs, now: today })
    const plan = periodPlan(state.recurring, M0, { incomes: state.incomes, expenses: state.expenses, today, period })
    const breakdown = availableBreakdown({ incomes: state.incomes, expenses: state.expenses, setAsides, plan, month: M0, today }, period)
    const items = nonMonthlyItems({ nonMonthly: [
      { id: 'a', name: 'Seguro', amount: 1_200_000, months: [Number(addMonthsYM(M0, 3).slice(5))] },
      { id: 'b', name: 'Matrícula', amount: 900_000, months: [Number(M0.slice(5))] },
    ] })
    return { breakdown, plan, period, today, b: budgetBuckets({ breakdown, items, setAsides, key: M0, prefs }) }
  } finally { setPeriodPrefs({}) }
}

describe.each(Object.keys(DEMO_PERSONAS))('paridad con el Disponible, persona %s', (id) => {
  for (const scenario of ['exitoso', 'dificil']) {
    for (const mode of Object.keys(SETTINGS)) {
      it(`${scenario} · ${mode}`, () => {
        const state = buildDemoState(id, 'es', scenario)
        const today = localDateStr()
        const sa = [
          { ...buildSetAside({ amount: 100_000, date: today, dest: 'reserve', reserveId: 'a', description: 'Seguro' }), id: 'r1' },
          { ...buildSetAside({ amount: 50_000, date: today, dest: 'invest' }), id: 'r2' },
        ]
        for (const setAsides of [[], sa]) {
          const { breakdown, b } = compute(state, SETTINGS[mode], setAsides)
          // La cuenta de arriba cuadra.
          expect(b.flexibleAvailable).toBeCloseTo(b.income - b.fixed - b.nonMonthly, 2)
          // Lo flexible + lo que falta apartar = el Disponible del Inicio.
          expect(b.flexLeft + b.toSetAside).toBeCloseTo(breakdown.total, 2)
          expect(b.available).toBe(breakdown.total)
          // Fijos = lo que el Disponible ya trata como fijo (pagado + por pagar).
          expect(b.fixed).toBeCloseTo(breakdown.figures.fixedPaid + breakdown.figures.pendingFixed, 2)
        }
      })
    }
  }
})

describe('fijos de solo lectura', () => {
  it('las filas suman lo mismo que los fijos de la cuenta', () => {
    const state = buildDemoState('sofia', 'es', 'dificil')
    const { b, plan, period, today } = compute(state, {})
    const rows = fixedRows(plan, period, today)
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(b.fixed, 2)
  })
})

describe('no mensuales', () => {
  it('valida y ordena los ítems', () => {
    expect(nonMonthlyItems({ nonMonthly: [{ id: 1, name: ' X ', amount: '120', months: [12, 3, 3, 13] }, { id: 2, amount: 0, months: [1] }, null] }))
      .toEqual([{ id: '1', name: 'X', amount: 120, months: [3, 12] }])
    expect(nonMonthlyItems({})).toEqual([])
  })
  it('arma un ítem desde el formulario', () => {
    expect(buildNonMonthly({ name: 'SOAT', amount: '850.000', months: [4] }, () => 'x')).toEqual({ id: 'x', name: 'SOAT', amount: 850000, months: [4] })
    expect(buildNonMonthly({ name: 'Seguro', amount: '1200,50', months: [1] }, () => 'x').amount).toBe(1200.5)
    expect(buildNonMonthly({ name: '', amount: '10', months: [1] })).toBeNull()
    expect(buildNonMonthly({ name: 'A', amount: '10', months: [] })).toBeNull()
  })
  it('próximo vencimiento y meses que faltan', () => {
    expect(dueWindow([3], '2026-12')).toEqual({ dueKey: '2027-03', prevDueKey: '2026-03', monthsLeft: 4 })
    expect(dueWindow([3, 9], '2026-05')).toEqual({ dueKey: '2026-09', prevDueKey: '2026-03', monthsLeft: 5 })
    expect(dueWindow([12], '2026-12')).toEqual({ dueKey: '2026-12', prevDueKey: '2025-12', monthsLeft: 1 })
  })
  it('la cuota del mes reparte lo que falta hasta el vencimiento', () => {
    const live = periodOf('2026-12')
    const item = { id: 'a', name: 'Seguro', amount: 1200, months: [3] }
    // Sin apartar: 1200 / 4 meses (dic, ene, feb, mar).
    let st = reserveStatus(item, [], { key: '2026-12', live })
    expect(st.share).toBe(300)
    expect(st.toSetAside).toBe(300)
    expect(st.state).toBe('toSetAside')
    // Con 600 apartados en noviembre (mismo ciclo): falta 600 en 4 meses.
    const nov = { kind: 'setAside', dest: 'reserve', reserveId: 'a', amount: 600, date: '2026-11-10' }
    st = reserveStatus(item, [nov], { key: '2026-12', live })
    expect(st.share).toBe(150)
    // Lo apartado este mes descuenta de lo que falta.
    const dec = { kind: 'setAside', dest: 'reserve', reserveId: 'a', amount: 100, date: '2026-12-02' }
    st = reserveStatus(item, [nov, dec], { key: '2026-12', live })
    expect(st.toSetAside).toBe(50)
    expect(st.thisPeriod).toBe(100)
    // Lo del ciclo anterior (antes de abril) no cuenta.
    const old = { kind: 'setAside', dest: 'reserve', reserveId: 'a', amount: 999, date: '2026-03-10' }
    expect(reserveStatus(item, [old], { key: '2026-12', live }).saved).toBe(0)
  })
  it('usar lo apartado devuelve la plata al Disponible del mes del pago', () => {
    const live = periodOf('2027-03')
    const item = { id: 'a', name: 'Seguro', amount: 1200, months: [3] }
    const saved = { kind: 'setAside', dest: 'reserve', reserveId: 'a', amount: 1200, date: '2027-01-05' }
    const use = buildSetAside({ amount: -1200, date: '2027-03-15', dest: 'reserve', reserveId: 'a' })
    expect(use).toMatchObject({ amount: -1200, dest: 'reserve', reserveId: 'a' })
    const st = reserveStatus(item, [saved, use], { key: '2027-03', live })
    expect(st.paid).toBe(true)
    expect(st.toSetAside).toBe(0)
    expect(st.thisPeriod).toBe(-1200)
    expect(monthSetAsides([saved, use], '2027-03').total).toBe(-1200)
  })
  it('un monto negativo solo vale para no mensuales', () => {
    expect(buildSetAside({ amount: -10, date: '2026-12-01', dest: 'invest' })).toBeNull()
    expect(buildSetAside({ amount: 10, date: '2026-12-01', dest: 'reserve' })).toBeNull()
  })
  it('lo apartado a no mensuales no cuenta como apartado a metas', () => {
    const r = monthSetAsides([{ kind: 'setAside', dest: 'reserve', reserveId: 'a', amount: 100, date: '2026-12-02' }], '2026-12')
    expect(r).toMatchObject({ total: 100, goals: 0, invest: 0, reserve: 100 })
  })
})
