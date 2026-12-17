import { describe, it, expect } from 'vitest'
import { snoozeUntil, readSnoozes, isSnoozed, withSnooze } from './snooze.js'

const NOW = new Date(2026, 11, 17, 15, 30).getTime()

describe('posponer avisos del Inicio', () => {
  it('hasta mañana = mañana a las 00:00; una semana = 7 días después a las 00:00', () => {
    expect(snoozeUntil('tomorrow', NOW)).toBe(new Date(2026, 11, 18).getTime())
    expect(snoozeUntil('week', NOW)).toBe(new Date(2026, 11, 24).getTime())
    // cambio de año
    expect(snoozeUntil('week', new Date(2026, 11, 29, 23, 0).getTime())).toBe(new Date(2027, 0, 5).getTime())
  })
  it('isSnoozed solo mientras no pasó la hora', () => {
    const map = withSnooze({}, ['budget:Ocio:2026-12'], snoozeUntil('tomorrow', NOW), NOW)
    expect(isSnoozed(map, 'budget:Ocio:2026-12', NOW)).toBe(true)
    expect(isSnoozed(map, 'budget:Ocio:2026-12', new Date(2026, 11, 18, 0, 0, 1).getTime())).toBe(false)
    expect(isSnoozed(map, 'otra', NOW)).toBe(false)
  })
  it('liberar con until null y limpiar lo vencido', () => {
    let map = withSnooze({ vieja: NOW - 3 * 864e5, a: NOW + 1000 }, ['b'], NOW + 5000, NOW)
    expect(map).toEqual({ a: NOW + 1000, b: NOW + 5000 })
    map = withSnooze(map, ['a'], null, NOW)
    expect(map).toEqual({ b: NOW + 5000 })
  })
  it('lectura tolerante', () => {
    expect(readSnoozes('no json')).toEqual({})
    expect(readSnoozes('[1]')).toEqual({})
    expect(readSnoozes('{"a":5,"b":"x"}')).toEqual({ a: 5 })
  })
})
