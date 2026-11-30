import { describe, it, expect } from 'vitest'
import { sourceKey } from './recurringLabels.js'

describe('etiqueta del origen de un pago fijo', () => {
  it('un ingreso manual dice Ingreso fijo', () => expect(sourceKey(undefined, true)).toBe('movl.tag.fixedIncome'))
  it('un gasto manual dice Pago fijo', () => expect(sourceKey('manual', false)).toBe('rec.source.manual'))
  it('suscripciones y deudas conservan su origen', () => {
    expect(sourceKey('subscription', false)).toBe('rec.source.subscription')
    expect(sourceKey('debt', true)).toBe('rec.source.debt')
  })
})
