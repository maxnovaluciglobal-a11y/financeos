// Aviso local «Tu semana en moyiq» (2.5): opcional, en el teléfono, sin servidor.
import { describe, it, expect } from 'vitest'
import { planLocalAlerts, alertText, alertPrefs, DELIVER_HOUR } from './plan.js'

const exp = (date, amount) => ({ id: `${date}-${amount}`, date, amount, category: 'Alimentación' })
// Jueves 17 de diciembre de 2026, 10:00 (hora local).
const NOW = new Date(2026, 11, 17, 10, 0, 0).getTime()
const expenses = [exp('2026-12-15', 80), exp('2026-12-16', 20), exp('2026-12-09', 50)]
const weekly = (r) => r.alerts.filter(a => a.type === 'weekly')

describe('aviso del resumen semanal', () => {
  it('apagado por defecto y fuera de los tipos de siempre', () => {
    expect(weekly(planLocalAlerts({ expenses, now: NOW }))).toEqual([])
    expect(alertPrefs({})).not.toHaveProperty('weekly')
  })
  it('encendido: el próximo lunes a las 9:00 con lo gastado en los 7 días anteriores', () => {
    const r = planLocalAlerts({ expenses, settings: { weeklyRecap: { notify: true } }, now: NOW })
    const [a] = weekly(r)
    expect(a.key).toBe('weekly:2026-12-21')
    expect(a.at).toBe(new Date(2026, 11, 21, DELIVER_HOUR).getTime())
    expect(a.vars.amount).toBe(100)
  })
  it('respeta el día elegido y el mismo día antes de las 9:00', () => {
    const early = new Date(2026, 11, 17, 7, 0, 0).getTime() // jueves 7:00
    const [a] = weekly(planLocalAlerts({ expenses, settings: { weeklyRecap: { notify: true, day: 4 } }, now: early }))
    expect(a.key).toBe('weekly:2026-12-17')
  })
  it('lo ya entregado no se repite', () => {
    const ledger = { 'weekly:2026-12-21': NOW - 1 }
    expect(weekly(planLocalAlerts({ expenses, settings: { weeklyRecap: { notify: true } }, now: NOW, ledger }))).toEqual([])
  })
  it('sin movimientos recientes no avisa', () => {
    expect(weekly(planLocalAlerts({ expenses: [exp('2026-10-01', 10)], settings: { weeklyRecap: { notify: true } }, now: NOW }))).toEqual([])
  })
  it('texto: sin montos con «Ocultar montos»', () => {
    const t = (k, v) => (v ? `${k}:${JSON.stringify(v)}` : k)
    const money = (n) => `$${n}`
    const a = { type: 'weekly', vars: { amount: 100 } }
    expect(alertText(a, { t, money })).toEqual({ title: 'la.weekly.title', body: 'la.weekly.body:{"amount":"$100"}' })
    expect(alertText(a, { t, money, amounts: false }).body).toBe('la.weekly.bodyHidden')
  })
})
