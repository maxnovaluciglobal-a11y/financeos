import { describe, it, expect } from 'vitest'
import { sortSignalsBySeverity } from './coachRules.js'

describe('A2 (barrido 2, 16-dic): las señales "para revisar" van primero', () => {
  it('warning antes que attention e info (antes el 0 de warning se leía como falso)', () => {
    const sigs = [
      { id: 'a', severity: 'attention' },
      { id: 'i', severity: 'info' },
      { id: 'w1', severity: 'warning' },
      { id: 'a2', severity: 'attention' },
      { id: 'w2', severity: 'warning' },
    ]
    const ids = sortSignalsBySeverity(sigs).map(s => s.id)
    expect(ids).toEqual(['w1', 'w2', 'a', 'a2', 'i'])
    // Panorama: las 2 primeras coinciden con el conteo "2 para revisar".
    expect(sortSignalsBySeverity(sigs).slice(0, 2).every(s => s.severity === 'warning')).toBe(true)
  })
  it('no muta la lista y tolera severidad desconocida', () => {
    const sigs = [{ id: 'x' }, { id: 'w', severity: 'warning' }]
    expect(sortSignalsBySeverity(sigs).map(s => s.id)).toEqual(['w', 'x'])
    expect(sigs[0].id).toBe('x')
  })
})
