import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { claimAutoSheet, autoSheetOwner, autoSheetFree, resetAutoSheet, lowPriorityDelay, AUTO_SHEET_PRIORITY, AUTO_SHEET_LOW_DELAY_MS } from './autoSheet.js'

const src = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8')

describe('una hoja automática por sesión', () => {
  beforeEach(() => resetAutoSheet(1000))
  it('la primera que llega se queda con la sesión', () => {
    expect(claimAutoSheet('push')).toBe(true)
    expect(claimAutoSheet('nps')).toBe(false)
    expect(autoSheetOwner()).toBe('push')
    expect(autoSheetFree('push')).toBe(true)
    expect(autoSheetFree('news')).toBe(false)
  })
  it('la misma hoja puede volver a pedirla', () => {
    expect(claimAutoSheet('trial')).toBe(true)
    expect(claimAutoSheet('trial')).toBe(true)
  })
  it('prioridad: cambio de cuenta > prueba > avisos > NPS > reseña > recorrido > novedades', () => {
    const at = (k) => AUTO_SHEET_PRIORITY.indexOf(k)
    expect(at('switch')).toBe(0)
    expect(at('trial')).toBeLessThan(at('push'))
    expect(at('push')).toBeLessThan(at('nps'))
    expect(at('local')).toBeLessThan(at('nps'))
    expect(at('nps')).toBeLessThan(at('review'))
    expect(at('review')).toBeLessThan(at('tour'))
    expect(at('tour')).toBeLessThan(at('news'))
  })
  it('las de menor prioridad esperan solo al principio de la sesión', () => {
    expect(lowPriorityDelay('trial', 1000)).toBe(0)
    expect(lowPriorityDelay('nps', 1000)).toBe(0)
    expect(lowPriorityDelay('news', 1000)).toBe(AUTO_SHEET_LOW_DELAY_MS)
    expect(lowPriorityDelay('tour', 1000 + 2000)).toBe(AUTO_SHEET_LOW_DELAY_MS - 2000)
    expect(lowPriorityDelay('tour', 1000 + AUTO_SHEET_LOW_DELAY_MS + 1)).toBe(0)
    // Más que los 4 s de la prueba y la NPS.
    expect(AUTO_SHEET_LOW_DELAY_MS).toBeGreaterThan(4000)
  })
})

// C-10 (revisión integral, 17-dic-2026): Novedades, "¿Primera vez…?" y el pedido
// de avisos locales de la app de tienda pasan por la misma regla.
describe('todas las hojas automáticas reservan turno', () => {
  it.each([
    ['components/WhatsNew.jsx', 'news'],
    ['components/help/useHelp.js', 'tour'],
    ['core/localAlerts/Host.jsx', 'local'],
    ['components/NpsPrompt.jsx', 'nps'],
    ['components/NpsPrompt.jsx', 'review'],
    ['components/ProTrialNotices.jsx', 'trial'],
    ['components/layout/Shell.jsx', 'push'],
    ['components/AccountSwitchNotice.jsx', 'switch'],
  ])('%s → %s', (file, kind) => {
    expect(src(file)).toContain(`claimAutoSheet('${kind}')`)
  })
  it('Novedades no se marca como vista si no consiguió la sesión', () => {
    const s = src('components/WhatsNew.jsx')
    expect(s.indexOf("if (!claimAutoSheet('news')) return")).toBeGreaterThan(-1)
    expect(s.indexOf("if (!claimAutoSheet('news')) return")).toBeLessThan(s.indexOf('save()\n      setNotes(show)'))
  })
})
