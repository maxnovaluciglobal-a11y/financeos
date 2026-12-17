import { describe, it, expect, afterEach } from 'vitest'
import {
  periodPrefs, periodOf, periodFor, inPeriod, periodPosition, periodMonths, prevPeriod,
  currentPeriodKey, setPeriodPrefs, getPeriodPrefs, periodDate, periodDayIndex,
} from './period.js'

const pay = (n) => ({ periodMode: 'payday', periodStartDay: n })
const Q = { periodMode: 'quincena' }

afterEach(() => setPeriodPrefs({}))

describe('periodPrefs', () => {
  it('por defecto es mes calendario', () => {
    expect(periodPrefs(undefined)).toEqual({ mode: 'calendar', startDay: 1 })
    expect(periodPrefs({})).toEqual({ mode: 'calendar', startDay: 1 })
    expect(periodPrefs({ periodMode: 'otra' })).toEqual({ mode: 'calendar', startDay: 1 })
  })
  it('día de cobro 1 es el mes calendario; se acota a 1–31', () => {
    expect(periodPrefs(pay(1)).mode).toBe('calendar')
    expect(periodPrefs(pay(45))).toEqual({ mode: 'payday', startDay: 31 })
    expect(periodPrefs(pay(0)).mode).toBe('calendar')
    expect(periodPrefs(pay('15'))).toEqual({ mode: 'payday', startDay: 15 })
  })
  it('sin setPeriodPrefs, las funciones usan el calendario', () => {
    expect(getPeriodPrefs().mode).toBe('calendar')
    expect(periodOf('2026-02')).toMatchObject({ start: '2026-02-01', end: '2026-02-28', days: 28 })
    expect(inPeriod('2026-02-14', '2026-02')).toBe(true)
    expect(inPeriod('2026-03-01', '2026-02')).toBe(false)
  })
})

describe('mes calendario', () => {
  it('días por mes, año bisiesto y cambio de año', () => {
    expect(periodOf('2028-02').days).toBe(29)
    expect(periodOf('2026-12')).toMatchObject({ start: '2026-12-01', end: '2026-12-31', days: 31 })
    expect(periodFor('2026-12-31', {}).key).toBe('2026-12')
    expect(periodFor('2027-01-01', {}).key).toBe('2027-01')
    expect(currentPeriodKey(new Date(2026, 11, 17))).toBe('2026-12')
  })
  it('posición: pasado, en curso (incluye hoy) y futuro', () => {
    const p = periodOf('2026-12')
    expect(periodPosition(p, '2026-12-17')).toMatchObject({ mode: 'current', day: 17, days: 31, daysLeft: 15 })
    expect(periodPosition(p, '2026-12-31')).toMatchObject({ mode: 'current', daysLeft: 1 })
    expect(periodPosition(p, '2027-01-02')).toMatchObject({ mode: 'past', day: 31, daysLeft: 0 })
    expect(periodPosition(p, '2026-11-30')).toMatchObject({ mode: 'future', day: 0, daysLeft: 31 })
  })
})

describe('desde el día de cobro', () => {
  const prefs = periodPrefs(pay(5))
  it('con N ≤ 15 el período lleva el nombre del mes en que empieza', () => {
    expect(periodOf('2026-12', { prefs })).toMatchObject({ start: '2026-12-05', end: '2027-01-04', days: 31 })
    expect(periodFor('2026-12-05', pay(5)).key).toBe('2026-12')
    expect(periodFor('2026-12-04', pay(5)).key).toBe('2026-11')
    expect(periodFor('2027-01-04', pay(5)).key).toBe('2026-12') // cambio de año
    expect(periodFor('2027-01-05', pay(5)).key).toBe('2027-01')
  })
  it('con N ≥ 16 lleva el nombre del mes en que termina', () => {
    const p30 = periodPrefs(pay(30))
    expect(periodOf('2026-12', { prefs: p30 })).toMatchObject({ start: '2026-11-30', end: '2026-12-29' })
    expect(periodFor('2026-12-30', pay(30)).key).toBe('2027-01')
    expect(periodFor('2026-12-29', pay(30)).key).toBe('2026-12')
    expect(periodFor('2026-12-31', pay(25)).key).toBe('2027-01') // cambio de año
    expect(periodOf('2027-01', { prefs: periodPrefs(pay(25)) })).toMatchObject({ start: '2026-12-25', end: '2027-01-24' })
  })
  it('días 29–31 en meses cortos: empieza el último día del mes', () => {
    const p31 = periodPrefs(pay(31))
    // feb-2027 tiene 28 días: el período que empieza en febrero arranca el 28.
    expect(periodOf('2027-03', { prefs: p31 })).toMatchObject({ start: '2027-02-28', end: '2027-03-30', days: 31 })
    expect(periodOf('2027-02', { prefs: p31 })).toMatchObject({ start: '2027-01-31', end: '2027-02-27', days: 28 })
    // abril tiene 30 días
    expect(periodOf('2027-05', { prefs: p31 })).toMatchObject({ start: '2027-04-30', end: '2027-05-30' })
    expect(periodFor('2027-02-28', pay(31)).key).toBe('2027-03')
    expect(periodFor('2027-02-27', pay(31)).key).toBe('2027-02')
    const p29 = periodPrefs(pay(29))
    expect(periodOf('2028-03', { prefs: p29 })).toMatchObject({ start: '2028-02-29', end: '2028-03-28' }) // bisiesto
    expect(periodOf('2027-03', { prefs: p29 })).toMatchObject({ start: '2027-02-28', end: '2027-03-28' })
  })
  it('los períodos seguidos no se solapan ni dejan huecos', () => {
    for (const n of [2, 5, 15, 16, 25, 28, 29, 30, 31]) {
      const prefs = periodPrefs(pay(n))
      let prev = periodOf('2026-10', { prefs })
      for (const ym of ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04']) {
        const p = periodOf(ym, { prefs })
        const next = new Date(prev.end); next.setUTCDate(next.getUTCDate() + 1)
        expect(p.start, `día ${n}, ${ym}`).toBe(next.toISOString().slice(0, 10))
        prev = p
      }
    }
  })
  it('toda fecha cae en el período de su clave', () => {
    for (const n of [5, 16, 30, 31]) {
      for (const d of ['2026-12-01', '2026-12-15', '2026-12-31', '2027-01-01', '2027-02-28', '2027-03-01']) {
        const p = periodFor(d, pay(n))
        expect(d >= p.start && d <= p.end, `día ${n}, ${d}`).toBe(true)
        expect(inPeriod(d, p.key, { prefs: periodPrefs(pay(n)) })).toBe(true)
      }
    }
  })
  it('meses que toca, índice de día, período anterior', () => {
    const p = periodOf('2026-12', { prefs })
    expect(periodMonths(p)).toEqual(['2026-12', '2027-01'])
    expect(periodDayIndex(p, '2027-01-01')).toBe(28)
    expect(periodDate(p, 28)).toBe('2027-01-01')
    expect(prevPeriod(p, prefs)).toMatchObject({ key: '2026-11', start: '2026-11-05', end: '2026-12-04' })
    const p31 = periodPrefs(pay(31))
    expect(prevPeriod(periodOf('2027-04', { prefs: p31 }), p31)).toMatchObject({ start: '2027-02-28', end: '2027-03-30' })
  })
  it('setPeriodPrefs cambia el default de inPeriod y periodOf', () => {
    setPeriodPrefs(pay(25))
    expect(inPeriod('2026-12-26', '2027-01')).toBe(true)
    expect(inPeriod('2026-12-24', '2027-01')).toBe(false)
    expect(currentPeriodKey('2026-12-26')).toBe('2027-01')
  })
})

describe('quincena', () => {
  const prefs = periodPrefs(Q)
  it('el mes en curso se resuelve a la quincena de hoy', () => {
    expect(periodOf('2026-12', { prefs, now: '2026-12-15' })).toMatchObject({ start: '2026-12-01', end: '2026-12-15', days: 15, half: 1 })
    expect(periodOf('2026-12', { prefs, now: '2026-12-16' })).toMatchObject({ start: '2026-12-16', end: '2026-12-31', days: 16, half: 2 })
    expect(periodOf('2027-02', { prefs, now: '2027-02-20' })).toMatchObject({ start: '2027-02-16', end: '2027-02-28', days: 13 })
    expect(periodOf('2028-02', { prefs, now: '2028-02-29' })).toMatchObject({ end: '2028-02-29', days: 14 })
  })
  it('otros meses y el scope "month" se ven enteros', () => {
    expect(periodOf('2026-11', { prefs, now: '2026-12-10' })).toMatchObject({ start: '2026-11-01', end: '2026-11-30' })
    expect(periodOf('2026-12', { prefs, now: '2026-12-10', scope: 'month' })).toMatchObject({ start: '2026-12-01', end: '2026-12-31' })
    expect(inPeriod('2026-12-20', '2026-12', { prefs, now: '2026-12-10', scope: 'month' })).toBe(true)
    expect(inPeriod('2026-12-20', '2026-12', { prefs, now: '2026-12-10' })).toBe(false)
  })
  it('periodFor y el período anterior cruzan el año', () => {
    expect(periodFor('2027-01-03', Q)).toMatchObject({ key: '2027-01', half: 1 })
    expect(prevPeriod(periodFor('2027-01-03', Q))).toMatchObject({ key: '2026-12', start: '2026-12-16', end: '2026-12-31' })
    expect(prevPeriod(periodFor('2026-12-20', Q))).toMatchObject({ start: '2026-12-01', end: '2026-12-15' })
    expect(periodPosition(periodFor('2026-12-20', Q), '2026-12-20')).toMatchObject({ day: 5, days: 16, daysLeft: 12 })
  })
})
