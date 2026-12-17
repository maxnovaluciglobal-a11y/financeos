// Aviso inferior (Toast): letra blanca legible en los dos temas y "Deshacer"
// con área de toque de 44 px (revisión integral 17-dic-2026).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'Toast.jsx'), 'utf8')
const tokens = readFileSync(join(here, '../../styles/tokens.css'), 'utf8')

const hex = (name) => tokens.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`))[1]
const lum = (h) => {
  const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

describe('Toast', () => {
  it('usa colores de paleta fijos (no los semánticos que cambian con el tema)', () => {
    expect(src).toMatch(/background: isError \? 'var\(--red-700\)' : 'var\(--purple-700\)'/)
    expect(src).not.toMatch(/var\(--grn\)/)
  })
  it('letra blanca a 4,5:1 o más sobre los dos fondos', () => {
    expect(ratio('#FFFFFF', hex('--purple-700'))).toBeGreaterThanOrEqual(4.5)
    expect(ratio('#FFFFFF', hex('--red-700'))).toBeGreaterThanOrEqual(4.5)
  })
  it('el botón de acción mide al menos 44 × 44', () => {
    expect(src).toMatch(/minHeight: 44,/)
    expect(src).toMatch(/minWidth: 44,/)
  })
})
