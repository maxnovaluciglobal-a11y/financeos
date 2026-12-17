// Primer uso más corto (revisión integral 17-dic-2026: C-06, C-09, C-22, C-23,
// C-24, C-25). El paso 0 pide el país y una pregunta; moneda e idioma quedan
// plegados; nada de lo que se dejó de preguntar se pierde: sigue en Ajustes.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { es } from '../i18n/es.js'
import { en } from '../i18n/en.js'
import { pt } from '../i18n/pt.js'
import { de } from '../i18n/de.js'
import { SETTINGS_GROUPS } from '../pages/Settings/settingsIndex.js'

const src = readFileSync(new URL('./Onboarding.jsx', import.meta.url), 'utf8')
const items = (id) => SETTINGS_GROUPS.find(g => g.id === id).items.map(i => i.id)

describe('onboarding · primer uso', () => {
  it('C-06: Propiedades ya no se pregunta y sigue en Ajustes › Funciones', () => {
    expect(src).not.toContain('onboarding.v2.properties')
    expect(src).not.toContain('hasProperties')
    expect(items('features')).toContain('properties')
  })
  it('C-22: moneda e idioma plegados detrás de «Cambiar moneda o idioma», y siguen en Ajustes', () => {
    expect(src).toMatch(/aria-expanded=\{showFormat\}/)
    expect(src).toMatch(/id="onb-format" hidden=\{!showFormat\}/)
    expect(items('currency')).toEqual(expect.arrayContaining(['currency', 'language']))
  })
  it('C-24: los idiomas se muestran con su nombre, no con el código', () => {
    expect(src).not.toMatch(/l\.code\.toUpperCase\(\)/)
    expect(src).toMatch(/\{l\.name\}/)
  })
  it('C-23: sin país conocido no se puede continuar hasta elegir (sin Chile por defecto)', () => {
    expect(src).not.toMatch(/settings\.country \|\| 'CL'/)
    expect(src).toMatch(/disabled=\{busy \|\| !answers\.country\}/)
  })
  it('C-09: al terminar, el Inicio no vuelve a preguntar «¿Primera vez?»', () => {
    expect(src).toMatch(/markSeen\('dashboard'\)/)
  })
  it('textos nuevos en los 4 idiomas; el IQ Score se calcula con 6 factores (C-25)', () => {
    for (const d of [es, en, pt, de]) {
      for (const k of ['onboarding.v2.changeFormat', 'onboarding.v2.languageNow', 'onboarding.v2.chooseCountry']) expect(typeof d[k], k).toBe('string')
      expect(d['onboarding.v2.step3.empty']).toMatch(/\b6\b/)
      expect(d['onboarding.v2.properties']).toBeUndefined()
    }
  })
})
