// «Tu semana» (2.5): cálculo local del resumen semanal.
import { describe, it, expect } from 'vitest'
import { recapPrefs, recapWeek, nextRecapDay, recapCardDue, weeklyRecap, positiveNote, RECAP_CARD_DAYS } from './weeklyRecap.js'

// 2026-12-14 es lunes.
const MON = '2026-12-14'
const exp = (date, amount, category = 'Alimentación', extra = {}) => ({ id: `${date}-${amount}-${category}`, date, amount, category, ...extra })
const inc = (date, amount) => ({ id: `i-${date}`, date, amount, category: 'Sueldo' })

describe('preferencias', () => {
  it('sin dato: tarjeta encendida, lunes, aviso apagado', () => {
    expect(recapPrefs({})).toEqual({ card: true, day: 1, notify: false })
    expect(recapPrefs(null)).toEqual({ card: true, day: 1, notify: false })
  })
  it('respeta lo elegido y descarta días inválidos', () => {
    expect(recapPrefs({ weeklyRecap: { card: false, day: 0, notify: true } })).toEqual({ card: false, day: 0, notify: true })
    expect(recapPrefs({ weeklyRecap: { day: 9 } }).day).toBe(1)
  })
})

describe('la semana del resumen', () => {
  it('el lunes resume de lunes a domingo anteriores', () => {
    const w = recapWeek(MON, 1)
    expect(w).toMatchObject({ recapDay: MON, start: '2026-12-07', end: '2026-12-13', prevStart: '2026-11-30', prevEnd: '2026-12-06', nextEnd: '2026-12-20', daysSince: 0 })
  })
  it('el miércoles sigue siendo la semana del lunes', () => {
    expect(recapWeek('2026-12-16', 1)).toMatchObject({ recapDay: MON, daysSince: 2 })
  })
  it('con el domingo como día del resumen', () => {
    expect(recapWeek(MON, 0)).toMatchObject({ recapDay: '2026-12-13', start: '2026-12-06', end: '2026-12-12', daysSince: 1 })
  })
  it('próximo día del resumen, nunca hoy', () => {
    expect(nextRecapDay(MON, 1)).toBe('2026-12-21')
    expect(nextRecapDay('2026-12-17', 1)).toBe('2026-12-21')
    expect(nextRecapDay('2026-12-31', 1)).toBe('2027-01-04')
  })
})

describe('la tarjeta: una por semana', () => {
  const prefs = { card: true, day: 1 }
  it('sale el día del resumen y los siguientes, hasta descartarla', () => {
    expect(recapCardDue({ prefs, now: MON })).toBe(true)
    expect(recapCardDue({ prefs, now: '2026-12-16' })).toBe(RECAP_CARD_DAYS > 2)
    expect(recapCardDue({ prefs, now: '2026-12-18' })).toBe(false)
    expect(recapCardDue({ prefs, now: '2026-12-15', dismissed: MON })).toBe(false)
    // La semana siguiente vuelve.
    expect(recapCardDue({ prefs, now: '2026-12-21', dismissed: MON })).toBe(true)
  })
  it('apagada en Ajustes no sale', () => {
    expect(recapCardDue({ prefs: { card: false, day: 1 }, now: MON })).toBe(false)
  })
})

describe('weeklyRecap', () => {
  const expenses = [
    exp('2026-12-08', 100, 'Alimentación'),
    exp('2026-12-09', 50, 'Transporte'),
    exp('2026-12-10', 30, 'Ocio'),
    exp('2026-12-12', 20, 'Salud'),
    exp('2026-12-13', 60, 'Alimentación'),
    exp('2026-12-11', 999, 'Inversiones', { inv: true }), // inversión: no cuenta
    exp('2026-12-02', 300, 'Alimentación'), // semana anterior
    exp('2026-12-14', 40, 'Alimentación'), // hoy: es de la semana que empieza
  ]
  const incomes = [inc('2026-12-01', 2000)]
  const r = weeklyRecap({ incomes, expenses, now: MON })

  it('gasto de la semana sin inversiones y comparación con la anterior', () => {
    expect(r.spent).toBe(260)
    expect(r.prevSpent).toBe(300)
    expect(r.change).toBeCloseTo(-40 / 300)
  })
  it('las 3 categorías con más gasto, con su parte', () => {
    expect(r.top.map(c => c.cat)).toEqual(['Alimentación', 'Transporte', 'Ocio'])
    expect(r.top[0]).toMatchObject({ amount: 160 })
    expect(r.top[0].share).toBeCloseTo(160 / 260)
  })
  it('el Disponible del mes es la misma cuenta del Inicio', () => {
    // 2000 de ingreso − 300 − 260 − 40 (todo lo de diciembre sin inversiones)
    expect(r.left.total).toBe(1400)
    expect(r.left.days).toBe(18) // del 14 al 31, hoy incluido
    expect(r.left.perDay).toBeCloseTo(1400 / 18)
  })
  it('nota positiva: gastó menos que la semana anterior', () => {
    expect(r.note.key).toBe('less')
    expect(r.daysLogged).toBe(5)
    expect(r.hasData).toBe(true)
  })
  it('pagos fijos pendientes de la semana que empieza', () => {
    const rule = (id, description, amount, day) => ({
      id, kind: 'expense', source: 'manual', description, category: 'Servicios',
      amountMode: 'fixed', amounts: [{ from: '2026-01', amount }],
      schedule: { freq: 'monthly', day, anchorDate: `2026-01-${String(day).padStart(2, '0')}` }, startDate: '2026-01-01',
      autoConfirm: false, paused: false, skipped: [], createdAt: '2026-01-01',
    })
    const recurring = [rule('r1', 'Internet', 45, 16), rule('r2', 'Gimnasio', 30, 28)]
    const w = weeklyRecap({ incomes, expenses, recurring, now: MON })
    expect(w.fixed.map(f => f.name)).toEqual(['Internet'])
    expect(w.fixedTotal).toBe(45)
  })
  it('sin movimientos no hay nada que mostrar', () => {
    expect(weeklyRecap({ now: MON }).hasData).toBe(false)
  })
})

describe('nota positiva', () => {
  it('en orden: menos gasto, días anotados, presupuestos, margen, hábito', () => {
    expect(positiveNote({ spent: 50, prevSpent: 100, daysLogged: 1, exceeded: 2, left: null }).key).toBe('less')
    expect(positiveNote({ spent: 150, prevSpent: 100, daysLogged: 5, exceeded: 2, left: null })).toEqual({ key: 'days', vars: { n: 5 } })
    expect(positiveNote({ spent: 150, prevSpent: 100, daysLogged: 2, exceeded: 0, left: null }).key).toBe('budgets')
    expect(positiveNote({ spent: 150, prevSpent: 100, daysLogged: 2, exceeded: 1, left: { perDay: 10 } }).key).toBe('left')
    expect(positiveNote({ spent: 150, prevSpent: 0, daysLogged: 1, exceeded: null, left: null }).key).toBe('habit')
  })
})
