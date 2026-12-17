// Lista de suscripciones (30-nov-2026): pausar/activar con "Deshacer", fecha corta y
// paridad/voz de las claves nuevas subs.list.* en los 4 idiomas.
import { describe, it, expect } from 'vitest'
import { toggledSub, toggleKeys, shortDate, overdueSubDates } from './subsList.js'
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

describe('A5 (barrido 2, 16-dic): el cobro vencido de una suscripción se ve como en Pagos fijos', () => {
  it('marca solo lo pendiente anterior a hoy y de reglas de suscripción', () => {
    const plan = [
      { ruleId: 'rs-s1', date: '2026-12-15', status: 'pending' },
      { ruleId: 'rs-s2', date: '2026-12-18', status: 'pending' },
      { ruleId: 'rs-s3', date: '2026-12-10', status: 'confirmed' },
      { ruleId: 'r-manual', date: '2026-12-01', status: 'pending' },
    ]
    const m = overdueSubDates(plan, '2026-12-16')
    expect([...m.keys()]).toEqual(['s1'])
    expect(m.get('s1')).toBe('2026-12-15')
  })
  it('con dos vencidos de la misma suscripción, la fecha más antigua; sin hoy, nada', () => {
    const plan = [
      { ruleId: 'rs-w', date: '2026-12-09', status: 'pending' },
      { ruleId: 'rs-w', date: '2026-12-02', status: 'pending' },
    ]
    expect(overdueSubDates(plan, '2026-12-16').get('w')).toBe('2026-12-02')
    expect(overdueSubDates(plan, '').size).toBe(0)
  })
})
