// Paridad entre pantallas — QA pre-tiendas (23-nov-2026, auditoría
// 2026-11-23-revision-pre-tiendas/30-qa-funcional.md). Cada bloque fija una
// cifra que antes salía distinta (o con otro signo) según la pantalla.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fmtSignedMoney, setMoneyLocale } from './index.js'
import { calcNetWorth } from './netWorth.js'
import { withInvest } from './investNetWorth.js'

const src = (rel) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8')

describe('B3: patrimonio neto con su signo y una sola cifra', () => {
  it('activos 4.520 − pasivos 27.321,95 da −22.801,95 (nunca positivo)', () => {
    setMoneyLocale('USD', 'en')
    const nw = calcNetWorth({ goals: [{ saved: 4520 }], debts: [{ id: 1, balance: 27321.95 }], incomes: [], expenses: [], settings: {} })
    expect(nw.netWorth).toBeCloseTo(-22801.95, 2)
    expect(fmtSignedMoney(nw.netWorth, '$')).toBe('−$22,801.95')
    // Con Inversiones (12.500) es −10.301,95, la cifra de la página Patrimonio.
    const all = withInvest(nw, { amount: 12500, usd: 12500 })
    expect(fmtSignedMoney(all.netWorth, '$')).toBe('−$10,301.95')
  })

  it('toda pantalla con patrimonio usa useNetWorth (no su propio calcNetWorth)', () => {
    for (const f of ['pages/NetWorth/index.jsx', 'pages/Advisor/index.jsx', 'pages/Reports/index.jsx', 'pages/Panorama/AnalysisGrid.jsx']) {
      const s = src(f)
      expect(s, f).toContain("from '../../hooks/useNetWorth.js'")
      expect(s, f).not.toMatch(/calcNetWorth\(/)
    }
  })

  it('Modo Asesor y su PDF formatean el patrimonio con signo', () => {
    expect(src('pages/Advisor/index.jsx')).toContain('fmtSignedMoney(nw.netWorth')
    expect(src('pages/Advisor/ReportePDF.jsx')).toContain('fmtSignedMoney(netWorth.netWorth')
    expect(src('pages/Reports/ReportPDF.jsx')).toMatch(/const fmt = \(n, sym = '\$'\) => fmtSignedMoney/)
  })
})

describe('I1/I2: Inversiones del demo, una sola cifra y un solo "Depositado"', async () => {
  const { buildDemoInvestSnapshot } = await import('../demo/demoInvestSnapshot.js')
  const { createSampleMarketApi, createDemoMarketApi } = await import('../demo/demoMarketApi.js')
  const { demoInvestHoldings, demoInvestOps } = await import('../demo/demoInvestBook.js')
  const { demoOperations, demoHoldings } = await import('../demo/demoInvestHoy.js')
  const { positionRows } = await import('./investPositions.js')
  const { book } = await import('./investLedger.js')
  const { cashBook } = await import('./investCash.js')
  const { investValueForUser } = await import('./investNetWorth.js')

  // Una API "real" con precios distintos de los de ejemplo y tasa COP 3.526:
  // Panorama/Patrimonio tienen que dar lo mismo que la pantalla de Inversiones.
  const PRICES = { VOO: 612.5, AAPL: 271.3, MSFT: 402.1, 'BTC-USD': 91234 }
  const live = {
    quotes: async (l) => Object.fromEntries(l.filter(t => PRICES[t]).map(t => [t, { ticker: t, price: PRICES[t], currency: 'USD', changePct: 0.01 }])),
    crypto: async (l) => Object.fromEntries(l.filter(t => PRICES[t]).map(t => [t, { ticker: t, price: PRICES[t], currency: 'USD', changePct: 0.01 }])),
    fxLatam: async () => ({ rates: { COP: 3526, CLP: 940 }, sources: { COP: 'live', CLP: 'live' }, updatedAt: '2026-11-23T12:00:00Z' }),
  }

  it('el total de Panorama/Patrimonio = la suma de Portafolio, a precios y tasa reales', async () => {
    const api = createDemoMarketApi({ live: { ...createSampleMarketApi(), ...live }, sample: createSampleMarketApi() })
    const snap = await buildDemoInvestSnapshot({ api, now: Date.parse('2026-11-23T15:00:00Z') })
    const rows = positionRows(demoInvestHoldings(), await live.quotes(['VOO', 'AAPL', 'MSFT']).then(async q => ({ ...q, ...(await live.crypto(['BTC-USD'])) })), {})
    const sum = rows.rows ? rows.totals.value : rows.reduce((a, r) => a + (r.valueUsd || 0), 0)
    expect(snap.valueUsd).toBeCloseTo(sum, 2)
    expect(snap.valueUsd).not.toBeCloseTo(12500, 0)
    // Patrimonio cuenta posiciones + efectivo en el bróker (decisión de Walter,
    // 17-dic-2026): el mismo total que Inversiones (utils/investAccount.js).
    const { accountFigures } = await import('./investAccount.js')
    const allQ = await live.quotes(['VOO', 'AAPL', 'MSFT']).then(async q => ({ ...q, ...(await live.crypto(['BTC-USD'])) }))
    const F = accountFigures({ holdings: demoInvestHoldings(), quotes: allQ, rates: {}, ops: demoInvestOps(Date.parse('2026-11-23T15:00:00Z')) })
    expect(F.positionsUsd).toBeCloseTo(sum, 2)
    // Mismo tipo de cambio que Inversiones (3.526), no el fijo de moyiq (4.100).
    const inv = investValueForUser(snap, { currency: 'COP' }, () => null)
    expect(inv.usd).toBeCloseTo(F.totalUsd, 2)
    expect(inv.positionsUsd).toBeCloseTo(sum, 2)
    expect(inv.cashUsd).toBeCloseTo(F.cashUsd, 2)
    expect(inv.amount).toBeCloseTo(F.totalUsd * 3526, 0)
  })

  it('sin red, todo de ejemplo y rotulado (nunca mezcla)', async () => {
    const dead = { quotes: async () => ({}), crypto: async () => ({}), fxLatam: async () => null }
    const api = createDemoMarketApi({ live: { ...createSampleMarketApi(), ...dead }, sample: createSampleMarketApi() })
    const snap = await buildDemoInvestSnapshot({ api })
    expect(snap.sample).toBe(true)
    expect(snap.valueUsd).toBeCloseTo(12500, 2)
  })

  it('Resumen (Hoy) y Portafolio usan el mismo libro: mismo "Depositado"', () => {
    const opts = { ccyOf: () => 'USD', priceOf: () => 100, toUsd: (v) => v }
    const hoy = cashBook(demoOperations(), demoHoldings(), opts)
    const port = book(demoInvestOps(), demoInvestHoldings(), opts)
    expect(hoy.contributed).toBeCloseTo(port.contributed, 6)
    expect(hoy.contributed).toBeCloseTo(12000, 6)
    expect(hoy.cash).toBeCloseTo(port.cash, 6)
  })
})

describe('I5/I6: Inversiones del demo, mismo riesgo al stop y misma cinta en cada pantalla (30-nov-2026)', async () => {
  const { demoInvestHoldings, demoInvestQuotes, sharedDemoInvestStore } = await import('../demo/demoInvestBook.js')
  const { demoHoldings, demoHoyStore, demoMarket, demoQuotes, DEMO_CAPITAL } = await import('../demo/demoInvestHoy.js')
  const { demoMarketBar } = await import('../demo/demoMarket.js')
  const { createHoySampleApi, createSampleMarketApi } = await import('../demo/demoMarketApi.js')
  const { positionRows, riskSummary } = await import('./investPositions.js')
  const { STRIP_SYMS, VIX_SYM } = await import('./investHoy.js')

  it('Resumen y Portafolio leen las mismas posiciones y stops (antes VOO 510 + MSFT 330 frente a VOO 500)', () => {
    expect(demoHoldings()).toEqual(demoInvestHoldings())
    expect(demoQuotes()).toEqual(demoInvestQuotes())
  })

  it('mismo total, mismo "sin stop" y mismo % sobre el capital', () => {
    const p = positionRows(demoHoldings(), demoQuotes(), {}, { limit: 25 })
    const rs = riskSummary(p, DEMO_CAPITAL)
    // VOO (550 − 500) × 12 + MSFT (350 − 330) × 4 = 680; AAPL y BTC sin stop.
    expect(rs.totalRisk).toBeCloseTo(680, 6)
    expect(p.totals.risk).toBeCloseTo(680, 6)
    expect(rs.noStopCount).toBe(2)
    expect(p.totals.noStop).toBe(2)
    expect(rs.totalRiskPct).toBeCloseTo(680 / 20000, 9)
    expect(rs.top).toMatchObject({ t: p.totals.top.t, weight: p.totals.top.weight })
  })

  it('la tienda de Resumen es la de Portafolio: un stop cambiado se ve en las dos', async () => {
    const store = sharedDemoInvestStore()
    const hoy = demoHoyStore(store)
    const before = (await hoy.listHoldings()).data
    expect(before).toEqual((await store.listHoldings()).data)
    const aapl = before.find(x => x.t === 'AAPL')
    await store.setStop(aapl, 180)
    try {
      expect((await hoy.listHoldings()).data.find(x => x.t === 'AAPL').stop).toBe(180)
      expect((await hoy.getProfile()).data.capital).toBe((await store.getProfile()).data.capital)
    } finally {
      await store.setStop(aapl, null)
    }
  })

  it('cinta de ejemplo: Resumen y Mercado muestran las mismas cifras (petróleo, oro, VIX…)', () => {
    const hoy = Object.fromEntries(demoMarket().items.map(it => [it.sym, it]))
    const mkt = Object.fromEntries(demoMarketBar().items.map(it => [it.sym, it]))
    for (const sym of [...STRIP_SYMS, VIX_SYM]) {
      expect(hoy[sym]?.price, sym).toBe(mkt[sym]?.price)
      expect(hoy[sym]?.changePct, sym).toBe(mkt[sym]?.changePct)
    }
    // El minigráfico termina en el precio de la cinta.
    for (const sym of STRIP_SYMS) expect(hoy[sym].spark.at(-1), sym).toBeCloseTo(hoy[sym].price, 6)
    // Y el respaldo de cada pantalla cuando la API no responde da lo mismo.
    const a = createHoySampleApi().marketbar().items
    const b = createSampleMarketApi().marketbar().items
    expect(a.map(x => [x.sym, x.price])).toEqual(b.map(x => [x.sym, x.price]))
  })

  it('con datos reales las dos pantallas piden la cinta al mismo cliente (una respuesta)', () => {
    expect(src('pages/Investments/hoy/useHoyData.js')).toMatch(/api\.marketbar\(\)/)
    expect(src('pages/Investments/market/useMarket.js')).toMatch(/api\.marketbar\(\)/)
    expect(src('demo/demoMarketApi.js')).toContain("marketbar: one('marketbar'")
    // Resumen ya no tiene un cálculo de riesgo propio.
    const hoySrc = src('pages/Investments/hoy/Hoy.jsx')
    expect(hoySrc).toContain('riskSummary(positions')
    expect(hoySrc).not.toMatch(/computeRiskAtStop|heaviest\(/)
  })
})

describe('I3/I4: una tasa de ahorro y un IQ Score para el mismo mes', async () => {
  const { homeMonthTotals } = await import('../pages/Dashboard/dashboardModel.js')
  const { calcCoachMetrics } = await import('../data/coachRules.js')
  const { monthSavingRate } = await import('./monthLeft.js')
  const MONTH = '2026-11'
  const d = (day) => `${MONTH}-${String(day).padStart(2, '0')}`

  it('Inicio/Panorama = Diagnóstico = Reportes/Asesor (monthSavingRate), también a mitad de mes', () => {
    let seed = 3
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let i = 0; i < 500; i++) {
      const incomes = [{ date: d(1), amount: 1000 + Math.round(r() * 400000) / 100 }]
      const expenses = Array.from({ length: 1 + Math.floor(r() * 20) }, (_, j) => ({ date: d(1 + Math.floor(r() * 22)), amount: Math.round(r() * 30000) / 100, category: 'Ocio', id: `e${j}` }))
      // Un mes anterior completo: la proyección (FIN-2) daría otra cifra.
      expenses.push({ date: '2026-10-05', amount: 3000, category: 'Ocio', id: 'old' })
      incomes.push({ date: '2026-10-01', amount: 2500 })
      const home = homeMonthTotals({ incomes, expenses, activeMonth: MONTH, now: new Date(2026, 10, 22, 12) }).cur.savingRate
      const coach = calcCoachMetrics({ incomes, expenses, budgets: [], debts: [], goals: [], subs: [], settings: { activeMonth: MONTH } }).savingsRate
      const shared = monthSavingRate({ incomes, expenses, month: MONTH })
      expect(coach).toBeCloseTo(home, 10)
      expect(shared).toBeCloseTo(home, 10)
    }
  })

  it('Diagnóstico y Modo Asesor muestran el IQ Score (useIqScore), no un puntaje propio', () => {
    for (const f of ['pages/Coach/index.jsx', 'pages/Advisor/index.jsx', 'pages/Dashboard/useHomeData.jsx']) {
      expect(src(f), f).toContain('useIqScore()')
      expect(src(f), f).not.toMatch(/calcFinancialScore\(/)
    }
    expect(src('pages/Coach/index.jsx')).not.toMatch(/100 - warnings\.length/)
    expect(src('pages/Advisor/index.jsx')).not.toMatch(/scoreMap/)
    for (const f of ['pages/Advisor/index.jsx', 'pages/Reports/index.jsx']) expect(src(f), f).toContain('monthSavingRate(')
  })
})

describe('I7: Reportes cuadra con el Inicio y la regla 50/30/20 suma 100 %', async () => {
  const { reportFlow, incomeSplit } = await import('../pages/Reports/reportsModel.js')
  const { monthLeft } = await import('./monthLeft.js')
  it('Disponible del flujo = "Te queda" del Inicio y las partes suman los ingresos', () => {
    const m = monthLeft({ incomes: [{ date: '2026-11-01', amount: 4782.8 }], expenses: [{ date: '2026-11-02', amount: 2832.15 }], month: '2026-11' })
    const f = reportFlow({ ...m, pendingFixed: 691.97, left: Math.round((m.left - 691.97) * 100) / 100 })
    expect(f.available).toBeCloseTo(1258.68, 2)
    expect(f.spent + f.setAside + f.pendingFixed + f.available).toBeCloseTo(f.income, 2)
  })
  it('caso del QA: 2.654,27 necesidades + 177,88 deseos con 639 de cuotas pendientes da 100 %, no 113 %', () => {
    const r = incomeSplit({ income: 4782.8, spent: 2832.15, wants: 177.88 })
    expect((r.needs + r.wants + r.savings) / r.income).toBeCloseTo(1, 6)
    expect(r.savings / r.income).toBeCloseTo((4782.8 - 2832.15) / 4782.8, 6)   // = tasa de ahorro
  })
  it('Reportes usa monthLeft y reportFlow (no recalcula suscripciones ni cuotas)', () => {
    const s = src('pages/Reports/index.jsx')
    expect(s).toContain('monthLeft(')
    expect(s).toContain('<MoneyFlow flow={flow}')
    expect(s).not.toMatch(/necesidad\+totalDebt/)
  })
})

describe('I8: Proyección dice de dónde sale el flujo mensual y el % real del presupuesto', async () => {
  const { en } = await import('../i18n/en.js')
  const { es } = await import('../i18n/es.js')
  it('el flujo es el promedio de los últimos meses (todos los movimientos), no "de fijos"', () => {
    expect(en['cf.analysis.positive']).toContain('{n}')
    expect(en['cf.analysis.positive']).not.toMatch(/recurring monthly net flow/)
    expect(es['cf.analysis.positive']).not.toMatch(/movimientos fijos es/)
    expect(src('pages/CashFlow/index.jsx')).toContain('n: monthlyEstimate.monthsUsed')
  })
  it('el % de presupuesto usado no se recorta a 100 %', () => {
    expect(src('pages/CashFlow/index.jsx')).toContain('fmtPct(pctBudgetUsed')
  })
})

describe('I5: el tour describe la cifra que señala', async () => {
  // Diccionario principal + secciones diferidas (los textos de Ahorro fiscal viven en i18n/countryTools).
  const dicts = await import('../i18n/withSections.js').then(m => ({ es: m.es, en: m.en, pt: m.pt, de: m.de }))
  it('"Te queda" ya descuenta los fijos por pagar (UX-N2): el tour no dice que van aparte', () => {
    expect(dicts.en['demo.tour.kpiFree.body']).not.toMatch(/shown separately/)
    expect(dicts.es['demo.tour.kpiFree.body']).not.toMatch(/se muestran aparte/)
    expect(dicts.pt['demo.tour.kpiFree.body']).not.toMatch(/aparecem à parte/)
    expect(dicts.de['demo.tour.kpiFree.body']).not.toMatch(/separat angezeigt/)
  })
})

describe('I9: Ahorro fiscal EE. UU. en el idioma de la interfaz', async () => {
  const us = (await import('../config/aporte/us.js')).default
  // Diccionario principal + secciones diferidas (los textos de Ahorro fiscal viven en i18n/countryTools).
  const dicts = await import('../i18n/withSections.js').then(m => ({ es: m.es, en: m.en, pt: m.pt, de: m.de }))
  it('todo texto visible del config de EE. UU. es una clave presente en los 4 idiomas', () => {
    for (const f of ['titulo', 'subtitulo', 'disclaimer', 'ingresoLabel', 'aporteLabel', 'resumenTope', 'resumen']) {
      const key = us.i18n[f]
      for (const [l, d] of Object.entries(dicts)) expect(d[key], `${l} ${key}`).toBeTruthy()
    }
    expect(dicts.en['ahorroFiscal.us.capSummary']).not.toMatch(/Tope|según/)
    expect(dicts.es['ahorroFiscal.us.incomeLabel']).not.toMatch(/Annual/)
  })
  it('la pantalla precarga el ingreso anual estimado, no la suma del año', () => {
    const s = src('pages/AhorroFiscal/index.jsx')
    // Desde el 30-nov-2026 solo con ingresos en la moneda de la herramienta (utils/toolPrefill.js).
    expect(s).toContain('annualIncomeEstimate(prefillRecords(incomes, settings, config?.moneda), activeMonth)')
    expect(s).not.toMatch(/startsWith\(year\)\)\s*\n\s*\.reduce/)
  })
})
