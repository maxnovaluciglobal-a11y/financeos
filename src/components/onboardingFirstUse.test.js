// Primer uso más corto (revisión integral 17-dic-2026: C-06, C-09, C-22, C-23,
// C-24, C-25). El paso 0 pide el país y una pregunta; moneda e idioma quedan
// plegados; nada de lo que se dejó de preguntar se pierde: sigue en Ajustes.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { es } from '../i18n/es.js'
import { en } from '../i18n/en.js'
import { pt } from '../i18n/pt.js'
import { de } from '../i18n/de.js'
import esUi from './proTrial/ui.es.js'
import enUi from './proTrial/ui.en.js'
import ptUi from './proTrial/ui.pt.js'
import deUi from './proTrial/ui.de.js'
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
  it('C-09 (18-dic): la oferta de la prueba es el cierre del paso 3 y la hoja aparte no sale ese día', () => {
    // «Ir al inicio» siempre; «Ir al inicio con 14 días de Pro» solo en la web, con la
    // prueba sin tarjeta y la cuenta elegible (mismo start_pro_trial de TrialStartButton).
    expect(src).toMatch(/t\('onboarding\.v2\.step3\.cta'\)/)
    expect(src).toMatch(/labelKey="proTrial\.goHomeWithPro"/)
    expect(src).toMatch(/const trialAllowed = config\.pricing\.noCardTrial === true && canShowWebCheckout\(\) && canShowProMarketing\(\)/)
    expect(src).toMatch(/const showTrial = trialAllowed && trialEligible/)
    expect(src).toMatch(/fetchTrialEligibility\(\)/)
    // Terminar el onboarding da por vista la hoja de ProTrialNotices.
    expect(src).toMatch(/markTrialNoticeSeen\('offer'\)/)
    for (const d of [esUi, enUi, ptUi, deUi]) expect(d['proTrial.goHomeWithPro']).toContain('{days}')
  })
  it('textos nuevos en los 4 idiomas; el paso 3 sin datos no muestra número (C-25, C-26)', () => {
    for (const d of [es, en, pt, de]) {
      for (const k of ['onboarding.v2.changeFormat', 'onboarding.v2.languageNow', 'onboarding.v2.chooseCountry']) expect(typeof d[k], k).toBe('string')
      // C-26 (18-dic-2026): el paso 3 sin datos ya no promete el número con el primer
      // movimiento; dice que aparece con más datos (iq.pending.*).
      expect(d['onboarding.v2.step3.empty']).toBeUndefined()
      for (const k of ['iq.pending.title', 'iq.pending.rule', 'iq.pending.aria', 'onboarding.v2.step3.addMore']) expect(typeof d[k], k).toBe('string')
      expect(d['onboarding.v2.properties']).toBeUndefined()
    }
  })
})
