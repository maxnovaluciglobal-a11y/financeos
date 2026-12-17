// 0.3 (18-dic-2026): el pedido de avisos sale al crear el PRIMER pago fijo.
import { describe, it, expect } from 'vitest'
import { firstFixedCreated, fixedPaymentCount } from './firstFixed.js'

describe('primer pago fijo', () => {
  it('cuenta solo reglas de gasto', () => {
    expect(fixedPaymentCount([{ kind: 'expense' }, { kind: 'income' }, { kind: 'expense', source: 'subscription' }])).toBe(2)
    expect(fixedPaymentCount(null)).toBe(0)
  })
  it('de 0 a 1 o más es el momento; los que ya estaban no cuentan', () => {
    expect(firstFixedCreated(0, 1)).toBe(true)
    expect(firstFixedCreated(0, 3)).toBe(true)
    expect(firstFixedCreated(1, 2)).toBe(false)
    expect(firstFixedCreated(0, 0)).toBe(false)
  })
})
