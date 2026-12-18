// «Tu año en moyiq» (2.5): cálculo local y la imagen sin montos por defecto.
import { describe, it, expect, vi } from 'vitest'
import { yearRecapYear, yearRecap, longestWeekStreak, storyCards, shareLines, nextYearLine } from './yearRecap.js'
import { DEMO_PERSONAS, buildDemoState } from '../demo/demoData.js'

const row = (date, amount, category = 'Alimentación', extra = {}) => ({ id: `${date}-${amount}-${category}`, date, amount, category, ...extra })

describe('ventana: 1-dic a 31-ene', () => {
  it('diciembre resume el año en curso y enero el anterior', () => {
    expect(yearRecapYear(new Date(2026, 11, 1))).toBe(2026)
    expect(yearRecapYear(new Date(2026, 11, 31))).toBe(2026)
    expect(yearRecapYear(new Date(2027, 0, 31))).toBe(2026)
  })
  it('fuera de la ventana no hay resumen', () => {
    expect(yearRecapYear(new Date(2027, 1, 1))).toBeNull()
    expect(yearRecapYear(new Date(2026, 10, 30))).toBeNull()
  })
})

describe('racha de semanas', () => {
  it('cuenta semanas seguidas (lunes a domingo), no días', () => {
    // 2026-12-07 lunes … 2026-12-13 domingo; luego 14 y 21; hueco; 4-ene.
    expect(longestWeekStreak(['2026-12-07', '2026-12-13', '2026-12-14', '2026-12-21', '2027-01-04'])).toBe(3)
    expect(longestWeekStreak([])).toBe(0)
    expect(longestWeekStreak(['2026-12-31', '2027-01-01'])).toBe(1) // misma semana, cruza el año
  })
})

describe('yearRecap', () => {
  const incomes = [row('2026-03-01', 1000, 'Sueldo'), row('2026-04-01', 1000, 'Sueldo'), row('2025-12-01', 5000, 'Sueldo')]
  const expenses = [
    row('2026-03-05', 400, 'Alimentación'), row('2026-03-20', 100, 'Ocio'),
    row('2026-04-10', 900, 'Vivienda'),
    row('2026-04-12', 300, 'Inversiones', { inv: true }),
    row('2025-12-10', 50, 'Ocio'), // otro año
  ]
  const goals = [{ id: 'g1', target: 100, saved: 100 }, { id: 'g2', target: 300, saved: 100 }]
  const r = yearRecap({ incomes, expenses, goals, year: 2026, investOn: true })

  it('total ganado y gastado del año, sin inversiones ni otros años', () => {
    expect(r).toMatchObject({ income: 2000, spent: 1400, saved: 600 })
    expect(r.saveRate).toBeCloseTo(0.3)
  })
  it('categoría principal y mes más ahorrador', () => {
    expect(r.topCat).toMatchObject({ cat: 'Vivienda', amount: 900 })
    expect(r.topCat.share).toBeCloseTo(900 / 1400)
    expect(r.bestMonth).toMatchObject({ ym: '2026-03', saved: 500 })
    expect(r.bestMonth.saveRate).toBeCloseTo(0.5)
  })
  it('metas logradas y avance', () => {
    expect(r.goals).toMatchObject({ total: 2, done: 1, saved: 200 })
    expect(r.goals.progress).toBeCloseTo(0.5)
  })
  it('inversiones solo con el módulo encendido', () => {
    expect(r.invest).toMatchObject({ amount: 300 })
    expect(r.invest.share).toBeCloseTo(0.15)
    expect(yearRecap({ incomes, expenses, year: 2026, investOn: false }).invest).toBeNull()
  })
  it('5 a 7 tarjetas', () => {
    expect(storyCards(r)).toEqual(['totals', 'category', 'bestMonth', 'goals', 'streak', 'invest', 'next'])
    const lean = yearRecap({ incomes, expenses, year: 2026 })
    expect(storyCards(lean)).toEqual(['totals', 'category', 'bestMonth', 'streak', 'next'])
  })
  it('sin movimientos del año no hay datos', () => {
    expect(yearRecap({ incomes, expenses, year: 2024 }).hasData).toBe(false)
  })
})

describe('frase para el año que viene', () => {
  it('según la tasa de ahorro', () => {
    expect(nextYearLine(null).key).toBe('start')
    expect(nextYearLine(-0.1).key).toBe('reset')
    expect(nextYearLine(0.08)).toEqual({ key: 'step', vars: { pct: 0.15 } })
    expect(nextYearLine(0.18).vars.pct).toBe(0.2)
    expect(nextYearLine(0.3).key).toBe('keep')
  })
})

describe('imagen para compartir', () => {
  const r = yearRecap({
    incomes: [row('2026-02-01', 1000, 'Sueldo')],
    expenses: [row('2026-02-03', 250, 'Ocio'), row('2026-02-04', 100, 'Inversiones', { inv: true })],
    goals: [{ id: 'g', target: 100, saved: 40 }], year: 2026, investOn: true,
  })
  const f = (amounts) => {
    const money = vi.fn((n) => `$${n}`)
    const lines = shareLines(r, { t: (k, v) => `${k}${v ? JSON.stringify(v) : ''}`, pct: (n) => `${Math.round(n * 100)}%`, money, cat: c => c, month: m => m, amounts })
    return { lines, money }
  }
  it('por defecto solo porcentajes: ningún monto', () => {
    const { lines, money } = f(false)
    expect(money).not.toHaveBeenCalled()
    expect(lines.map(l => l.value).join(' ')).not.toMatch(/\$/)
    expect(lines.find(l => l.label === 'recap.share.saveRate').value).toBe('75%')
    expect(lines.find(l => l.label === 'recap.share.invest').value).toBe('10%')
    expect(lines.find(l => l.label === 'recap.share.streak').value).toBe('recap.streak.value.many{"n":2}')
  })
  it('con «Incluir montos» lleva las cifras', () => {
    const { lines, money } = f(true)
    expect(money).toHaveBeenCalled()
    expect(lines[0]).toEqual({ label: 'recap.share.income', value: '$1000' })
  })
})

describe('funciona con el demo', () => {
  it('cada persona arma su historia de diciembre (5 a 7 tarjetas)', () => {
    const now = new Date()
    const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
    for (const id of Object.keys(DEMO_PERSONAS)) {
      const st = buildDemoState(id, 'es')
      const r = yearRecap({ incomes: st.incomes, expenses: st.expenses, goals: st.goals, year })
      // En enero, los meses del demo caen en dos años: basta con que haya datos.
      if (now.getMonth() === 0 && !r.hasData) continue
      expect(r.hasData, id).toBe(true)
      const n = storyCards(r).length
      expect(n, id).toBeGreaterThanOrEqual(5)
      expect(n, id).toBeLessThanOrEqual(7)
    }
  })
})
