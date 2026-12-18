// @ts-check
// src/utils/fx.js — moneda por movimiento y «tu tasa» (benchmark 18-dic-2026,
// LatAm P3; Fase 2, punto 2.2). Lógica PURA: solo la usan chunks diferidos
// (el alta rápida, el detalle de un movimiento), nunca la entrada.
//
// Un ingreso o un gasto puede anotarse en otra moneda. Se guarda:
//   amount        lo de siempre, YA en la moneda principal (todas las cuentas
//                 de la app siguen sumando `amount`: nada que migrar)
//   origAmount    el monto como se escribió, en `origCurrency`
//   origCurrency  'USD', 'EUR', 'VES'…
//   fxRate        unidades de la moneda principal por 1 `origCurrency`
//   fxSource      de dónde salió la tasa: bcv · paralelo · oficial · blue ·
//                 mep · fixer · manual (mismas claves que utils/refRate.js)
//   fxAt          fecha de la tasa (ms), o null
// Un movimiento sin `origCurrency` está en la moneda principal (todos los
// anteriores a esto).
//
// «Tu tasa»: por cada par (1 US$ → Bs, 1 US$ → $ ARS, 1 € → $ COP…) la persona
// elige qué tasa usar: una de las que la app ya consulta (BCV y paralelo con
// tasaVE.js; oficial, blue y MEP con tasaAR.js; la de referencia con
// tasaFixer.js) o la suya, escrita a mano (sirve sin conexión). Queda en
// settings.fxPrefs['USD/VES'] = { source } | { source: 'manual', rate, at }.
// Las tasas consultadas se leen de la caché que esos loaders ya escriben, con
// SU fecha aunque esté vencida; los valores fijos de respaldo (FALLBACK) no se
// usan nunca: no son de hoy (mismo criterio que refRate.js).
import { CACHE_KEYS, savedRate } from './refRate.js'

/** Monedas que se ofrecen en el selector (las que la app ya conoce y Fixer cotiza). */
export const FX_CURRENCIES = ['USD', 'EUR', 'VES', 'ARS', 'COP', 'CLP', 'MXN', 'PEN', 'BRL', 'UYU']

/** Fuentes de cada par especial (una de las dos monedas es el US$). */
const LOCAL_SOURCES = /** @type {Record<string, string[]>} */ ({ VES: ['bcv', 'paralelo'], ARS: ['oficial', 'blue', 'mep'] })
// Campo del caché de cada fuente.
const CACHE_FIELD = /** @type {Record<string, string>} */ ({ bcv: 'oficial', paralelo: 'paralelo', oficial: 'oficial', blue: 'blue', mep: 'mep' })

/** @param {any} n */
export const validRate = (n) => Number.isFinite(Number(n)) && Number(n) > 0
/** @param {any} c */
const up = (c) => String(c || '').toUpperCase()

/** Clave del par: 1 `cur` = x `main`. @param {string} cur @param {string} main */
export const pairKey = (cur, main) => `${up(cur)}/${up(main)}`

/** Monedas del selector con la principal primero. @param {string} main */
export function currencyChoices(main) {
  const m = up(main)
  return [m, ...FX_CURRENCIES.filter(c => c !== m)].filter(Boolean)
}

/** ¿Es un movimiento en otra moneda (con lo necesario para mostrarlo)? @param {any} rec */
export function isForeign(rec) {
  return !!rec && typeof rec.origCurrency === 'string' && rec.origCurrency !== ''
    && validRate(rec.fxRate) && Number(rec.origAmount) > 0
}

/** Redondeo a los decimales de una moneda. @param {number} n @param {number} decimals */
export function roundTo(n, decimals = 2) {
  const f = 10 ** Math.max(0, decimals)
  return Math.round((Number(n) || 0) * f) / f
}

/** Monto original → moneda principal. @param {any} orig @param {any} rate @param {number} [decimals] */
export function toMain(orig, rate, decimals = 2) {
  const o = Number(orig)
  if (!validRate(rate) || !Number.isFinite(o) || o <= 0) return 0
  return roundTo(o * Number(rate), decimals)
}

/**
 * Campos de moneda de un registro. `fx` = { rate, source, at }.
 * @param {{ origAmount: number, currency: string, fx: { rate: number, source?: string, at?: number | null } }} p
 */
export function fxFields({ origAmount, currency, fx }) {
  return {
    origAmount: Number(origAmount),
    origCurrency: up(currency),
    fxRate: Number(fx.rate),
    fxSource: fx.source || 'manual',
    fxAt: Number(fx.at) || null,
  }
}

/** El registro sin los campos de moneda (vuelve a la moneda principal). @param {any} rec */
export function withoutFx(rec) {
  const out = { ...rec }
  delete out.origAmount; delete out.origCurrency; delete out.fxRate; delete out.fxSource; delete out.fxAt
  return out
}

/** @param {(k: string) => string | null} read @param {string} key */
function parseCache(read, key) {
  try { const raw = read(key); return raw ? JSON.parse(raw) : null } catch { return null }
}

/**
 * Tasas consultadas para el par (1 `cur` = rate `main`), leídas de la caché
 * de los loaders, con su fecha. Sin consulta previa, lista vacía.
 * @param {string} cur @param {string} main @param {(k: string) => string | null} read
 * @returns {{ source: string, rate: number, at: number | null }[]}
 */
export function fxOptions(cur, main, read = () => null) {
  const c = up(cur), m = up(main)
  if (!c || !m || c === m) return []
  const out = []
  // Pares con el US$ y una moneda con fuente propia (VES, ARS).
  const local = c === 'USD' ? m : m === 'USD' ? c : null
  if (local && LOCAL_SOURCES[local]) {
    const d = parseCache(read, local === 'VES' ? CACHE_KEYS.VE : CACHE_KEYS.AR)
    if (d?.source === 'api') {
      for (const src of LOCAL_SOURCES[local]) {
        if (src === 'paralelo' && d.paraleloDisponible === false) continue
        const perUsd = Number(d[CACHE_FIELD[src]])
        if (!validRate(perUsd)) continue
        const at = Number(src === 'paralelo' ? (d.paraleloAt ?? d.at ?? d.ts) : (d.at ?? d.ts)) || null
        out.push({ source: src, rate: c === 'USD' ? perUsd : 1 / perUsd, at })
      }
    }
    return out
  }
  // El resto: la tasa de referencia (Fixer guarda todo "por 1 US$").
  const f = parseCache(read, CACHE_KEYS.FIXER)
  if (f?.source === 'fixer' && f.rates && validRate(f.rates[c]) && validRate(f.rates[m]) && f.ts) {
    out.push({ source: 'fixer', rate: Number(f.rates[m]) / Number(f.rates[c]), at: Number(f.ts) })
  }
  return out
}

/** Qué loaders refrescan las tasas de este par. @param {string} cur @param {string} main */
export function fxLoaders(cur, main) {
  const c = up(cur), m = up(main)
  if (!c || !m || c === m) return []
  const local = c === 'USD' ? m : m === 'USD' ? c : null
  if (local === 'VES') return ['ve']
  if (local === 'ARS') return ['ar']
  return ['fixer']
}

/**
 * La tasa que se usa para el par: la que la persona eligió («tu tasa»); sin
 * elección, para el US$ la misma fuente que su tasa de referencia del Inicio
 * (refRate.savedRate, con el valor consultado más reciente de esa fuente si
 * lo hay); si no, la oficial (BCV en Venezuela, decisión 08-oct-2026; dólar
 * oficial en Argentina) o la de referencia. Sin nada de eso, null: la persona
 * escribe la suya.
 * @param {any} settings @param {string} cur @param {{ source: string, rate: number, at: number | null }[]} options
 * @returns {{ source: string, rate: number, at: number | null } | null}
 */
export function resolveFx(settings, cur, options = []) {
  const main = up(settings?.currency)
  const c = up(cur)
  if (!c || !main || c === main) return null
  const pref = settings?.fxPrefs?.[pairKey(c, main)]
  if (pref?.source === 'manual' && validRate(pref.rate)) return { source: 'manual', rate: Number(pref.rate), at: Number(pref.at) || null }
  if (pref?.source) {
    const hit = options.find(o => o.source === pref.source)
    if (hit) return hit
  }
  if (c === 'USD' && !pref) {
    const sv = savedRate(settings || {})
    if (sv) return options.find(o => o.source === sv.source) || { source: sv.source, rate: sv.rate, at: sv.at }
  }
  return options.find(o => o.source === 'bcv') || options.find(o => o.source === 'oficial') || options[0] || null
}

/**
 * settings.fxPrefs con la elección nueva para el par.
 * @param {any} settings @param {string} cur @param {{ source: string, rate?: number, at?: number | null }} choice
 */
export function fxPrefsPatch(settings, cur, choice) {
  const key = pairKey(cur, settings?.currency)
  const prev = settings?.fxPrefs && typeof settings.fxPrefs === 'object' ? settings.fxPrefs : {}
  const val = choice.source === 'manual'
    ? { source: 'manual', rate: Number(choice.rate), at: Number(choice.at) || null }
    : { source: choice.source }
  return { ...prev, [key]: val }
}

/**
 * Una tasa como texto ("52,30"; "0,01912"). Con 1 o más, 2 decimales (hasta 4
 * si es chica); bajo 1, 4 cifras significativas para que no quede en "0,02".
 * @param {number} rate @param {string} locale
 */
export function fmtRateNumber(rate, locale) {
  const r = Number(rate)
  if (!validRate(r)) return ''
  const opts = r >= 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : r >= 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 4 }
      : { maximumSignificantDigits: 4 }
  try { return r.toLocaleString(locale, opts) } catch { return String(r) }
}
