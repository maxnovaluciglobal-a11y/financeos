import { describe, it, expect } from 'vitest'
import { recordUseDay, USE_DAYS_KEY, NPS_USE_DAYS, REVIEW_USE_DAYS } from './useDays.js'
import { npsTrigger } from './npsPrompt.js'
import { reviewTrigger } from './storeReviewTrigger.js'
import { isAccountKey } from '../core/deviceOwner.js'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(2026, 11, 29, 12).getTime()
function memStore() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}

describe('días de uso en el dispositivo', () => {
  it('cuenta cada día una sola vez', () => {
    const s = memStore()
    expect(recordUseDay(NOW, s)).toBe(1)
    expect(recordUseDay(NOW + 60_000, s)).toBe(1)
    expect(recordUseDay(NOW + DAY, s)).toBe(2)
  })
  it('sin almacenamiento o con un dato roto no adelanta nada', () => {
    expect(recordUseDay(NOW, null)).toBe(0)
    const s = memStore(); s.setItem(USE_DAYS_KEY, '{roto')
    expect(recordUseDay(NOW, s)).toBe(1)
  })
  it('es de la cuenta: otra persona en el mismo teléfono empieza de cero', () => {
    expect(isAccountKey(USE_DAYS_KEY)).toBe(true)
  })
  it('primer inicio con una cuenta vieja y llena de movimientos: no se pide nada (Apple 5.6.3)', () => {
    const useDays = recordUseDay(NOW, memStore())
    const old = { createdAt: NOW - 200 * DAY, movements: 500, now: NOW, useDays }
    expect(npsTrigger({ ...old, state: null })).toBeNull()
    expect(reviewTrigger({ ...old, native: true })).toBeNull()
  })
  it('se pide después de usarla varios días', () => {
    const old = { createdAt: NOW - 200 * DAY, movements: 500, now: NOW }
    expect(npsTrigger({ ...old, state: null, useDays: NPS_USE_DAYS - 1 })).toBeNull()
    expect(npsTrigger({ ...old, state: null, useDays: NPS_USE_DAYS })).toBe('movements10')
    expect(reviewTrigger({ ...old, native: true, useDays: REVIEW_USE_DAYS - 1 })).toBeNull()
    expect(reviewTrigger({ ...old, native: true, useDays: REVIEW_USE_DAYS })).toBe('movements30')
  })
})
