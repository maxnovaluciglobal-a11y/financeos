// Lista de suscripciones (30-nov-2026): pausar/activar con "Deshacer", fecha corta y
// paridad/voz de las claves nuevas subs.list.* en los 4 idiomas.
import { describe, it, expect } from 'vitest'
import { toggledSub, toggleKeys, shortDate } from './subsList.js'
import { es } from '../../i18n/es.js'
import { en } from '../../i18n/en.js'
import { pt } from '../../i18n/pt.js'
import { de } from '../../i18n/de.js'

describe('toggledSub', () => {
  it('pausa una activa y activa una inactiva, sin tocar el resto', () => {
    const sub = { id: 'a', name: 'Netflix', amount: 10, status: 'active', priceHistory: [] }
    const off = toggledSub(sub, '2026-11-30T10:00:00.000Z')
    expect(off).toEqual({ ...sub, status: 'inactive', updatedAt: '2026-11-30T10:00:00.000Z' })
    expect(toggledSub(off, 'x').status).toBe('active')
    expect(sub.status).toBe('active') // no muta el original (el "Deshacer" lo reusa)
  })
})

describe('toggleKeys', () => {
  it('nombra la acción según el estado actual', () => {
    expect(toggleKeys({ status: 'active' })).toEqual({ action: 'subs.list.pause', toast: 'subs.list.toast.paused' })
    expect(toggleKeys({ status: 'inactive' })).toEqual({ action: 'subs.list.resume', toast: 'subs.list.toast.resumed' })
  })
})

describe('shortDate', () => {
  it('sin año en el año en curso y con año fuera de él', () => {
    expect(shortDate('2026-12-04', 'es', '2026-11-30')).not.toMatch(/2026/)
    expect(shortDate('2027-01-04', 'es', '2026-11-30')).toMatch(/2027/)
    expect(shortDate('', 'es', '2026-11-30')).toBe('')
  })
})

describe('claves subs.list.* (es/en/pt/de)', () => {
  const pick = (d) => Object.keys(d).filter(k => k.startsWith('subs.list.')).sort()
  const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort()
  it('las 4 lenguas tienen las mismas claves y variables', () => {
    const base = pick(es)
    expect(base.length).toBe(11)
    for (const d of [en, pt, de]) {
      expect(pick(d)).toEqual(base)
      for (const k of base) expect(vars(d[k])).toEqual(vars(es[k]))
    }
  })
  it('el interruptor nombra la suscripción', () => {
    for (const d of [es, en, pt, de]) {
      expect(d['subs.list.pause']).toContain('{name}')
      expect(d['subs.list.resume']).toContain('{name}')
    }
  })
  it('sin voseo, exclamaciones ni "por favor"; el alemán no tutea', () => {
    for (const k of pick(es)) {
      expect(es[k]).not.toMatch(/[!¡]/)
      expect(es[k]).not.toMatch(/\b(tenés|podés|querés|sabés|hacé|mirá|vos)\b/i)
      expect(es[k]).not.toMatch(/por favor/i)
    }
    for (const d of [en, pt, de]) for (const k of pick(d)) expect(d[k]).not.toMatch(/!/)
    for (const k of pick(de)) expect(de[k]).not.toMatch(/\b(du|dein|deine|dich|dir)\b/i)
  })
})
