// Una sola hoja a la vista: la de abajo se aparta mientras otra está encima.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pushSheet, removeSheet, sheetsSnapshot, subscribeSheets, sheetPlace } from './sheetStack.js'

describe('sheetStack', () => {
  it('apila, avisa y saca en cualquier orden', () => {
    const a = {}, b = {}
    let n = 0
    const off = subscribeSheets(() => n++)
    pushSheet(a); pushSheet(b); pushSheet(b)
    expect(sheetsSnapshot()).toEqual([a, b])
    expect(sheetPlace(sheetsSnapshot(), a)).toEqual({ covered: true, nested: false })
    expect(sheetPlace(sheetsSnapshot(), b)).toEqual({ covered: false, nested: true })
    removeSheet(b)
    expect(sheetPlace(sheetsSnapshot(), a)).toEqual({ covered: false, nested: false })
    removeSheet(a); removeSheet(a)
    expect(sheetsSnapshot()).toEqual([])
    expect(n).toBe(4)
    off()
  })
  it('una hoja que no está en la pila no queda tapada', () => {
    expect(sheetPlace([{}], {})).toEqual({ covered: false, nested: false })
  })
  it('el CSS aparta la hoja tapada y no suma el velo de la anidada', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'sheet.module.css'), 'utf8')
    expect(css).toMatch(/\.root\[data-nested\] > \.scrim \{ background: transparent; \}/)
    expect(css).toMatch(/\.root\[data-covered="on"\] > \.sheet \{[^}]*sheetCover/)
    expect(css).toMatch(/@keyframes sheetCover \{ to \{ opacity: 0; visibility: hidden; \} \}/)
  })
})
