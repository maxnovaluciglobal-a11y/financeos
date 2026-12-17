// src/utils/signupHint.js — idioma, país y moneda que trae el enlace del demo al
// registro (benchmark 18-dic-2026, 0.1 / LatAm P1). Antes, «Empezar» en el demo
// en español abría app.moyiq.app en el idioma del navegador (en un teléfono en
// inglés, el registro salía en inglés). El demo manda
// `?signup&ref=demo&lang=es&cur=COP&country=CO` (demo/demoSignup.js) y acá:
//   1. main.jsx guarda lo que trae la URL (captureSignupHint) antes de pintar,
//      en una clave del dispositivo (deviceOwner DEVICE_KEYS): así sobrevive al
//      ida y vuelta del correo de confirmación, que vuelve sin esos parámetros.
//   2. firstRunSettings (core/db/index.js) lo pone por encima del idioma y la
//      región del navegador. Solo cuenta mientras el dispositivo no guardó
//      ajustes: lo que la persona ya eligió manda siempre.
// Solo valores conocidos (idiomas de la app, países del onboarding, monedas de
// config): un parámetro raro se ignora. Vence a los SIGNUP_HINT_TTL_MS.
import { SUPPORTED_LANGS } from '../i18n/translate.js'
import { COUNTRIES, suggestedCurrency } from '../data/countries.js'
import config from '../config.js'

export const SIGNUP_HINT_KEY = 'fnos_signup_hint'
export const SIGNUP_HINT_TTL_MS = 7 * 24 * 60 * 60 * 1000

const CURRENCIES = new Set((config.currencies || []).map(c => c.code))
const COUNTRY_CODES = new Set(COUNTRIES.map(c => c.code))

function clean({ language, country, currency } = {}) {
  const hint = {}
  const lang = String(language || '').trim().toLowerCase().split(/[-_]/)[0]
  const cc = String(country || '').trim().toUpperCase()
  const cur = String(currency || '').trim().toUpperCase()
  if (SUPPORTED_LANGS.includes(lang)) hint.language = lang
  if (COUNTRY_CODES.has(cc)) hint.country = cc
  if (CURRENCIES.has(cur)) hint.currency = cur
  else if (hint.country) hint.currency = suggestedCurrency(hint.country)
  return Object.keys(hint).length ? hint : null
}

/** Lo que trae la URL (`lang`, `cur`, `country`), validado; null si no trae nada útil. */
export function parseSignupHint(search) {
  let p
  try { p = new URLSearchParams(search || '') } catch { return null }
  return clean({ language: p.get('lang'), country: p.get('country'), currency: p.get('cur') })
}

function store(s) {
  try { return s || (typeof localStorage !== 'undefined' ? localStorage : null) } catch { return null }
}

/** Guarda lo que trae la URL (si trae algo). Devuelve lo guardado o null. */
export function captureSignupHint(search, storage, now = Date.now()) {
  const hint = parseSignupHint(search)
  if (!hint) return null
  try { store(storage)?.setItem(SIGNUP_HINT_KEY, JSON.stringify({ ...hint, at: now })) } catch { /* sin almacenamiento: vale solo para esta carga */ }
  return hint
}

/** Lo guardado, si sigue vigente. */
export function readSignupHint(storage, now = Date.now()) {
  let v = null
  try { v = JSON.parse(store(storage)?.getItem(SIGNUP_HINT_KEY) || 'null') } catch { return null }
  if (!v || typeof v !== 'object') return null
  const at = Number(v.at) || 0
  if (!(now - at >= 0 && now - at < SIGNUP_HINT_TTL_MS)) return null
  return clean(v)
}
