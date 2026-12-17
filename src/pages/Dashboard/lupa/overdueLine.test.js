// P-15 (revisión 17-dic-2026): con pagos vencidos, el mensaje principal del
// Inicio lo dice primero y no felicita por el ritmo.
import { describe, it, expect } from 'vitest'
import { paceLine, overdueLine } from './lupaText.js'
import { es } from '../../../i18n/es.js'

const t = (k, v = {}) => String(es[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(v[n] ?? `{${n}}`))
const fmt = (n) => `$${n}`
const ahead = { gap: 120, even: false, cause: null, left: 900, today: 10, days: 31 }

describe('paceLine con vencidos', () => {
  it('sin vencidos, el ritmo de siempre', () => {
    expect(paceLine(ahead, { t, fmt }).kind).toBe('ahead')
    expect(paceLine(ahead, { t, fmt, overdue: { count: 0, amount: 0 } }).kind).toBe('ahead')
  })
  it('con vencidos, primero los vencidos (aunque el ritmo vaya bien)', () => {
    const line = paceLine(ahead, { t, fmt, overdue: { count: 3, amount: 568000 } })
    expect(line.kind).toBe('overdue')
    expect(line.text).toBe('Tienes 3 pagos vencidos por $568000')
    expect(line.text).not.toMatch(/menos de lo previsto/)
  })
  it('singular, y también sin ritmo que medir', () => {
    expect(paceLine(null, { t, fmt, overdue: { count: 1, amount: 50 } }).text).toBe('Tienes 1 pago vencido por $50')
    expect(paceLine({ ...ahead, cause: 'fixed' }, { t, fmt, overdue: { count: 2, amount: 9 } }).kind).toBe('overdue')
  })
  it('overdueLine es null sin vencidos', () => {
    expect(overdueLine(null, { t, fmt })).toBeNull()
    expect(overdueLine({ count: 0, amount: 0 }, { t, fmt })).toBeNull()
  })
})
