import { describe, it, expect } from 'vitest'
import {
  layoutKey, isMappingComplete, findLayout, saveLayout, merchantOf,
  setCategoryForMerchant, withTemplateDateFormat, LAYOUTS_KEY, LAYOUTS_MAX,
} from './importSpeed.js'

function memStorage() {
  const m = new Map()
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m }
}

const HEADERS = ['Fecha', 'Descripción', 'Monto']
const MAP = { date: 'Fecha', description: 'Descripción', amount: 'Monto', category: '', account: '' }
const SINGLE = { mode: 'single', negativeIsExpense: true }

describe('layoutKey', () => {
  it('ignora mayúsculas y espacios, respeta el orden', () => {
    expect(layoutKey([' Fecha ', 'MONTO'])).toBe(layoutKey(['fecha', 'monto']))
    expect(layoutKey(['a', 'b'])).not.toBe(layoutKey(['b', 'a']))
    expect(layoutKey([])).toBe('')
    expect(layoutKey(null)).toBe('')
  })
})

describe('isMappingComplete', () => {
  it('monto único necesita fecha, detalle y monto', () => {
    expect(isMappingComplete(MAP, SINGLE)).toBe(true)
    expect(isMappingComplete({ ...MAP, amount: '' }, SINGLE)).toBe(false)
    expect(isMappingComplete({ ...MAP, date: '' }, SINGLE)).toBe(false)
  })
  it('cargo/abono necesita al menos una de las dos', () => {
    const dc = { mode: 'debit_credit' }
    expect(isMappingComplete({ date: 'F', description: 'D', debit: 'Cargo' }, dc)).toBe(true)
    expect(isMappingComplete({ date: 'F', description: 'D' }, dc)).toBe(false)
  })
})

describe('formato recordado', () => {
  it('guarda y vuelve a encontrar el mismo encabezado', () => {
    const st = memStorage()
    expect(findLayout(HEADERS, st)).toBeNull()
    saveLayout(HEADERS, MAP, { ...SINGLE, dateFormat: 'DMY' }, st)
    const hit = findLayout(HEADERS, st)
    expect(hit.mapping).toEqual({ date: 'Fecha', description: 'Descripción', amount: 'Monto' })
    expect(hit.modeConfig).toEqual({ mode: 'single', negativeIsExpense: true, dateFormat: 'DMY' })
  })

  it('no guarda montos ni detalles, solo nombres de columna', () => {
    const st = memStorage()
    saveLayout(HEADERS, MAP, SINGLE, st)
    const raw = st.getItem(LAYOUTS_KEY)
    expect(Object.keys(JSON.parse(raw)[0]).sort()).toEqual(['key', 'mapping', 'modeConfig', 'savedAt'])
  })

  it('otro encabezado no usa el formato guardado', () => {
    const st = memStorage()
    saveLayout(HEADERS, MAP, SINGLE, st)
    expect(findLayout(['Fecha', 'Detalle', 'Monto'], st)).toBeNull()
  })

  it('un mapeo incompleto no se guarda', () => {
    const st = memStorage()
    saveLayout(HEADERS, { ...MAP, amount: '' }, SINGLE, st)
    expect(st.getItem(LAYOUTS_KEY)).toBeNull()
  })

  it('el último guardado queda primero y hay tope', () => {
    const st = memStorage()
    for (let i = 0; i < LAYOUTS_MAX + 5; i++) saveLayout([`F${i}`, 'D', 'M'], { date: `F${i}`, description: 'D', amount: 'M' }, SINGLE, st)
    const list = JSON.parse(st.getItem(LAYOUTS_KEY))
    expect(list).toHaveLength(LAYOUTS_MAX)
    expect(findLayout([`F${LAYOUTS_MAX + 4}`, 'D', 'M'], st)).not.toBeNull()
    expect(findLayout(['F0', 'D', 'M'], st)).toBeNull()
  })

  it('lo guardado roto o sin almacenamiento no rompe', () => {
    const st = memStorage()
    st.setItem(LAYOUTS_KEY, '{no es json')
    expect(findLayout(HEADERS, st)).toBeNull()
    expect(() => saveLayout(HEADERS, MAP, SINGLE, st)).not.toThrow()
    expect(findLayout(HEADERS, null)).toBeNull()
    expect(() => saveLayout(HEADERS, MAP, SINGLE, { getItem: () => null, setItem: () => { throw new Error('quota') } })).not.toThrow()
  })
})

describe('categoría por comercio', () => {
  const rows = [
    { description: 'COMPRA UBER *TRIP 123', type: 'expense', category: '' },
    { description: 'UBER *TRIP 456', type: 'expense', category: 'Ocio', categorySuggested: true },
    { description: 'UBER EATS', type: 'expense', category: 'Importado' },
    { description: 'UBER *TRIP 789', type: 'expense', category: 'Viajes' }, // la eligió el archivo
    { description: 'UBER *TRIP 999', type: 'expense', category: 'Comida', categoryByRule: true },
    { description: 'UBER REEMBOLSO', type: 'income', category: '' },
    { description: 'JUMBO', type: 'expense', category: '' },
  ]

  it('merchantOf salta palabras de cartola', () => {
    expect(merchantOf(rows[0])).toBe('uber')
    expect(merchantOf({ description: 'PAGO 12345' })).toBe('')
  })

  it('aplica a las filas abiertas del mismo comercio y tipo', () => {
    const { rows: next, propagated } = setCategoryForMerchant(rows, 0, 'Transporte')
    expect(propagated).toBe(2)
    expect(next.map(r => r.category)).toEqual(['Transporte', 'Transporte', 'Transporte', 'Viajes', 'Comida', '', ''])
    expect(next[1].categorySuggested).toBe(false)
    expect(next[0].categoryByUser).toBe(true)
  })

  it('no pisa lo que la persona ya eligió en otra fila', () => {
    const first = setCategoryForMerchant(rows, 1, 'Ocio').rows
    const { rows: next } = setCategoryForMerchant(first, 0, 'Transporte')
    expect(next[1].category).toBe('Ocio')
  })

  it('vaciar la categoría no toca las demás filas', () => {
    const { rows: next, propagated } = setCategoryForMerchant(rows, 0, '')
    expect(propagated).toBe(0)
    expect(next[1].category).toBe('Ocio')
  })

  it('índice fuera de rango no cambia nada', () => {
    expect(setCategoryForMerchant(rows, 99, 'X')).toEqual({ rows, propagated: 0 })
  })
})

// Un formato recordado antes del arreglo de dic-2026 no trae dateFormat: al
// aplicarlo no tiene que borrar el de la plantilla del banco.
describe('withTemplateDateFormat', () => {
  it('completa el dateFormat que le falta al formato recordado', () => {
    expect(withTemplateDateFormat({ mode: 'single', negativeIsExpense: true }, 'DD/MM/YYYY'))
      .toEqual({ mode: 'single', negativeIsExpense: true, dateFormat: 'DD/MM/YYYY' })
  })
  it('el dateFormat recordado manda sobre el de la plantilla', () => {
    expect(withTemplateDateFormat({ mode: 'single', dateFormat: 'MM/DD/YYYY' }, 'DD/MM/YYYY').dateFormat).toBe('MM/DD/YYYY')
  })
  it('sin plantilla queda igual', () => {
    expect(withTemplateDateFormat({ mode: 'single' }, undefined)).toEqual({ mode: 'single' })
  })
})
