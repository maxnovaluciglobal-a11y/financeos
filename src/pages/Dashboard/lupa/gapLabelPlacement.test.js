// A-06 (17-dic-2026): el rótulo "$264.316 de margen" no puede salirse de la
// tarjeta, ni con la letra al 130 % ni entre 320 y 430 px de ancho.
import { describe, it, expect } from 'vitest'
import { gapLabelPlacement } from './ChartLupa.jsx'

// Resuelve las expresiones CSS que arma gapLabelPlacement para un ancho dado.
function px(expr, width) {
  const js = expr
    .replace(/calc\(/g, '(')
    .replace(/(\d+(?:\.\d+)?)%/g, (_, n) => `(${n}*${width}/100)`)
    .replace(/(\d+(?:\.\d+)?)px/g, '$1')
    .replace(/min\(/g, 'Math.min(').replace(/max\(/g, 'Math.max(')
  return Function(`return (${js})`)()
}

describe('gapLabelPlacement (A-06)', () => {
  it('va del lado con más lugar', () => {
    expect(gapLabelPlacement(30).side).toBe('right')
    expect(gapLabelPlacement(54.8).side).toBe('left')   // día 17 de 31: el caso de la auditoría
    expect(gapLabelPlacement(80).side).toBe('left')
  })

  it('el ancho máximo nunca deja que el rótulo pase el borde (320–430 px)', () => {
    const clear = 35
    for (const width of [280, 320, 343, 375, 390, 430]) {
      for (let left = 0; left <= 100; left += 2.5) {
        const { side, pos, maxWidth } = gapLabelPlacement(left, clear)
        const p = px(pos, width), mw = px(maxWidth, width)
        if (side === 'right') expect(p + clear + mw, `${width}/${left}`).toBeLessThanOrEqual(width - 4 + 1e-6)
        else expect(p - clear - mw, `${width}/${left}`).toBeGreaterThanOrEqual(4 - 1e-6)
        // Siempre queda lugar para la cifra (unos 90 px con la letra al 130 %).
        expect(mw, `${width}/${left}`).toBeGreaterThan(80)
      }
    }
  })
})
