// Decisión 2 del benchmark (18-dic-2026): "Tu plan de compras hoy" y los
// tramos por medias solo se ven si la persona los enciende. Por defecto,
// Resumen no lo muestra y Repartir arranca con "Escalonar por medias" apagado.
import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { LADDER_PREF, RSI_PREF, STAGGER_PREF, ruleActivated } from './rulePrefs.js'
import { STAGGER_KEY, readStagger } from '../planificar/Planificar.jsx'

const mem = (init = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
const prev = globalThis.localStorage
afterEach(() => { globalThis.localStorage = prev })

describe('plan de compras: solo si la persona lo enciende', () => {
  it('sin nada guardado: apagado (Resumen sin plan, Repartir sin tramos)', () => {
    globalThis.localStorage = mem()
    expect(ruleActivated()).toBe(false)
    expect(readStagger(mem())).toBe(false)
  })
  it('encendido a mano (Escalonar, escalera o RSI): se ve', () => {
    expect(STAGGER_PREF).toBe(STAGGER_KEY)
    for (const init of [{ [STAGGER_PREF]: '1' }, { [LADDER_PREF]: 'even' }, { [RSI_PREF]: '0' }]) {
      globalThis.localStorage = mem(init)
      expect(ruleActivated()).toBe(true)
    }
    globalThis.localStorage = mem({ [STAGGER_PREF]: '0' })
    expect(ruleActivated()).toBe(false)
  })
  it('Resumen y Repartir dependen del interruptor', () => {
    const hoy = readFileSync(new URL('../hoy/Hoy.jsx', import.meta.url), 'utf8')
    expect(hoy).toContain('const showPlan = ruleActivated()')
    expect(hoy.match(/\{showPlan && <TusReglasHoy/g)).toHaveLength(3)
    const ap = readFileSync(new URL('../planificar/Aportes.jsx', import.meta.url), 'utf8')
    expect(ap).toContain('{v3 && stagger && renderStagger && renderStagger(')
  })
})
