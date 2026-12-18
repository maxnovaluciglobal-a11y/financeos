// Fase 1 · 1.1 (benchmark P1): UN Disponible del mes. La cifra del Inicio
// (homeMonthTotals, la que pintan HomeKpis e InicioScene), el Cierre de mes
// (modal del Inicio, kpis.cur.breakdown), Cierre del mes (CashFlow, que llama a
// availableBreakdown con su propio plan) y la hoja «Cómo se calcula» (la resta
// de sus tramos) dan el mismo total para cada persona del demo, en los tres
// modos de período. Metas y Señales (monthGoalStatuses) usan el mismo monthLeft.
import { describe, it, expect } from 'vitest'
import { availableBreakdown, ladderTotal } from './availableBreakdown.js'
import { monthLeft } from './monthLeft.js'
import { periodPlan } from './periodPlan.js'
import { periodOf, periodPrefs, setPeriodPrefs } from './period.js'
import { localDateStr } from './index.js'
import { homeMonthTotals } from '../pages/Dashboard/dashboardModel.js'
import { monthGoalStatuses } from '../pages/Goals/goalStatus.js'
import { buildDemoState, DEMO_PERSONAS } from '../demo/demoData.js'
import { M0 } from '../demo/demoDates.js'

const SETTINGS = {
  calendar: {},
  payday: { periodMode: 'payday', periodStartDay: 5 },
  quincena: { periodMode: 'quincena' },
}
const PREFS = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, periodPrefs(v)]))

// Lo que hace cada pantalla con el estado del demo.
function screens(state, prefs, { setAsides = [] } = {}) {
  const today = localDateStr()
  const period = periodOf(M0, { prefs, now: today })
  // Inicio (useHomeData): plan del período con las listas completas.
  const plan = periodPlan(state.recurring, M0, { incomes: state.incomes, expenses: state.expenses, today, period })
  const kpis = homeMonthTotals({ incomes: state.incomes, expenses: state.expenses, setAsides, activeMonth: M0, now: today, plan, prefs })
  // Cierre del mes (CashFlow): su propio plan, misma función.
  const cfPlan = periodPlan(state.recurring, M0, { incomes: state.incomes, expenses: state.expenses, today, period })
  const cierre = availableBreakdown({ incomes: state.incomes, expenses: state.expenses, setAsides, plan: cfPlan, month: M0, today }, period)
  // Metas y Señales del mes (monthGoalStatuses): listas sin inversión, como useHomeData.
  const personal = (rows) => rows.filter(r => !r?.inv)
  const goals = monthGoalStatuses({ goals: state.goals, incomes: personal(state.incomes), expenses: personal(state.expenses), setAsides, plan, activeMonth: M0, today })
  return { kpis, cierre, goals, plan, period, today }
}

describe.each(Object.keys(DEMO_PERSONAS))('Disponible del mes, persona %s', (id) => {
  for (const scenario of ['exitoso', 'dificil']) {
    for (const mode of Object.keys(PREFS)) {
      it(`${scenario} · ${mode}: Inicio = Cierre de mes = Cierre del mes = hoja = Metas/Señales`, () => {
        const state = buildDemoState(id, 'es', scenario)
        // Como en la app: AppContext/DemoContext fijan el período en cada render.
        setPeriodPrefs(SETTINGS[mode])
        let out
        try { out = screens(state, PREFS[mode]) } finally { setPeriodPrefs({}) }
        const { kpis, cierre, goals } = out
        const inicio = kpis.cur.balance
        expect(kpis.cur.freeFlow).toBe(inicio)
        expect(kpis.cur.breakdown.total).toBe(inicio)            // modal Cierre de mes
        expect(cierre.total).toBe(inicio)                        // CashFlow
        expect(ladderTotal(kpis.cur.breakdown)).toBeCloseTo(inicio, 2) // la hoja
        expect(goals.month.left).toBe(inicio)
        // Los tramos son los del Inicio, uno por uno.
        const by = Object.fromEntries(kpis.cur.breakdown.lines.map(l => [l.key, l.amount]))
        expect(by).toEqual({ income: kpis.cur.totalInc, spent: kpis.cur.totalExp, pendingFixed: kpis.cur.pendingFixed, setAside: kpis.cur.setAside })
      })
    }
  }

  it('con un apartado: resta en su tramo y la escalera sigue cuadrando', () => {
    const state = buildDemoState(id, 'es', 'exitoso')
    const today = localDateStr()
    const setAsides = [{ id: 'sa-1', kind: 'setAside', dest: 'goal', goalId: 'g', date: today, amount: 1000 }]
    const { kpis, cierre } = screens(state, PREFS.calendar, { setAsides })
    const aside = kpis.cur.breakdown.lines.find(l => l.key === 'setAside')
    expect(aside.amount).toBe(1000)
    expect(kpis.cur.setAside).toBe(1000)
    expect(cierre.total).toBe(kpis.cur.balance)
    expect(ladderTotal(kpis.cur.breakdown)).toBeCloseTo(kpis.cur.balance, 2)
  })
})

describe('availableBreakdown', () => {
  const month = '2026-11'
  const per = periodOf(month)
  const incomes = [
    { id: 'i1', date: '2026-11-01', amount: 1000 },
    { id: 'i2', date: '2026-11-03', amount: 500, inv: true },
  ]
  const expenses = [
    { id: 'e1', date: '2026-11-02', amount: 200 },
    { id: 'e2', date: '2026-11-04', amount: 120, inv: true },
  ]
  const plan = [
    { kind: 'expense', status: 'pending', date: '2026-11-20', amount: 300, rule: {} },
    { kind: 'income', status: 'pending', date: '2026-11-25', amount: 700, rule: {} },
  ]

  it('tramos en orden de la resta, total = monthLeft().left', () => {
    const b = availableBreakdown({ incomes, expenses, plan, month, today: '2026-11-10' }, per)
    expect(b.lines.map(l => [l.key, l.op, l.amount])).toEqual([
      ['income', '+', 1000], ['spent', '-', 200], ['pendingFixed', '-', 300], ['setAside', '-', 0],
    ])
    expect(b.total).toBe(500)
    expect(b.total).toBe(monthLeft({ incomes, expenses, plan, month, today: '2026-11-10', range: per }).left)
    expect(ladderTotal(b)).toBe(b.total)
  })

  it('lo que no entra va aparte: ingresos fijos que faltan y el flujo de inversión', () => {
    const b = availableBreakdown({ incomes, expenses, plan, month, today: '2026-11-10' }, per)
    expect(b.excluded).toEqual([
      { key: 'pendingIncome', amount: 700, count: 1, page: 'recurring' },
      { key: 'inv', amount: 380, count: 2, page: 'movements' },
    ])
  })

  it('un período terminado no tiene fijos por pagar ni ingresos por llegar', () => {
    const b = availableBreakdown({ incomes, expenses, plan, month, today: '2026-12-02' }, per)
    expect(b.lines.find(l => l.key === 'pendingFixed').amount).toBe(0)
    expect(b.excluded.map(x => x.key)).toEqual(['inv'])
    expect(b.total).toBe(800)
  })

  it('respeta el período: desde el día de cobro corta por fechas, no por mes', () => {
    const p = periodOf('2026-11', { prefs: periodPrefs({ periodMode: 'payday', periodStartDay: 3 }) })
    const b = availableBreakdown({ incomes, expenses, month: '2026-11', today: '2026-11-10' }, p)
    // 3-nov → 2-dic: queda afuera el ingreso del 1 y el gasto del 2.
    expect(b.lines.find(l => l.key === 'income').amount).toBe(0)
    expect(b.lines.find(l => l.key === 'spent').amount).toBe(0)
    expect(b.period.start).toBe('2026-11-03')
  })
})
