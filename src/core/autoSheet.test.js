import { describe, it, expect, beforeEach } from 'vitest'
import { claimAutoSheet, autoSheetOwner, resetAutoSheet } from './autoSheet.js'

describe('una hoja automática por sesión', () => {
  beforeEach(() => resetAutoSheet())
  it('la primera que llega se queda con la sesión', () => {
    expect(claimAutoSheet('push')).toBe(true)
    expect(claimAutoSheet('nps')).toBe(false)
    expect(autoSheetOwner()).toBe('push')
  })
  it('la misma hoja puede volver a pedirla', () => {
    expect(claimAutoSheet('trial')).toBe(true)
    expect(claimAutoSheet('trial')).toBe(true)
  })
})
