// public/theme-boot.js corre antes que la app: si tira un error, no borra la
// cookie vieja de Skew Protection y la app queda en blanco (17-dic-2026: dos
// IIFE seguidas sin ";" se leían como una llamada y el segundo bloque no corría).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function run() {
  const cookies = []
  const listeners = []
  const ctx = {
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => null, setItem() {} },
    document: { documentElement: { setAttribute() {} }, set cookie(v) { cookies.push(v) } },
    window: { addEventListener: (type, fn, capture) => listeners.push({ type, capture }), matchMedia: null, location: { reload() {} } },
  }
  vm.runInNewContext(readFileSync(new URL('../../public/theme-boot.js', import.meta.url), 'utf8'), ctx)
  return { cookies, listeners }
}

describe('public/theme-boot.js', () => {
  it('corre entero: borra __vdpl en /app/assets y escucha la falla del script principal', () => {
    const { cookies, listeners } = run()
    expect(cookies.some(c => /^__vdpl=; path=\/app\/assets; max-age=0/.test(c))).toBe(true)
    expect(cookies.every(c => /max-age=0/.test(c))).toBe(true)
    expect(listeners).toContainEqual({ type: 'error', capture: true })
  })
})
