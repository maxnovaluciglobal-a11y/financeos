// src/demo/demoSignup.js — destino de «Empezar» en el demo (franja y tarjeta de abajo).
// UX-N4: abre «Crear cuenta» (?signup) y marca el origen (ref=demo).
// 0.1 (benchmark 18-dic-2026): además lleva el idioma, el país y la moneda con que
// la persona veía el demo (?lang=es&cur=COP&country=CO); la app los usa antes que
// el idioma del navegador (utils/signupHint.js). Sin esto, el registro abría en
// inglés en un teléfono en inglés aunque el demo estuviera en español.
export const APP_URL = 'https://app.moyiq.app/app/'
export const APP_SIGNUP_URL = `${APP_URL}?signup&ref=demo`
// En la app nativa el CTA se queda dentro del bundle (/app/), con la misma pestaña y origen.
export const NATIVE_SIGNUP_PATH = '/app/?signup&ref=demo'

/** @param {{ native?: boolean, lang?: string, currency?: string, country?: string }} [o] */
export function demoSignupHref({ native = false, lang, currency, country } = {}) {
  const base = native ? NATIVE_SIGNUP_PATH : APP_SIGNUP_URL
  const extra = new URLSearchParams()
  if (lang) extra.set('lang', String(lang))
  if (currency) extra.set('cur', String(currency))
  if (country) extra.set('country', String(country))
  const q = extra.toString()
  return q ? `${base}&${q}` : base
}
