// I-22 / UX-N1: en el demo, el veredicto del mes (utils/monthPace.js, el que
// comparten el Inicio y Panorama) acompaña al escenario. En la segunda mitad
// del mes, ya cobrado todo, el mes bueno va a buen ritmo y el difícil no; el
// veredicto nunca dice "vas bien" con "Te queda" en negativo.
//
// Ronda 3 (1-dic-2026): deterministas. Las fechas del demo (demoDates.js) se
// calculan al importar, así que cada día simulado reinicia los módulos y los
// importa con el reloj falso. Se recorren un mes de 31 días (diciembre de
// 2026), febrero de un año no bisiesto (2027) y un mes de 30 (abril de 2027).
// Además del veredicto del Inicio, se mira la proyección de fin de mes
// (Cierre del mes, Panorama), el IQ Score y el fondo de emergencia de Señales:
// el día 1 el alquiler se extrapolaba al mes entero (−$25,8 M, IQ 50,
// "0,0 meses") mientras el Inicio decía que ibas bien.
import { describe, it, expect, vi, afterEach } from 'vitest'

const MONTHS = [[2026, 11], [2027, 1], [2027, 3]] // [año, mes 0-11]

async function loadAt(date) {
  vi.useFakeTimers()
  vi.setSystemTime(date)
  vi.resetModules()
  const [demo, rec, model, pace, proj, iq, score, coach, utils] = await Promise.all([
    import('./demoData.js'),
    import('../utils/recurring.js'),
    import('../pages/Dashboard/dashboardModel.js'),
    import('../utils/monthPace.js'),
    import('../utils/projection.js'),
    import('../hooks/useIqScore.js'),
    import('../utils/financialScore.js'),
    import('../data/coachRules.js'),
    import('../utils/index.js'),
  ])
  return { demo, rec, model, pace, proj, iq, score, coach, utils }
}

function snapshot(mods, id, scenario) {
  const { demo, rec, model, pace, proj, iq, score, coach, utils } = mods
  const st = demo.buildDemoState(id, 'es', scenario)
  const M = utils.currentMonth()
  const today = utils.localDateStr()
  const personal = (rows) => rows.filter(r => !r.inv)
  const plan = rec.monthPlan(st.recurring || [], M, { incomes: st.incomes, expenses: st.expenses, today })
  const kp = model.homeMonthTotals({ incomes: personal(st.incomes), expenses: personal(st.expenses), activeMonth: M, plan })
  const p = proj.projectEndOfMonth({ incomes: personal(st.incomes), expenses: personal(st.expenses), activeMonth: M, pending: rec.pendingTotals(plan), plan })
  const inp = iq.iqScoreInputs({ ...st, rules: st.recurring, activeMonth: M, today })
  const iqScore = score.calcFinancialScore(inp).score
  const cm = coach.calcCoachMetrics({ ...st, incomes: personal(st.incomes), expenses: personal(st.expenses), subs: st.subscriptions, plan })
  return { v: pace.monthPace(kp.cur, M), left: kp.cur.freeFlow, p, iqScore, emergency: cm.emergencyFundMonths, hasEmergencyGoal: (st.goals || []).length > 0 }
}

afterEach(() => vi.useRealTimers())

describe('demo: veredicto del mes los días 23 y 28', () => {
  for (const dd of [23, 28]) {
    it(`día ${dd}: mes bueno a buen ritmo, mes difícil "te pasaste"`, async () => {
      const mods = await loadAt(new Date(2026, 11, dd, 12))
      for (const id of Object.keys(mods.demo.DEMO_PERSONAS)) {
        const good = snapshot(mods, id, 'exitoso')
        const hard = snapshot(mods, id, 'dificil')
        expect(good.v.level, id).toBe('ok')
        expect(good.left, id).toBeGreaterThan(0)
        expect(hard.v.level, id).toBe('risk')
        expect(hard.left, id).toBeLessThan(0)
      }
    }, 60000)
  }
})

describe.each(MONTHS)('demo: todos los días de %i-%i (mes 0-11)', (y, m) => {
  it('el mes bueno nunca en riesgo ni en negativo; el difícil siempre en negativo; la proyección no se dispara', async () => {
    const dim = new Date(y, m + 1, 0).getDate()
    for (let dd = 1; dd <= dim; dd++) {
      const mods = await loadAt(new Date(y, m, dd, 12))
      for (const id of Object.keys(mods.demo.DEMO_PERSONAS)) {
        const at = `${id} ${y}-${m + 1}-${dd}`
        const good = snapshot(mods, id, 'exitoso')
        const hard = snapshot(mods, id, 'dificil')
        // Inicio
        expect(good.v.level, at).not.toBe('risk')
        expect(good.left, at).toBeGreaterThan(0)
        expect(hard.left, at).toBeLessThan(0)
        // Cierre del mes y Panorama: el mes bueno cierra en positivo, como dice el Inicio.
        expect(good.p.projBal, at).toBeGreaterThan(0)
        // IQ Score y Señales: el mes bueno no se desploma ningún día.
        expect(good.iqScore, at).toBeGreaterThanOrEqual(70)
        if (good.hasEmergencyGoal) expect(good.emergency, at).toBeGreaterThanOrEqual(0.25)
        // Ningún escenario extrapola un fijo: el gasto proyectado no pasa de una
        // vez y media el mayor entre el mes promedio y lo gastado + lo que falta de fijos.
        for (const s of [good, hard]) {
          const cap = 1.5 * Math.max(s.p.avgExp, s.p.curExp + s.p.pendingExp)
          expect(s.p.projExp, at).toBeLessThanOrEqual(cap)
        }
      }
    }
  // Recarga los módulos una vez por día del mes: con la máquina cargada pasa de 60 s.
  }, 240000)
})

describe('demo: deudas y fijos coherentes (ronda 3)', () => {
  it('el vencimiento de cada deuda es la próxima vez que cae su día: la misma fecha que su cuota en Pagos fijos', async () => {
    for (const [y, m, dd] of [[2026, 11, 1], [2026, 11, 16], [2027, 1, 28], [2027, 3, 30]]) {
      const mods = await loadAt(new Date(y, m, dd, 12))
      const today = mods.utils.localDateStr()
      for (const id of Object.keys(mods.demo.DEMO_PERSONAS)) {
        const st = mods.demo.buildDemoState(id, 'es', 'exitoso')
        for (const debt of st.debts) {
          expect(debt.dueDate >= today, `${id} ${debt.creditor} ${today}`).toBe(true)
          const rule = st.recurring.find(r => r.source === 'debt' && r.id.endsWith(debt.id))
          if (rule) expect(mods.rec.nextOccurrenceOf(rule, today), `${id} ${debt.creditor}`).toBe(debt.dueDate)
        }
      }
    }
  })

  it('un ingreso fijo adelantado en el mes bueno queda vinculado a su ocurrencia y su "Próximo" pasa al mes siguiente', async () => {
    const mods = await loadAt(new Date(2026, 11, 1, 12))
    const st = mods.demo.buildDemoState('sofia', 'es', 'exitoso')
    const clases = st.incomes.find(r => r.source === 'Clases de diseño online' && r.date.startsWith('2026-12'))
    expect(clases.date).toBe('2026-12-01')
    expect(clases.recurringId).toBe('demo-rec-so-clases')
    expect(clases.occurrenceDate).toBe('2026-12-10')
    const rule = st.recurring.find(r => r.id === 'demo-rec-so-clases')
    const plan = mods.rec.monthPlan(st.recurring, '2026-12', { incomes: st.incomes, expenses: st.expenses, today: '2026-12-01' })
    const occ = plan.filter(o => o.ruleId === rule.id)
    expect(occ.map(o => o.status)).toEqual(['confirmed'])
    // Nada de ese ingreso queda como previsto (no se cuenta dos veces).
    expect(plan.some(o => o.ruleId === rule.id && o.status === 'pending')).toBe(false)
    expect(mods.rec.nextOpenOccurrence(rule, '2026-12-01', plan)).toBe('2027-01-10')
    // Un ingreso suelto (no es de una regla) se adelanta sin vínculo.
    const proyecto = st.incomes.find(r => r.source === 'Proyecto branding — startup LATAM')
    expect(proyecto.date).toBe('2026-12-01')
    expect(proyecto.recurringId).toBeUndefined()
  })
})
