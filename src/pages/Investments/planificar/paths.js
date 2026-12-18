// src/pages/Investments/planificar/paths.js — "¿Cuánto podrías tener?" en 3
// caminos (benchmark 18-dic-2026, P7 / Fase 2.6). Una sola línea se lee como
// una promesa; tres caminos con una frecuencia ("de cada 100") no.
//
// La cuenta (determinista, sin sorteo ni semilla):
//  · Cada mes el dinero crece con un rendimiento al azar que sigue una
//    distribución lognormal: su mediana es el rendimiento real que elige la
//    persona (6 % por defecto, el mismo supuesto de investPlan.DEFAULT_PROJ) y
//    su dispersión (volatilidad anual) sale de la historia de cada tipo de
//    activo, ponderada por la mezcla de hoy (PATH_VOL).
//  · Lo ya invertido y cada aporte mensual (al final del mes, como
//    projectContributions) viven el mismo mercado: se suman con sus momentos
//    exactos (media y varianza) y el total se aproxima con otra lognormal de
//    esos mismos momentos (aproximación de Fenton–Wilkinson). De ahí salen los
//    percentiles 10, 50 y 90 de cada año.
//  · La volatilidad de la mezcla es el promedio ponderado: supone que todo sube
//    y baja junto, así que el rango sale más ancho, nunca más angosto.
// Con volatilidad 0 el camino típico es exactamente projectContributions.
// Puro (sin React ni red); se prueba en paths.test.js.
import { BOND_FUNDS, CRYPTO_FUNDS } from '../../../utils/investSectors.js'

// Volatilidad anual de referencia (desvío de los rendimientos anuales reales).
// Cambiar una cifra = cambiar también la nota (invest.paths.refs, 4 idiomas).
export const PATH_VOL = Object.freeze({
  stocks: 0.20, // S&P 500, 1928–2024: desvío anual de cerca de 20 % (A. Damodaran, NYU Stern)
  bonds: 0.08, // bonos del Tesoro de EE. UU. a 10 años, 1928–2024: cerca de 8 % (misma fuente)
  crypto: 0.80, // bitcoin, 2015–2024: años entre −73 % (2018) y +300 % (2020)
})
export const PATH_KINDS = ['stocks', 'bonds', 'crypto']

// Percentil 90 de la normal estándar (el 10 es el mismo con signo menos).
export const Z90 = 1.2815515655446004

const up = (t) => String(t || '').trim().toUpperCase()

/** Tipo de cada posición para la proyección. */
export function pathKind(row) {
  const t = up(row?.t)
  if (row?.type === 'Crypto' || CRYPTO_FUNDS.has(t)) return 'crypto'
  if (BOND_FUNDS.has(t)) return 'bonds'
  return 'stocks'
}

/**
 * Mezcla por tipo de las posiciones con valor. Sin posiciones, todo en
 * acciones (un fondo amplio es la referencia del 6 % por defecto).
 * → { mix: { stocks, bonds, crypto } (fracciones que suman 1), vol, fromPortfolio }
 */
export function pathMix(rows) {
  const by = { stocks: 0, bonds: 0, crypto: 0 }
  let total = 0
  for (const r of rows || []) {
    const v = Number(r?.valueUsd)
    if (!(v > 0)) continue
    by[pathKind(r)] += v
    total += v
  }
  if (!(total > 0)) return { mix: { stocks: 1, bonds: 0, crypto: 0 }, vol: PATH_VOL.stocks, fromPortfolio: false }
  const mix = Object.fromEntries(PATH_KINDS.map(k => [k, by[k] / total]))
  const vol = PATH_KINDS.reduce((a, k) => a + mix[k] * PATH_VOL[k], 0)
  return { mix, vol, fromPortfolio: true }
}

// Percentiles 10/50/90 del valor al final del mes `n`.
// a: deriva logarítmica mensual; s2: varianza logarítmica mensual.
function quantilesAt(n, { initial, monthly, a, s2 }) {
  // Partes con su horizonte h (meses que les quedan): el aporte del mes k
  // tiene h = n − k; lo ya invertido, h = n. Orden ascendente por h.
  const items = []
  for (let k = n; k >= 1; k--) items.push({ w: monthly, h: n - k })
  if (initial > 0) items.push({ w: initial, h: n })
  const e = items.map(it => it.w * Math.exp(a * it.h + s2 * it.h / 2)) // w·E[X_h]
  const mean = e.reduce((x, y) => x + y, 0)
  if (!(mean > 0)) return { p10: 0, p50: 0, p90: 0, mean: 0 }
  // E[V²] = Σ_i Σ_j w_i w_j E_i E_j e^{s2·min(h_i, h_j)}; con h ascendente,
  // min = h_i para j ≥ i: Σ_i e_i e^{s2 h_i} (e_i + 2 Σ_{j>i} e_j).
  let second = 0
  let suffix = 0
  for (let i = items.length - 1; i >= 0; i--) {
    second += e[i] * Math.exp(s2 * items[i].h) * (e[i] + 2 * suffix)
    suffix += e[i]
  }
  const sl2 = Math.max(0, Math.log(second / (mean * mean)))
  const mu = Math.log(mean) - sl2 / 2
  const sl = Math.sqrt(sl2)
  return { p10: Math.exp(mu - Z90 * sl), p50: Math.exp(mu), p90: Math.exp(mu + Z90 * sl), mean }
}

/**
 * Tres caminos año por año.
 * input: { monthly, years, rate (% real, mediana), initial, vol (fracción anual) }
 * → null si los datos no sirven, o
 *   { years, put, low, typical, high, byYear: [{ year, put, p10, p50, p90 }] }
 *   (low/typical/high: percentiles 10/50/90 del último año).
 */
export function projectPaths({ monthly = 0, years, rate, initial = 0, vol = PATH_VOL.stocks } = {}) {
  const m = Number(monthly) || 0
  const y = Number(years)
  const r = Number(rate)
  const i = Number(initial) || 0
  const v = Number(vol)
  if (!(m >= 0 && i >= 0 && m + i > 0)) return null
  if (!(Number.isInteger(y) && y >= 1 && y <= 50)) return null
  if (!(Number.isFinite(r) && r > -100) || !(v >= 0 && v < 3)) return null
  const a = Math.log(1 + r / 100) / 12
  const s2 = (v * v) / 12
  const byYear = []
  for (let yr = 1; yr <= y; yr++) {
    const q = quantilesAt(yr * 12, { initial: i, monthly: m, a, s2 })
    byYear.push({ year: yr, put: i + m * yr * 12, p10: q.p10, p50: q.p50, p90: q.p90 })
  }
  const last = byYear[byYear.length - 1]
  return { years: y, put: last.put, low: last.p10, typical: last.p50, high: last.p90, byYear }
}

/** "unos US$12.300": cifra redondeada para no prometer precisión (decenas, centenas o miles). */
export function roundPath(v) {
  const n = Math.max(0, Number(v) || 0)
  if (n < 1000) return Math.round(n / 10) * 10
  if (n < 100000) return Math.round(n / 100) * 100
  return Math.round(n / 1000) * 1000
}
