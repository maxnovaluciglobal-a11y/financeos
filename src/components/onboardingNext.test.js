// C-08: cada destino del "Siguiente paso sugerido" tiene etiqueta en los 4 idiomas.
import { describe, it, expect } from 'vitest'
import { NEXT_PAGE, PAGE_LABEL } from './onboardingNext.js'
import { es } from '../i18n/es.js'
import { en } from '../i18n/en.js'
import { pt } from '../i18n/pt.js'
import { de } from '../i18n/de.js'

const FACTORS = ['cashFlow', 'emergencyCushion', 'debtLoad', 'goalsProgress', 'enjoyMargin', 'dataConsistency']

describe('onboarding · siguiente paso sugerido (C-08)', () => {
  it('cada factor del IQ Score lleva a una página', () => {
    for (const f of FACTORS) expect(NEXT_PAGE[f], f).toBeTruthy()
  })
  it('cada página destino tiene etiqueta', () => {
    for (const [factor, page] of Object.entries(NEXT_PAGE)) expect(PAGE_LABEL[page], `${factor} → ${page}`).toBeTruthy()
  })
  it('la etiqueta existe en es, en, pt y de', () => {
    for (const key of Object.values(PAGE_LABEL)) {
      for (const [code, d] of Object.entries({ es, en, pt, de })) expect(d[key], `${code}:${key}`).toBeTruthy()
    }
  })
  it('el margen para disfrutar lleva a Presupuestos', () => {
    expect(PAGE_LABEL[NEXT_PAGE.enjoyMargin]).toBe('nav.budgets')
  })
})
