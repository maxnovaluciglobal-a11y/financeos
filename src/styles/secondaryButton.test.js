// Un botón secundario usa --ctl + --ctl-edge. Con --fill desaparece en claro:
// es el mismo color que la tarjeta (29-dic-2026).
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const SRC = join(import.meta.dirname, '..')
const files = readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith('.jsx'))

// Etiquetas <button …> completas, respetando las llaves de los atributos.
export function buttonTags(code) {
  return [...code.matchAll(/<button\b/g)].map((m) => {
    let i = m.index + 7
    let depth = 0
    while (i < code.length && !(code[i] === '>' && depth === 0)) {
      if (code[i] === '{') depth++
      else if (code[i] === '}') depth--
      i++
    }
    return code.slice(m.index, i)
  })
}

describe('botón secundario visible', () => {
  it('ningún <button> escribe --fill como fondo', () => {
    const bad = files.filter((f) => buttonTags(readFileSync(join(SRC, f), 'utf8'))
      .some((tag) => /background(Color)?:\s*'var\(--fill\)'/.test(tag)))
    expect(bad.map((f) => relative('.', f))).toEqual([])
  })
})
