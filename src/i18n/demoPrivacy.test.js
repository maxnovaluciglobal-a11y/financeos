// Dónde se guardan los datos (17-dic-2026, decisión de Walter): el demo y el pie
// de Inversiones decían cosas distintas. El demo decía «Con tu cuenta, tus
// finanzas se guardan en tu dispositivo» (y en la app de tienda «…tus ingresos,
// gastos y presupuestos se guardan en tu teléfono»), sin decir que Inversiones se
// guarda en la cuenta, en nuestro servidor. Quedó el texto más prudente, el del pie
// de Inversiones (invest.privacy, aprobado en investPrivacy.test.js), palabra por
// palabra en los dos lugares. Pendiente de revisión del abogado.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { es, en, pt, de } from './withSections.js'

describe('texto de privacidad del demo = pie de Inversiones', () => {
  for (const [lang, d] of Object.entries({ es, en, pt, de })) {
    it(lang, () => {
      expect(typeof d['invest.privacy']).toBe('string')
      expect(d['demo.cta.privacy']).toBe(d['invest.privacy'])
      expect(d['demo.cta.sub']).toBeUndefined()
      expect(d['demo.cta.subNative']).toBeUndefined()
    })
  }
  it('la tarjeta del demo muestra ese texto, también en la app de tienda', () => {
    const src = readFileSync(new URL('../demo/DemoShell.jsx', import.meta.url), 'utf8')
    expect(src).toContain("t('demo.cta.privacy')")
    expect(src).not.toMatch(/demo\.cta\.sub/)
  })
})
