// Widgets de la app nativa (Fase 3, 3.2): el JSON que recibe
// MoyiqNative.setWidgetSnapshot dice lo mismo que el Inicio. Paridad con las
// funciones reales del Inicio (useHomeData → homeMonthTotals, HomeKpis →
// perDayAllowance, UpcomingPayments → upcomingFromRules) para las 4 personas
// del demo y sus dos escenarios, en días distintos del mes; "Ocultar montos"
// nunca deja pasar una cifra. Las fechas del demo se calculan al importar: cada
// día simulado reinicia los módulos con el reloj falso (como demoVerdict.test.js).
import { describe, it, expect, vi, afterEach } from 'vitest'

async function loadAt(date) {
  vi.useFakeTimers()
  vi.setSystemTime(date)
  vi.resetModules()
  const [demo, widget, model, periodPlanM, period, perDay, utils, setAside] = await Promise.all([
    import('../demo/demoData.js'),
    import('./widgetSnapshot.js'),
    import('../pages/Dashboard/dashboardModel.js'),
    import('../utils/periodPlan.js'),
    import('../utils/period.js'),
    import('../utils/perDay.js'),
    import('../utils/index.js'),
    import('../utils/setAside.js'),
  ])
  return { demo, widget, model, periodPlanM, period, perDay, utils, setAside }
}

// Lo que el Inicio pinta, con sus mismas llamadas.
function inicio(mods, st) {
  const { model, periodPlanM, period, perDay, utils } = mods
  const today = utils.localDateStr()
  const prefs = period.periodPrefs(st.settings)
  const activeMonth = period.currentPeriodKey(today, prefs)
  const rules = st.recurring || []
  const plan = periodPlanM.periodPlan(rules, activeMonth, { incomes: st.incomes, expenses: st.expenses, today, period: period.periodOf(activeMonth, { prefs, now: today }) })
  const { cur } = model.homeMonthTotals({ incomes: st.incomes, expenses: st.expenses, setAsides: st.setAsides, activeMonth, plan, prefs })
  const hasData = cur.incCount > 0 || cur.expCount > 0 || (cur.setAsideCount || 0) > 0
  const daysLeft = perDay.periodDaysLeft(activeMonth, { now: today, prefs })
  const pd = hasData ? perDay.perDayAllowance(cur.freeFlow, daysLeft) : null
  const upcoming = model.upcomingFromRules(rules, { incomes: st.incomes, expenses: st.expenses, today, days: 7, limit: Infinity, includeOverdue: true })
    .items.filter(it => !it.overdue).slice(0, 3)
  // Formato del Inicio: setMoneyLocale de la cuenta + fmtSignedMoney/fmtMoney.
  utils.setMoneyLocale(st.settings.currency, st.settings.language)
  const sym = utils.currencySymbol(st.settings.currency, st.settings.language)
  return {
    free: cur.freeFlow, hasData, daysLeft, pd, upcoming,
    freeText: utils.fmtSignedMoney(cur.freeFlow, sym),
    perDayText: pd ? utils.fmtMoney(pd.perDay, sym) : null,
    payText: upcoming.map(u => utils.fmtMoney(u.amount, sym)),
  }
}

function demoState(mods, id, scenario, lang) {
  const st = mods.demo.buildDemoState(id, lang, scenario)
  const split = mods.setAside.splitSetAsides(st.expenses)
  return { ...st, expenses: split.expenses, setAsides: split.setAsides }
}

afterEach(() => vi.useRealTimers())

const DAYS = [new Date(2026, 11, 3, 12), new Date(2026, 11, 18, 12), new Date(2027, 1, 26, 12)]
const LANG = { sofia: 'es', ve: 'es', us: 'en', de: 'de' }

describe('widget: mismas cifras que el Inicio (personas del demo)', () => {
  for (const when of DAYS) {
    it(`día ${when.toISOString().slice(0, 10)}`, async () => {
      const mods = await loadAt(when)
      for (const id of Object.keys(mods.demo.DEMO_PERSONAS)) {
        for (const scenario of ['exitoso', 'dificil']) {
          const st = demoState(mods, id, scenario, LANG[id])
          const home = inicio(mods, st)
          const snap = mods.widget.buildWidgetSnapshot({ ...st, now: new Date() })
          const tag = `${id}/${scenario}`
          expect(snap.v, tag).toBe(1)
          expect(snap.hidden, tag).toBe(false)
          expect(snap.currency, tag).toBe(st.settings.currency)
          expect(snap.lang, tag).toBe(LANG[id])
          expect(snap.availableRaw, tag).toBeCloseTo(home.free, 2)
          expect(snap.available, tag).toBe(home.freeText)
          expect(snap.hasData, tag).toBe(home.hasData)
          expect(snap.daysLeft, tag).toBe(home.daysLeft)
          expect(snap.perDay, tag).toBe(home.perDayText)
          if (home.pd) expect(snap.perDayRaw, tag).toBeCloseTo(home.pd.perDay, 2)
          else expect(snap.perDayRaw, tag).toBeNull()
          expect(snap.nextPayments.map(p => p.date), tag).toEqual(home.upcoming.map(u => u.date))
          expect(snap.nextPayments.map(p => p.amount), tag).toEqual(home.payText)
          expect(snap.nextPayments.map(p => p.amountRaw), tag).toEqual(home.upcoming.map(u => u.amount))
          expect(snap.nextPayments.length, tag).toBeLessThanOrEqual(3)
          // de hoy a 7 días, nunca vencidos
          const today = mods.utils.localDateStr()
          for (const p of snap.nextPayments) {
            expect(p.date >= today, tag).toBe(true)
            expect(p.name, tag).toBeTruthy()
          }
        }
      }
    })
  }

  it('el JSON de Sofía (co, mes difícil) el 18-dic-2026', async () => {
    const mods = await loadAt(new Date(2026, 11, 18, 12))
    const st = demoState(mods, 'sofia', 'dificil', 'es')
    const snap = JSON.parse(mods.widget.widgetSnapshotJson({ ...st, now: new Date() }))
    expect(Object.keys(snap)).toEqual(['v', 'updatedAt', 'lang', 'currency', 'hidden', 'hasData', 'available', 'availableRaw', 'perDay', 'perDayRaw', 'daysLeft', 'nextPayments'])
    expect(snap).toMatchObject({ v: 1, lang: 'es', currency: 'COP', hidden: false, daysLeft: 14 })
    expect(snap.available).toMatch(/^−?\$[\d.]+$/)
    for (const p of snap.nextPayments) expect(Object.keys(p)).toEqual(['name', 'amount', 'amountRaw', 'date'])
  })
})

describe('widget: ocultar montos', () => {
  it('con hideAmounts, "•••" y sin números en todo el JSON', async () => {
    const mods = await loadAt(new Date(2026, 11, 18, 12))
    for (const id of Object.keys(mods.demo.DEMO_PERSONAS)) {
      const st = demoState(mods, id, 'exitoso', LANG[id])
      const snap = mods.widget.buildWidgetSnapshot({ ...st, settings: { ...st.settings, hideAmounts: true }, now: new Date() })
      expect(snap.hidden).toBe(true)
      expect(snap.available).toBe('•••')
      expect(snap.availableRaw).toBeNull()
      expect(snap.perDayRaw).toBeNull()
      if (snap.perDay !== null) expect(snap.perDay).toBe('•••')
      for (const p of snap.nextPayments) { expect(p.amount).toBe('•••'); expect(p.amountRaw).toBeNull() }
      // Ninguna cifra de dinero en el texto: sin fechas, días ni versión no queda ningún dígito.
      const json = JSON.stringify({ ...snap, updatedAt: '', nextPayments: snap.nextPayments.map(p => ({ ...p, date: '', name: '' })), daysLeft: null, v: null })
      expect(json, id).not.toMatch(/\d/)
    }
  })
})

describe('widget: casos borde', () => {
  it('sin datos: disponible 0, sin cifra por día ni pagos', async () => {
    const { buildWidgetSnapshot } = await import('./widgetSnapshot.js')
    const snap = buildWidgetSnapshot({ settings: { currency: 'USD', language: 'en' }, now: new Date(2026, 11, 18, 12) })
    expect(snap).toMatchObject({ hasData: false, availableRaw: 0, available: '$0.00', perDay: null, perDayRaw: null, nextPayments: [] })
  })
  it('disponible negativo con signo menos tipográfico', async () => {
    const { buildWidgetSnapshot } = await import('./widgetSnapshot.js')
    const snap = buildWidgetSnapshot({ expenses: [{ id: 'e', date: '2026-12-02', amount: 50, category: 'Ocio' }], settings: { currency: 'EUR', language: 'de' }, now: new Date(2026, 11, 18, 12) })
    expect(snap.availableRaw).toBe(-50)
    expect(snap.available).toBe('−50,00 €')
    expect(snap.perDay).toBeNull()
  })
  it('borrado (sesión cerrada o app bloqueada): sin cifras', async () => {
    const { clearedWidgetSnapshot } = await import('./widgetSnapshot.js')
    const c = clearedWidgetSnapshot({ lang: 'pt', currency: 'BRL', now: new Date(2026, 11, 18) })
    expect(c).toMatchObject({ v: 1, cleared: true, hidden: true, hasData: false, available: '•••', availableRaw: null, perDay: null, nextPayments: [] })
  })
})

describe('pushWidgetSnapshot: nunca rompe la app', () => {
  it('sin plugin o sin el método: missing', async () => {
    const { pushWidgetSnapshot } = await import('./widgetSnapshot.js')
    expect(await pushWidgetSnapshot(null, '{}')).toBe('missing')
    expect(await pushWidgetSnapshot({}, '{}')).toBe('missing')
  })
  it('binario viejo (UNIMPLEMENTED): missing; otro error: error', async () => {
    const { pushWidgetSnapshot } = await import('./widgetSnapshot.js')
    const unimpl = { setWidgetSnapshot: () => Promise.reject(Object.assign(new Error('"MoyiqNative.setWidgetSnapshot()" is not implemented on android'), { code: 'UNIMPLEMENTED' })) }
    expect(await pushWidgetSnapshot(unimpl, '{}')).toBe('missing')
    expect(await pushWidgetSnapshot({ setWidgetSnapshot: () => Promise.reject(new Error('disk full')) }, '{}')).toBe('error')
  })
  it('manda { json } con el texto', async () => {
    const { pushWidgetSnapshot } = await import('./widgetSnapshot.js')
    const calls = []
    expect(await pushWidgetSnapshot({ setWidgetSnapshot: async (a) => { calls.push(a) } }, '{"v":1}')).toBe('ok')
    expect(calls).toEqual([{ json: '{"v":1}' }])
  })
})
