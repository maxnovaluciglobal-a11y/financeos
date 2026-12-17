import { describe, it, expect } from 'vitest'
import { perDayAllowance, periodDaysLeft } from './perDay.js'

describe('≈ por día bajo "Disponible del mes"', () => {
  it('reparte lo disponible en los días que faltan', () => {
    expect(perDayAllowance(140000, 14)).toEqual({ perDay: 10000, days: 14 })
    expect(perDayAllowance(500, 1)).toEqual({ perDay: 500, days: 1 })
  })
  it('nunca negativo ni con cero, y sin días no hay cifra', () => {
    expect(perDayAllowance(0, 10)).toBeNull()
    expect(perDayAllowance(-300, 10)).toBeNull()
    expect(perDayAllowance(300, 0)).toBeNull()
    expect(perDayAllowance(300, null)).toBeNull()
    expect(perDayAllowance(NaN, 3)).toBeNull()
  })
  it('días que faltan, hoy incluido, solo en el período en curso', () => {
    const cal = { mode: 'calendar', startDay: 1 }
    expect(periodDaysLeft('2026-12', { now: '2026-12-17', prefs: cal })).toBe(15)
    expect(periodDaysLeft('2026-12', { now: '2026-12-31', prefs: cal })).toBe(1)
    expect(periodDaysLeft('2026-11', { now: '2026-12-17', prefs: cal })).toBeNull()
    expect(periodDaysLeft('2027-02', { now: '2027-02-01', prefs: cal })).toBe(28)
  })
  it('día de cobro y quincena', () => {
    // cobro el 25: el período 2027-01 va del 25-dic al 24-ene
    expect(periodDaysLeft('2027-01', { now: '2026-12-25', prefs: { mode: 'payday', startDay: 25 } })).toBe(31)
    // quincena: el 10 de febrero faltan 6 días (10..15)
    expect(periodDaysLeft('2027-02', { now: '2027-02-10', prefs: { mode: 'quincena', startDay: 1 } })).toBe(6)
    // segunda quincena de febrero: 16..28
    expect(periodDaysLeft('2027-02', { now: '2027-02-16', prefs: { mode: 'quincena', startDay: 1 } })).toBe(13)
  })
})
