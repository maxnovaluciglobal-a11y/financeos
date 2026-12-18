// Fase 2 · 2.3 (benchmark Finanzas P14): tarjeta en cuotas. Cada cuota cae en
// su período y el Disponible y los presupuestos de cada mes cuentan
// exactamente la cuota de ese mes.
import { describe, it, expect, afterEach } from 'vitest'
import {
  buildInstallmentRows, installmentDates, splitAmount, cuotasCount, isInstallment,
  planRows, futureSiblings, siblingUpdates, openPlans, plansLeftTotal,
} from './installments.js'
import { availableBreakdown } from './availableBreakdown.js'
import { budgetUsage } from './budgets.js'
import { periodFor, periodOf, periodPrefs, setPeriodPrefs } from './period.js'
import { addMonthsYM } from './recurring.js'

afterEach(() => setPeriodPrefs({}))

const base = { description: 'Televisor', category: 'Hogar', method: 'Crédito', type: 'Deseo', notes: '', project: '', subcategory: '' }
const withIds = (rows) => rows.map((r, i) => ({ ...r, id: `c${i + 1}` }))

describe('cuotas: reparto y fechas', () => {
  it('cuotasCount acepta 2 a 48', () => {
    expect(cuotasCount(1)).toBe(0)
    expect(cuotasCount('')).toBe(0)
    expect(cuotasCount(2)).toBe(2)
    expect(cuotasCount('12')).toBe(12)
    expect(cuotasCount(49)).toBe(0)
  })
  it('splitAmount suma exactamente el total (la última absorbe el redondeo)', () => {
    expect(splitAmount(100, 3, 2)).toEqual([33.33, 33.33, 33.34])
    expect(splitAmount(1000, 3, 0)).toEqual([333, 333, 334])
    const parts = splitAmount(1234.57, 7, 2)
    expect(Math.round(parts.reduce((s, x) => s + x, 0) * 100) / 100).toBe(1234.57)
  })
  it('mes calendario: mismo día, acotado al último día del mes', () => {
    expect(installmentDates('2026-01-31', 4, periodPrefs({}))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
    expect(installmentDates('2026-12-18', 3, periodPrefs({}))).toEqual(['2026-12-18', '2027-01-18', '2027-02-18'])
  })
  for (const [label, settings] of [
    ['calendario', {}],
    ['día de cobro 5', { periodMode: 'payday', periodStartDay: 5 }],
    ['día de cobro 25', { periodMode: 'payday', periodStartDay: 25 }],
    ['día de cobro 31', { periodMode: 'payday', periodStartDay: 31 }],
    ['quincena', { periodMode: 'quincena' }],
  ]) {
    it(`${label}: cada cuota cae en el período siguiente, sin saltos ni repetidos`, () => {
      const prefs = periodPrefs(settings)
      for (const start of ['2026-01-30', '2026-01-31', '2026-02-28', '2026-12-04', '2026-12-26']) {
        const dates = installmentDates(start, 12, prefs)
        const k0 = periodFor(start, undefined, { prefs, scope: 'month' }).key
        dates.forEach((d, k) => expect(periodFor(d, undefined, { prefs, scope: 'month' }).key, `${start} cuota ${k + 1}`).toBe(addMonthsYM(k0, k)))
      }
    })
  }
})

describe('cuotas: filas', () => {
  const rows = buildInstallmentRows(base, { count: 6, total: 600_000, start: '2026-12-18', planId: 'p1', decimals: 0, prefs: periodPrefs({}) })
  it('6 filas con "Cuota n de 6" y el plan', () => {
    expect(rows).toHaveLength(6)
    expect(rows.every(isInstallment)).toBe(true)
    expect(rows.map(r => r.inst.n)).toEqual([1, 2, 3, 4, 5, 6])
    expect(rows.every(r => r.inst.of === 6 && r.inst.plan === 'p1' && r.inst.free === true)).toBe(true)
    expect(rows.every(r => r.amount === 100_000 && r.description === 'Televisor' && r.method === 'Crédito')).toBe(true)
  })
  it('en otra moneda, cada cuota guarda su parte original y la tasa', () => {
    const fx = buildInstallmentRows(base, { count: 3, total: 1569, start: '2026-12-18', planId: 'p2', prefs: periodPrefs({}),
      fx: { origTotal: 30, currency: 'USD', rate: 52.3, source: 'bcv', at: 1 } })
    expect(fx.map(r => r.origAmount)).toEqual([10, 10, 10])
    expect(fx.map(r => r.amount)).toEqual([523, 523, 523])
    expect(fx.every(r => r.origCurrency === 'USD' && r.fxRate === 52.3 && r.fxSource === 'bcv')).toBe(true)
  })
  it('sin cuotas válidas o sin monto, nada', () => {
    expect(buildInstallmentRows(base, { count: 1, total: 100, start: '2026-12-18', planId: 'x' })).toEqual([])
    expect(buildInstallmentRows(base, { count: 3, total: 0, start: '2026-12-18', planId: 'x' })).toEqual([])
  })
})

describe('paridad: el Disponible de cada mes incluye exactamente la cuota de ese mes', () => {
  const incomes = Array.from({ length: 14 }, (_, i) => {
    const ym = addMonthsYM('2026-11', i)
    return { id: `i${i}`, date: `${ym}-02`, amount: 1_000_000, source: 'Sueldo', category: 'Sueldo' }
  })
  const other = [{ id: 'g0', date: '2027-01-10', amount: 50_000, description: 'Super', category: 'Alimentación' }]
  for (const [label, settings] of [
    ['calendario', {}], ['día de cobro 25', { periodMode: 'payday', periodStartDay: 25 }], ['quincena (mes entero)', { periodMode: 'quincena' }],
  ]) {
    it(label, () => {
      setPeriodPrefs(settings)
      const prefs = periodPrefs(settings)
      const cuotas = withIds(buildInstallmentRows(base, { count: 12, total: 1_200_003, start: '2026-12-26', planId: 'tv', decimals: 0, prefs }))
      const k0 = periodFor('2026-12-26', undefined, { prefs, scope: 'month' }).key
      for (let k = -1; k <= 12; k++) {
        const month = addMonthsYM(k0, k)
        // Mes entero (también en quincena): las cuotas son mensuales.
        const per = periodOf(month, { prefs, scope: 'month' })
        const today = '2026-12-01'
        const without = availableBreakdown({ incomes, expenses: other, month, today }, per)
        const withC = availableBreakdown({ incomes, expenses: [...other, ...cuotas], month, today }, per)
        const expected = k >= 0 && k < 12 ? cuotas[k].amount : 0
        expect(Math.round((without.total - withC.total) * 100) / 100, `${month}`).toBe(expected)
        const spent = (b) => b.lines.find(l => l.key === 'spent')
        expect(spent(withC).amount - spent(without).amount, `${month} gastos`).toBe(expected)
        expect(spent(withC).count - spent(without).count, `${month} cantidad`).toBe(expected ? 1 : 0)
      }
    })
  }
  it('presupuestos: cada mes usa solo su cuota', () => {
    const cuotas = withIds(buildInstallmentRows(base, { count: 3, total: 300, start: '2026-12-18', planId: 'tv', decimals: 0, prefs: periodPrefs({}) }))
    const budgets = [{ id: 'b', category: 'Hogar', limit: 1000 }]
    for (const month of ['2026-12', '2027-01', '2027-02']) {
      expect(budgetUsage({ budgets, expenses: cuotas, activeMonth: month, settings: {} }).used, month).toBe(100)
    }
    expect(budgetUsage({ budgets, expenses: cuotas, activeMonth: '2027-03', settings: {} }).used).toBe(0)
  })
})

describe('cuotas: editar, borrar y la lista de compras abiertas', () => {
  const rows = withIds(buildInstallmentRows(base, { count: 6, total: 600, start: '2026-10-18', planId: 'p', decimals: 0, prefs: periodPrefs({}) }))
  const today = '2026-12-20' // pasaron oct, nov y dic
  it('las que faltan son las de fecha posterior a hoy', () => {
    expect(planRows(rows, rows[0]).map(r => r.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6'])
    expect(futureSiblings(rows, rows[2], today).map(r => r.id)).toEqual(['c4', 'c5', 'c6'])
    expect(futureSiblings(rows, rows[3], today).map(r => r.id)).toEqual(['c5', 'c6'])
  })
  it('editar cambia las que faltan y deja las pasadas y la fecha', () => {
    const after = { ...rows[3], amount: 120, description: 'TV 55', date: '2027-01-20' }
    const ups = siblingUpdates(rows, rows[3], after, today)
    expect(ups.map(r => r.id)).toEqual(['c5', 'c6'])
    expect(ups.every(r => r.amount === 120 && r.description === 'TV 55')).toBe(true)
    expect(ups.map(r => r.date)).toEqual([rows[4].date, rows[5].date])
    expect(siblingUpdates(rows, rows[3], { ...rows[3] }, today)).toEqual([])
    expect(siblingUpdates(rows, { ...base, id: 'x', amount: 1 }, { amount: 2 }, today)).toEqual([])
  })
  it('editar una cuota pasada aplica a las que faltan, nunca a otras pasadas', () => {
    const ups = siblingUpdates(rows, rows[0], { ...rows[0], category: 'Tecnología' }, today)
    expect(ups.map(r => r.id)).toEqual(['c4', 'c5', 'c6'])
  })
  it('compras abiertas: lo que queda, la próxima y el total', () => {
    const plans = openPlans([...rows, { id: 'z', amount: 5, date: '2026-12-01' }], today)
    expect(plans).toHaveLength(1)
    expect(plans[0]).toMatchObject({ plan: 'p', name: 'Televisor', of: 6, leftCount: 3, leftAmount: 300, total: 600, free: true })
    expect(plans[0].next.id).toBe('c4')
    expect(plansLeftTotal(plans)).toBe(300)
    expect(openPlans(rows, '2027-04-30')).toEqual([])
  })
})
