// 0.1 (18-dic-2026): en un dispositivo sin ajustes guardados, lo que trae el
// enlace del demo (utils/signupHint.js) va por encima del navegador.
import { describe, it, expect } from 'vitest'
import { firstRunSettings } from './index.js'

describe('firstRunSettings con lo que trae el demo', () => {
  it('el idioma y la moneda del demo mandan sobre el navegador', () => {
    const s = firstRunSettings(['en-US'], { language: 'es', currency: 'COP', country: 'CO' })
    expect(s.language).toBe('es')
    expect(s.currency).toBe('COP')
    expect(s.country).toBe('CO')
  })
  it('sin datos del demo, el navegador como antes', () => {
    const s = firstRunSettings(['de-DE'], null)
    expect(s.language).toBe('de')
  })
  it('solo el idioma: país y moneda siguen saliendo del navegador', () => {
    const browser = firstRunSettings(['es-MX'], null)
    const s = firstRunSettings(['es-MX'], { language: 'en' })
    expect(s.language).toBe('en')
    expect(s.currency).toBe(browser.currency)
  })
})

import { initialOnboardingCountry } from '../../i18n/region.js'

describe('onboarding: país inicial con lo que trae el demo', () => {
  it('el país del demo va antes que el navegador, solo en el primer uso', () => {
    expect(initialOnboardingCountry({ locales: ['en-US'], hint: 'DE' })).toBe('DE')
    expect(initialOnboardingCountry({ locales: ['en-US'] })).toBe('US')
    expect(initialOnboardingCountry({ saved: 'MX', hint: 'DE' })).toBe('MX')
    expect(initialOnboardingCountry({ settings: { onboardingDone: true, country: 'CL' }, hint: 'DE' })).toBe('CL')
  })
})
