// 0.1 (benchmark 18-dic-2026): el «Empezar» del demo lleva idioma, país y moneda
// al registro, y la app los usa antes que el idioma del navegador.
import { describe, it, expect } from 'vitest'
import { parseSignupHint, captureSignupHint, readSignupHint, SIGNUP_HINT_KEY, SIGNUP_HINT_TTL_MS } from './signupHint.js'
import { demoSignupHref, APP_SIGNUP_URL, NATIVE_SIGNUP_PATH } from '../demo/demoSignup.js'
import { isAccountKey } from '../core/deviceOwner.js'
import { authTabFromSearch } from './deepLink.js'
import { DEMO_PERSONAS } from '../demo/demoData.js'
import { PERSONA_LANG } from '../demo/demoLanguage.js'

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }

describe('parseSignupHint', () => {
  it('lee lang, cur y country válidos', () => {
    expect(parseSignupHint('?signup&ref=demo&lang=es&cur=COP&country=CO')).toEqual({ language: 'es', currency: 'COP', country: 'CO' })
    expect(parseSignupHint('?lang=pt-BR')).toEqual({ language: 'pt' })
  })
  it('sin moneda, la del país; valores desconocidos se ignoran', () => {
    expect(parseSignupHint('?country=MX')).toEqual({ country: 'MX', currency: 'MXN' })
    expect(parseSignupHint('?lang=fr&cur=XXX&country=ZZ')).toBe(null)
    expect(parseSignupHint('?signup&ref=demo')).toBe(null)
    expect(parseSignupHint('')).toBe(null)
  })
})

describe('guardado (sobrevive al correo de confirmación)', () => {
  it('se guarda, se lee y vence', () => {
    const s = mem()
    const now = 1_000_000
    expect(captureSignupHint('?lang=es&cur=COP', s, now)).toEqual({ language: 'es', currency: 'COP' })
    expect(readSignupHint(s, now + 1000)).toEqual({ language: 'es', currency: 'COP' })
    expect(readSignupHint(s, now + SIGNUP_HINT_TTL_MS + 1)).toBe(null)
  })
  it('una URL sin datos no pisa lo guardado', () => {
    const s = mem()
    captureSignupHint('?lang=de', s, 5)
    expect(captureSignupHint('?signup', s, 6)).toBe(null)
    expect(readSignupHint(s, 7)).toEqual({ language: 'de' })
  })
  it('es una clave del dispositivo, no de una cuenta', () => {
    expect(isAccountKey(SIGNUP_HINT_KEY)).toBe(false)
  })
})

describe('demoSignupHref (UX-N4 + 0.1)', () => {
  it('abre crear cuenta, con origen, idioma, moneda y país', () => {
    const url = new URL(demoSignupHref({ lang: 'es', currency: 'COP', country: 'CO' }))
    expect(url.origin + url.pathname).toBe('https://app.moyiq.app/app/')
    expect(authTabFromSearch(url.search)).toBe('signup')
    expect(url.searchParams.get('ref')).toBe('demo')
    expect(parseSignupHint(url.search)).toEqual({ language: 'es', currency: 'COP', country: 'CO' })
  })
  it('sin datos queda igual que antes; en la app nativa, dentro del bundle', () => {
    expect(demoSignupHref()).toBe(APP_SIGNUP_URL)
    expect(demoSignupHref({ native: true, lang: 'en' })).toBe(`${NATIVE_SIGNUP_PATH}&lang=en`)
  })
  it.each(Object.keys(PERSONA_LANG))('persona %s: lo que ve en el demo llega al registro', (id) => {
    const p = DEMO_PERSONAS[id]
    expect(p?.currency && p?.country).toBeTruthy()
    const href = demoSignupHref({ lang: PERSONA_LANG[id], currency: p.currency, country: p.country })
    expect(parseSignupHint(new URL(href).search)).toEqual({ language: PERSONA_LANG[id], currency: p.currency, country: p.country })
  })
  it.each(['es', 'en', 'pt', 'de'])('%s: el idioma del demo viaja tal cual', (lang) => {
    expect(parseSignupHint(new URL(demoSignupHref({ lang })).search)?.language).toBe(lang)
  })
})
