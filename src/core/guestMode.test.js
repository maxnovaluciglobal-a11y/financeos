// Decisión 7 (18-dic-2026): «Probar sin cuenta», solo en un dispositivo donde
// nunca entró una cuenta y sin licencia; la cuenta se sugiere desde el 3.er movimiento.
import { describe, it, expect, beforeEach, vi } from 'vitest'

const mem = new Map()
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size } }

const { canUseGuestMode, isGuestActive, enterGuestMode, clearGuestMode, leaveGuestForSignup, shouldPromptGuestBackup, GUEST_MODE_KEY, GUEST_PROMPT_MIN_MOVEMENTS } = await import('./guestMode.js')
const { isAccountKey } = await import('./deviceOwner.js')

beforeEach(() => mem.clear())

describe('canUseGuestMode', () => {
  it('solo dispositivo sin cuenta y sin licencia', () => {
    expect(canUseGuestMode({ fresh: true, licenseKey: '' })).toBe(true)
    expect(canUseGuestMode({ fresh: false, licenseKey: '' })).toBe(false)
    expect(canUseGuestMode({ fresh: true, licenseKey: 'abc' })).toBe(false)
  })
})

describe('marca del modo sin cuenta', () => {
  it('se activa, se lee y se borra', () => {
    expect(isGuestActive({ fresh: true, licenseKey: '' })).toBe(false)
    expect(enterGuestMode()).toBe(true)
    expect(isGuestActive({ fresh: true, licenseKey: '' })).toBe(true)
    clearGuestMode()
    expect(isGuestActive({ fresh: true, licenseKey: '' })).toBe(false)
  })
  it('queda inerte en cuanto el dispositivo tuvo una cuenta (nunca abre datos de otra)', () => {
    mem.set(GUEST_MODE_KEY, '1')
    expect(isGuestActive({ fresh: false, licenseKey: '' })).toBe(false)
  })
  it('es una clave del dispositivo', () => {
    expect(isAccountKey(GUEST_MODE_KEY)).toBe(false)
  })
  it('crear cuenta borra la marca y va a «Crear cuenta»', () => {
    mem.set(GUEST_MODE_KEY, '1')
    const assign = vi.fn()
    leaveGuestForSignup({ location: { assign } })
    expect(mem.has(GUEST_MODE_KEY)).toBe(false)
    expect(assign.mock.calls[0][0]).toMatch(/\?signup$/)
  })
})

describe('sugerencia de crear la cuenta', () => {
  it('una vez, desde el 3.er movimiento, solo sin cuenta', () => {
    const n = GUEST_PROMPT_MIN_MOVEMENTS
    expect(shouldPromptGuestBackup({ active: true, movementCount: n - 1, seen: false })).toBe(false)
    expect(shouldPromptGuestBackup({ active: true, movementCount: n, seen: false })).toBe(true)
    expect(shouldPromptGuestBackup({ active: true, movementCount: n, seen: true })).toBe(false)
    expect(shouldPromptGuestBackup({ active: false, movementCount: 9, seen: false })).toBe(false)
  })
})
