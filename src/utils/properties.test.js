// F-33 (18-dic-2026): Propiedades con "Agregar propiedad" y lista al registrar.
import { describe, it, expect } from 'vitest'
import { propertyNames, canonicalProperty, addPropertyPatch } from './properties.js'

describe('propiedades como lista (F-33)', () => {
  it('junta las creadas y los nombres ya usados, sin repetir mayúsculas ni espacios', () => {
    const names = propertyNames({
      settings: { properties: ['Depto Centro'] },
      incomes: [{ project: 'depto centro ' }, { project: 'Casa Playa' }, { project: '' }],
      expenses: [{ project: 'Casa  Playa' }],
      debts: [{ project: 'Local' }],
    })
    expect(names).toEqual(['Depto Centro', 'Casa Playa', 'Local'])
  })
  it('el texto libre de siempre se conserva y se mapea a la propiedad de la lista', () => {
    const names = ['Depto Centro', 'Casa Playa']
    expect(canonicalProperty(names, ' depto centro')).toBe('Depto Centro')
    expect(canonicalProperty(names, 'Otra')).toBe('Otra')
    expect(canonicalProperty(names, '')).toBe('')
  })
  it('agregar: nombre limpio, sin duplicados ni vacíos, sin tocar las que ya había', () => {
    expect(addPropertyPatch({}, '  Depto  Centro ')).toEqual({ properties: ['Depto Centro'] })
    expect(addPropertyPatch({ properties: ['A'] }, 'B')).toEqual({ properties: ['A', 'B'] })
    expect(addPropertyPatch({ properties: ['A'] }, 'a')).toBeNull()
    expect(addPropertyPatch({}, 'casa playa', ['Casa Playa'])).toBeNull()
    expect(addPropertyPatch({}, '   ')).toBeNull()
  })
  it('sin datos no rompe', () => {
    expect(propertyNames()).toEqual([])
    expect(propertyNames({ settings: { properties: 'x' } })).toEqual([])
  })
})
