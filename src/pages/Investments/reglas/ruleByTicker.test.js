import { describe, it, expect } from 'vitest'
import { ruleByTicker, summarizeRules } from './rules.js'

// 250 cierres que suben y al final caen bajo las medias / quedan lejos.
const series = (lastClose) => {
  const rows = []
  for (let i = 0; i < 250; i++) rows.push({ date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, close: 100 + i * 0.1 })
  rows.push({ date: '2026-12-11', close: lastClose })
  return rows
}

describe('ruleByTicker (Mi lista)', () => {
  it('da el mismo estado que Tus reglas hoy para cada activo seguido', () => {
    const hist = { AAA: series(90), BBB: series(200), CCC: null }
    const out = ruleByTicker(['AAA', 'BBB', 'CCC', 'DDD'], hist)
    const ref = summarizeRules([{ t: 'AAA', rows: hist.AAA }, { t: 'BBB', rows: hist.BBB }]).rows
    expect(out.AAA.state).toBe(ref[0].state)
    expect(out.AAA.state).toBe('meets')
    expect(out.BBB.state).toBe('far')
    expect(out.CCC.state).toBe('none') // la fuente falló
    expect(out.DDD.state).toBe('loading') // la historia no llegó
  })
  it('respeta la regla de la persona (RSI encendido bloquea el tramo)', () => {
    const hist = { AAA: series(90) }
    const plain = ruleByTicker(['AAA'], hist, { ladder: 'even', rsiRule: false })
    const rsi = ruleByTicker(['AAA'], hist, { ladder: 'even', rsiRule: true })
    expect(plain.AAA.state).toBe('meets')
    expect(rsi.AAA.state).not.toBe('meets')
  })
  it('lista vacía o sin historias', () => {
    expect(ruleByTicker([], {})).toEqual({})
    expect(ruleByTicker(['X'], undefined).X.state).toBe('loading')
  })
})
