// C-27 (18-dic-2026): el correo del DemoGate rellena «Crear cuenta», solo en este navegador.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { saveDemoEmail, readDemoEmail, clearDemoEmail, DEMO_EMAIL_KEY } from './demoEmail.js'
import { isAccountKey } from '../core/deviceOwner.js'

function memStore() {
  const m = new Map()
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }
}

describe('demoEmail', () => {
  it('guarda, lee y borra el correo; uno inválido no se guarda', () => {
    const s = memStore()
    expect(readDemoEmail(s)).toBe('')
    saveDemoEmail('no-es-correo', s)
    expect(readDemoEmail(s)).toBe('')
    saveDemoEmail('  ana@ejemplo.com ', s)
    expect(readDemoEmail(s)).toBe('ana@ejemplo.com')
    clearDemoEmail(s)
    expect(readDemoEmail(s)).toBe('')
  })
  it('sin almacenamiento no rompe', () => {
    expect(readDemoEmail(null)).toBe('')
    expect(() => saveDemoEmail('a@b.co', null)).not.toThrow()
    expect(() => clearDemoEmail(null)).not.toThrow()
  })
  it('es una clave del dispositivo, no de una cuenta', () => {
    expect(isAccountKey(DEMO_EMAIL_KEY)).toBe(false)
  })
  it('DemoGate lo guarda al pasar; AuthGate solo lo usa como valor inicial de «Crear cuenta» y lo borra al entrar', () => {
    const gate = readFileSync(new URL('./DemoGate.jsx', import.meta.url), 'utf8')
    expect(gate).toMatch(/saveDemoEmail\(cleanEmail\)/)
    const auth = readFileSync(new URL('../components/AuthGate.jsx', import.meta.url), 'utf8')
    expect(auth).toMatch(/useState\(\(\) => \(tab === 'signup' \? readDemoEmail\(\) : ''\)\)/)
    expect(auth).toMatch(/clearDemoEmail\(\)/)
    // Nada de este módulo viaja en una URL ni en una petición.
    const mod = readFileSync(new URL('./demoEmail.js', import.meta.url), 'utf8')
    expect(mod).not.toMatch(/fetch\(|XMLHttpRequest|location\.|searchParams/)
  })
})
