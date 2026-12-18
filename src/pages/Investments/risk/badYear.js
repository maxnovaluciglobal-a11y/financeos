// src/pages/Investments/risk/badYear.js — "¿Cuánto podría caer en un mal año?"
// (benchmark 18-dic-2026, P6 / Fase 1.7). Reemplaza como primera lectura del
// riesgo al cálculo con stop (idea de operador, I-09): cada posición se cuenta
// con una caída de referencia FIJA según su tipo, tomada de años malos reales
// (los años y las cifras van en la nota al pie, invest.badYear.refs). El
// efectivo en el bróker no cae. Puro (sin React ni red); se prueba en
// badYear.test.js. Es una estimación hipotética con datos del pasado: no
// anticipa nada ni dice qué hacer.
import { BOND_FUNDS, CRYPTO_FUNDS, FUND_SECTORS, SECTOR_FUNDS, SECTORS, sectorExposure, topExposure } from '../../../utils/investSectors.js'

// Caída de referencia por tipo (fracción). Cambiar una cifra = cambiar también
// la nota con sus años (invest.badYear.refs en los 4 idiomas).
export const BAD_YEAR_DROP = Object.freeze({
  broadFund: 0.40, // 2008: MSCI World −41 %, S&P 500 −37 %
  sectorFund: 0.50, // 2008: tecnología −43 %, finanzas −55 % (sectores del S&P 500)
  otherFund: 0.40, // fondo que moyiq no reconoce: como un fondo amplio de acciones
  stock: 0.60, // 2008 y 2022: muchas acciones sueltas cayeron 50–65 % (Meta −64 % en 2022)
  bond: 0.15, // 2022: índice agregado de bonos de EE. UU. −13 %
  crypto: 0.75, // bitcoin −73 % en 2018 y −64 % en 2022
  other: 0.50,
})
export const BAD_YEAR_KINDS = ['broadFund', 'sectorFund', 'otherFund', 'stock', 'bond', 'crypto', 'other']

const up = (t) => String(t || '').trim().toUpperCase()

/** Tipo de referencia de una fila de posiciones ({ t, type }). */
export function badYearKind(row) {
  const t = up(row?.t)
  if (row?.type === 'Crypto' || CRYPTO_FUNDS.has(t)) return 'crypto'
  if (FUND_SECTORS[t]) return 'broadFund'
  if (SECTOR_FUNDS[t]) return 'sectorFund'
  if (BOND_FUNDS.has(t)) return 'bond'
  if (row?.type === 'ETF') return 'otherFund'
  if (row?.type === 'Stock' || !row?.type) return 'stock'
  return 'other'
}

/**
 * rows: filas con { t, type, valueUsd } (Posiciones o Resumen); cashUsd: el
 * efectivo en el bróker. → null sin nada que valga, o
 * { total, drop, pct, parts: [{ kind, usd, rate, drop }], missing }
 * drop es positivo (cuánto podría bajar, en US$); pct = drop / total.
 */
export function badYear(rows, { cashUsd = 0 } = {}) {
  const by = new Map()
  let missing = 0
  for (const r of rows || []) {
    const v = Number(r?.valueUsd)
    if (!(v > 0)) { if (r && r.valueUsd == null) missing++; continue }
    const kind = badYearKind(r)
    by.set(kind, (by.get(kind) || 0) + v)
  }
  const cash = Number(cashUsd) > 0 ? Number(cashUsd) : 0
  const parts = BAD_YEAR_KINDS.filter(k => by.has(k)).map(kind => {
    const usd = by.get(kind)
    const rate = BAD_YEAR_DROP[kind]
    return { kind, usd, rate, drop: usd * rate }
  })
  const invested = parts.reduce((a, p) => a + p.usd, 0)
  if (!(invested > 0)) return null
  const total = invested + cash
  const drop = parts.reduce((a, p) => a + p.drop, 0)
  return { total, invested, cash, drop, pct: total > 0 ? drop / total : 0, parts, missing }
}

/** "unos US$3.100": la cifra redondeada (decenas bajo 1.000, centenas arriba). */
export function roughAmount(v) {
  const n = Math.abs(Number(v) || 0)
  if (n < 1000) return Math.round(n / 10) * 10
  return Math.round(n / 100) * 100
}

/**
 * Concentración en palabras, con el mismo reparto por sector que Portafolio
 * (utils/investSectors.js, mirando dentro de los fondos). Solo si un sector o
 * la cripto pesan al menos `min` de lo invertido.
 * → null o { key, share, via: boolean, crypto: boolean }
 */
export function concentration(rows, { fundamentals = {}, min = 0.25 } = {}) {
  const exp = sectorExposure(rows, { fundamentals })
  const top = topExposure(exp)
  if (!top || !(top.share >= min)) return null
  const crypto = top.key === 'crypto'
  if (!crypto && !SECTORS.includes(top.key)) return null
  return { key: top.key, share: top.share, via: top.funds.length > 0, crypto }
}
