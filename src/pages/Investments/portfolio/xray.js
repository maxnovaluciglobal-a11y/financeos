// src/pages/Investments/portfolio/xray.js — Rayos X por empresa (benchmark
// 18-dic-2026, P5 / Fase 2.6): cuánto tienes de verdad en cada empresa,
// sumando lo que tienes directo y lo que hay dentro de tus fondos.
// "Apple 23 % = 19 % directo + 4 % vía VOO".
//
// Mismo criterio que el reparto por sector (utils/investSectors.js): solo las
// 10 mayores posiciones que PUBLICA cada gestora, con su fecha y su fuente; el
// resto de cada fondo queda como "resto del fondo" (no se adivina) y un fondo
// que no está en la tabla queda en "Otros fondos". Nunca se inventa contenido.
// Puro (sin React ni red); se prueba en xray.test.js.
//
// Actualizar: volver a leer las fuentes y cambiar pesos y fecha juntos.
// Fondos sin tabla todavía (la gestora no publica el archivo en un formato que
// se pueda leer sin sesión, 17-dic-2026): IVV e ITOT (iShares) y QQQ/QQQM
// (Invesco). Van a "Otros fondos" hasta cargar su lista.
import { ALLOC_VIEW_KEY, BOND_FUNDS, CRYPTO_FUNDS } from '../../../utils/investSectors.js'

// Nombre corto de cada empresa (nombre propio: igual en los 4 idiomas).
export const COMPANY_NAMES = Object.freeze({
  NVDA: 'NVIDIA', AAPL: 'Apple', MSFT: 'Microsoft', GOOGL: 'Alphabet (Google)', AMZN: 'Amazon',
  AVGO: 'Broadcom', META: 'Meta', MU: 'Micron', TSLA: 'Tesla', AMD: 'AMD', LLY: 'Eli Lilly',
  'BRK-B': 'Berkshire Hathaway', TSM: 'TSMC', SAMSUNG: 'Samsung', SKHYNIX: 'SK hynix', ASML: 'ASML',
  TCEHY: 'Tencent', HSBC: 'HSBC', ROG: 'Roche', SHEL: 'Shell', RY: 'Royal Bank of Canada',
  NVS: 'Novartis', MUFG: 'Mitsubishi UFJ', AZN: 'AstraZeneca', BABA: 'Alibaba', MEDIATEK: 'MediaTek',
  DELTA: 'Delta Electronics', CCB: 'China Construction Bank', HONHAI: 'Hon Hai (Foxconn)',
  ICBC: 'ICBC', HDB: 'HDFC Bank', RELIANCE: 'Reliance Industries',
  GS: 'Goldman Sachs', CAT: 'Caterpillar', AMGN: 'Amgen', V: 'Visa', TRV: 'Travelers',
  UNH: 'UnitedHealth', SHW: 'Sherwin-Williams', HD: 'Home Depot',
})

// Tickers que son la misma empresa (dos clases de acción o la bolsa local).
const ALIAS = { GOOG: 'GOOGL', 'BRK.B': 'BRK-B', BRKB: 'BRK-B', '2330.TW': 'TSM', '0700.HK': 'TCEHY' }
export const companyKey = (ticker) => {
  const t = String(ticker || '').trim().toUpperCase()
  return ALIAS[t] || t
}

// Las 10 mayores de cada fondo, en % del fondo, tal como las publica la gestora.
const VOO = {
  // https://fund-docs.vanguard.com/F0968.pdf ("Ten largest holdings", as of 30-sep-2026)
  asOf: '2026-09-30', issuer: 'Vanguard',
  top: { NVDA: 8.4, AAPL: 7.4, MSFT: 5.8, GOOGL: 5.5, AMZN: 3.7, AVGO: 2.5, META: 2.4, MU: 1.8, TSLA: 1.5, AMD: 1.5 },
}
const VTI = {
  // https://fund-docs.vanguard.com/F0970.pdf (as of 30-sep-2026)
  asOf: '2026-09-30', issuer: 'Vanguard',
  top: { NVDA: 7.1, AAPL: 6.6, MSFT: 5.2, GOOGL: 4.9, AMZN: 3.3, AVGO: 2.3, META: 2.2, MU: 1.6, TSLA: 1.4, AMD: 1.4 },
}
const VT = {
  // https://fund-docs.vanguard.com/F3141.pdf (as of 30-sep-2026)
  asOf: '2026-09-30', issuer: 'Vanguard',
  top: { NVDA: 4.6, AAPL: 4.1, MSFT: 3.3, GOOGL: 3.1, AMZN: 2.1, TSM: 1.6, AVGO: 1.4, META: 1.4, MU: 1.0, TSLA: 0.9 },
}
const VXUS = {
  // https://fund-docs.vanguard.com/F3369.pdf (as of 30-sep-2026)
  asOf: '2026-09-30', issuer: 'Vanguard',
  top: { TSM: 4.3, SAMSUNG: 2.3, SKHYNIX: 1.7, ASML: 1.6, TCEHY: 0.8, HSBC: 0.8, ROG: 0.7, SHEL: 0.6, RY: 0.6, NVS: 0.6 },
}
const VEA = {
  // https://fund-docs.vanguard.com/F0936.pdf (as of 30-sep-2026)
  asOf: '2026-09-30', issuer: 'Vanguard',
  top: { SAMSUNG: 3.2, SKHYNIX: 2.3, ASML: 2.2, HSBC: 1.1, ROG: 0.9, SHEL: 0.9, RY: 0.9, NVS: 0.8, MUFG: 0.8, AZN: 0.8 },
}
const VWO = {
  // https://fund-docs.vanguard.com/F0964.pdf (as of 30-sep-2026)
  asOf: '2026-09-30', issuer: 'Vanguard',
  top: { TSM: 16.4, TCEHY: 2.9, BABA: 2.2, MEDIATEK: 1.9, DELTA: 1.0, CCB: 1.0, HONHAI: 0.8, ICBC: 0.7, HDB: 0.7, RELIANCE: 0.7 },
}
const SPY = {
  // https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-spy.xlsx
  // (as of 16-dec-2026). Alphabet suma sus dos clases (GOOGL 2,59 + GOOG 2,07).
  asOf: '2026-12-16', issuer: 'State Street',
  top: { AAPL: 7.90, MSFT: 5.20, NVDA: 4.95, GOOGL: 4.66, AMZN: 4.07, AVGO: 2.85, META: 2.48, LLY: 1.77, 'BRK-B': 1.72 },
}
const SPYM = {
  // https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-spym.xlsx
  // (as of 16-dec-2026; SPYM es el ticker actual del antiguo SPLG). Alphabet: 2,59 + 2,07.
  asOf: '2026-12-16', issuer: 'State Street',
  top: { AAPL: 7.92, MSFT: 5.21, NVDA: 4.95, GOOGL: 4.66, AMZN: 4.08, AVGO: 2.85, META: 2.48, LLY: 1.77, 'BRK-B': 1.73 },
}
const DIA = {
  // https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-dia.xlsx
  // (as of 16-dec-2026)
  asOf: '2026-12-16', issuer: 'State Street',
  top: { GS: 9.81, CAT: 6.74, AMGN: 5.78, MSFT: 5.22, V: 5.18, TRV: 4.60, UNH: 4.19, SHW: 4.14, HD: 4.06, AAPL: 4.04 },
}

export const FUND_HOLDINGS = Object.freeze({ VOO, VTI, VT, VXUS, VEA, VWO, SPY, SPYM, SPLG: SPYM, DIA })

const up = (t) => String(t || '').trim().toUpperCase()

/** Las 10 mayores publicadas de un fondo (o null si no está en la tabla). */
export const fundHoldings = (ticker) => FUND_HOLDINGS[up(ticker)] || null

/**
 * rows: filas de Posiciones ({ t, type, valueUsd, name? }).
 * → { total, companies: [{ key, usd, share, direct, via: { FONDO: usd } }]
 *     (de mayor a menor), groups: { fundRest, otherFunds, crypto, fixedIncome, other }
 *     (US$), lookedThrough: ['VOO', …], asOf (la fecha más vieja de los fondos mirados),
 *     names: { KEY: nombre de la fila } }
 */
export function companyExposure(rows) {
  const by = new Map()
  const groups = { fundRest: 0, otherFunds: 0, crypto: 0, fixedIncome: 0, other: 0 }
  const looked = new Set()
  const names = {}
  let total = 0
  let asOf = null
  const add = (key, usd, fund = null) => {
    const c = by.get(key) || { key, usd: 0, direct: 0, via: {} }
    c.usd += usd
    if (fund) c.via[fund] = (c.via[fund] || 0) + usd
    else c.direct += usd
    by.set(key, c)
  }
  for (const r of rows || []) {
    const v = Number(r?.valueUsd)
    if (!(v > 0)) continue
    total += v
    const t = up(r.t)
    if (r.type === 'Crypto' || CRYPTO_FUNDS.has(t)) { groups.crypto += v; continue }
    const fund = fundHoldings(t)
    if (fund) {
      let inTop = 0
      for (const [key, w] of Object.entries(fund.top)) { add(key, v * w / 100, t); inTop += w }
      groups.fundRest += v * Math.max(0, 100 - inTop) / 100
      looked.add(t)
      if (!asOf || fund.asOf < asOf) asOf = fund.asOf
      continue
    }
    if (BOND_FUNDS.has(t)) { groups.fixedIncome += v; continue }
    if (r.type === 'ETF') { groups.otherFunds += v; continue }
    if (r.type === 'Stock') {
      const key = companyKey(t)
      if (r.name && !names[key]) names[key] = r.name
      add(key, v)
      continue
    }
    groups.other += v
  }
  const companies = [...by.values()]
    .map(c => ({ ...c, share: total > 0 ? c.usd / total : 0 }))
    .sort((a, b) => b.usd - a.usd || a.key.localeCompare(b.key))
  return { total, companies, groups, lookedThrough: [...looked].sort(), asOf, names }
}

/** Nombre para mostrar: el corto de la tabla, el de la fila o el ticker. */
export const companyName = (key, names = {}) => COMPANY_NAMES[key] || names[key] || key

/** Partes de una empresa de mayor a menor: [{ fund: null|'VOO', usd, share }]. */
export function companyParts(c, total) {
  const parts = []
  if (c.direct > 0) parts.push({ fund: null, usd: c.direct, share: total > 0 ? c.direct / total : 0 })
  for (const [fund, usd] of Object.entries(c.via || {})) parts.push({ fund, usd, share: total > 0 ? usd / total : 0 })
  return parts.sort((a, b) => b.usd - a.usd || String(a.fund).localeCompare(String(b.fund)))
}

// Una empresa pesa "mucho" desde este umbral (oración de concentración).
export const CONCENTRATION_MIN = 0.10

/** La empresa más pesada si supera el umbral, o null. */
export function topConcentration(exp, min = CONCENTRATION_MIN) {
  const c = exp?.companies?.[0]
  return c && c.share > min ? c : null
}

// Vista de la tarjeta de Portafolio (Por tipo / Por sector / Por empresa),
// recordada en el dispositivo con la misma clave que investSectors.js.
export const ALLOC_VIEWS = ['type', 'sector', 'company']
export function readAllocView3() {
  try { const v = localStorage.getItem(ALLOC_VIEW_KEY); return ALLOC_VIEWS.includes(v) ? v : 'type' } catch { return 'type' }
}
export function saveAllocView3(v) {
  try { localStorage.setItem(ALLOC_VIEW_KEY, ALLOC_VIEWS.includes(v) ? v : 'type') } catch { /* modo privado: vale para esta visita */ }
}
