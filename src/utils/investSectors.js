// src/utils/investSectors.js — reparto por sector de las posiciones, "mirando
// dentro" de los fondos (look-through; aprobado por Walter el 17-dic-2026).
//
// Un fondo amplio (VOO, QQQ, VT…) se reparte según el peso de cada sector que
// publica su gestora; una acción va entera a su sector (el de los
// fundamentales que ya carga la app y, si no hay, el mapa fijo de abajo); la
// cripto va a "Cripto"; los fondos de bonos a "Renta fija". Un fondo que no
// está en la tabla queda en "Otros fondos": no se adivina su contenido.
//
// Puro (sin React ni red): lo usa Portafolio › Posiciones (tarjeta morada,
// "Por sector") y se prueba en investSectors.test.js.
import { sectorKey } from './investEsencial.js'

// Las 11 claves de sector (mismas que asset.sector.* de la ficha del activo).
export const SECTORS = [
  'technology', 'financial', 'healthcare', 'consumerCyclical', 'communication', 'industrials',
  'consumerDefensive', 'energy', 'utilities', 'realEstate', 'basicMaterials',
]
// Grupos que no son un sector.
export const GROUPS = ['crypto', 'fixedIncome', 'otherFunds', 'otherStocks', 'other']

// ── Reparto de los fondos amplios más comunes ───────────────────────────────
// Pesos en %, redondeados a 1 decimal con el método del mayor resto para que
// sumen exactamente 100 (sin la línea de efectivo/derivados, que se reparte en
// proporción). `asOf` es la fecha que publica la gestora; la pantalla la
// muestra ("Reparto de los fondos según su gestora, al …"). `scheme`: la
// clasificación que usa la gestora (GICS o ICB). En ICB, "Technology" incluye
// empresas que GICS pone en Comunicaciones (Alphabet, Meta) y
// "Telecommunications" se cuenta como Comunicaciones; "Basic Materials" como
// Materias primas. Se respeta la clasificación de cada gestora, sin recalcular.
// Actualizar: volver a leer las fuentes y cambiar pesos y fecha juntos.
const SP500_SSGA = {
  // https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-sp-500-etf-trust-spy
  // (sector breakdown, as of 15-dic-2026; GICS)
  asOf: '2026-12-15', scheme: 'GICS', issuer: 'State Street',
  w: { technology: 34.4, financial: 12.5, healthcare: 10.7, consumerCyclical: 9.9, communication: 9.3, industrials: 8.5, consumerDefensive: 5.4, energy: 3.4, utilities: 2.2, realEstate: 2.0, basicMaterials: 1.7 },
}
const SPYM_SSGA = {
  // https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-portfolio-sp-500-etf-spym
  // (as of 15-dic-2026; GICS). SPYM es el ticker actual del antiguo SPLG.
  ...SP500_SSGA,
}
const IVV = {
  // https://www.ishares.com/us/products/239726/ishares-core-sp-500-etf
  // (sector exposure, as of 15-dic-2026; GICS; sin 0,15 % de efectivo)
  asOf: '2026-12-15', scheme: 'GICS', issuer: 'iShares',
  w: { technology: 34.4, financial: 12.5, healthcare: 10.7, consumerCyclical: 9.9, communication: 9.3, industrials: 8.5, consumerDefensive: 5.4, energy: 3.4, utilities: 2.2, realEstate: 2.0, basicMaterials: 1.7 },
}
const VOO = {
  // https://fund-docs.vanguard.com/F0968.pdf (ficha de VOO, as of 30-sep-2026; GICS)
  asOf: '2026-09-30', scheme: 'GICS', issuer: 'Vanguard',
  w: { technology: 39.7, financial: 11.4, communication: 9.9, healthcare: 9.3, consumerCyclical: 8.6, industrials: 8.0, consumerDefensive: 4.4, energy: 3.4, utilities: 1.9, basicMaterials: 1.7, realEstate: 1.7 },
}
const ITOT = {
  // https://www.ishares.com/us/products/239724/ishares-core-sp-total-us-stock-market-etf
  // (sector exposure, as of 15-dic-2026; GICS; sin 0,14 % de efectivo)
  asOf: '2026-12-15', scheme: 'GICS', issuer: 'iShares',
  w: { technology: 32.6, financial: 12.7, healthcare: 11.2, consumerCyclical: 9.8, industrials: 9.6, communication: 8.9, consumerDefensive: 5.1, energy: 3.6, realEstate: 2.4, utilities: 2.1, basicMaterials: 2.0 },
}
const VTI = {
  // https://fund-docs.vanguard.com/F0970.pdf (ficha de VTI, as of 30-sep-2026; ICB)
  asOf: '2026-09-30', scheme: 'ICB', issuer: 'Vanguard',
  w: { technology: 43.2, consumerCyclical: 11.5, industrials: 11.4, financial: 9.7, healthcare: 9.5, energy: 3.6, consumerDefensive: 3.3, realEstate: 2.1, communication: 2.1, utilities: 2.1, basicMaterials: 1.5 },
}
const NDX_INVESCO = {
  // https://www.invesco.com/qqq-etf/en/about.html (sector allocation, as of
  // 29-nov-2026; ICB). QQQM replica el mismo índice (Nasdaq-100): mismo reparto.
  asOf: '2026-11-29', scheme: 'ICB', issuer: 'Invesco',
  w: { technology: 61.7, consumerCyclical: 18.3, communication: 6.1, healthcare: 5.2, industrials: 3.4, consumerDefensive: 2.2, basicMaterials: 1.4, utilities: 1.2, energy: 0.5 },
}
const VT = {
  // https://fund-docs.vanguard.com/F3141.pdf (ficha de VT, as of 30-sep-2026; ICB)
  asOf: '2026-09-30', scheme: 'ICB', issuer: 'Vanguard',
  w: { technology: 34.1, financial: 14.7, industrials: 12.8, consumerCyclical: 10.6, healthcare: 8.2, energy: 4.2, consumerDefensive: 3.8, basicMaterials: 3.7, communication: 3.3, utilities: 2.5, realEstate: 2.1 },
}
const VXUS = {
  // https://fund-docs.vanguard.com/F3369.pdf (ficha de VXUS, as of 30-sep-2026; ICB)
  asOf: '2026-09-30', scheme: 'ICB', issuer: 'Vanguard',
  w: { financial: 23.0, technology: 18.7, industrials: 15.2, consumerCyclical: 8.9, basicMaterials: 7.2, healthcare: 6.7, energy: 5.1, communication: 5.1, consumerDefensive: 4.6, utilities: 3.2, realEstate: 2.3 },
}
const VEA = {
  // https://fund-docs.vanguard.com/F0936.pdf (ficha de VEA, as of 30-sep-2026; ICB)
  asOf: '2026-09-30', scheme: 'ICB', issuer: 'Vanguard',
  w: { financial: 24.4, industrials: 17.5, technology: 12.5, consumerCyclical: 9.0, healthcare: 7.7, basicMaterials: 7.3, communication: 5.6, energy: 5.5, consumerDefensive: 5.0, utilities: 3.3, realEstate: 2.2 },
}
const VWO = {
  // https://fund-docs.vanguard.com/F0964.pdf (ficha de VWO, as of 30-sep-2026; ICB)
  asOf: '2026-09-30', scheme: 'ICB', issuer: 'Vanguard',
  w: { technology: 35.9, financial: 19.6, industrials: 8.8, consumerCyclical: 8.6, basicMaterials: 7.0, energy: 4.3, healthcare: 3.9, communication: 3.7, consumerDefensive: 3.3, utilities: 2.7, realEstate: 2.2 },
}
const DIA = {
  // https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-dow-jones-industrial-average-etf-trust-dia
  // (sector breakdown, as of 15-dic-2026; GICS)
  asOf: '2026-12-15', scheme: 'GICS', issuer: 'State Street',
  w: { financial: 26.7, technology: 17.6, healthcare: 14.8, industrials: 13.4, consumerCyclical: 11.2, communication: 4.9, consumerDefensive: 4.8, basicMaterials: 4.2, energy: 2.4 },
}

export const FUND_SECTORS = Object.freeze({
  SPY: SP500_SSGA, SPYM: SPYM_SSGA, SPLG: SPYM_SSGA, IVV, VOO,
  ITOT, VTI,
  QQQ: NDX_INVESCO, QQQM: NDX_INVESCO,
  VT, VXUS, VEA, VWO,
  DIA,
})

// Fondos de un solo sector: por su propio reglamento todo va a ese sector
// (sin fecha: no depende de un reparto publicado).
const SINGLE = (sector) => ({ asOf: null, scheme: 'mandate', w: { [sector]: 100 } })
export const SECTOR_FUNDS = Object.freeze({
  XLK: SINGLE('technology'), VGT: SINGLE('technology'),
  XLF: SINGLE('financial'), VFH: SINGLE('financial'),
  XLV: SINGLE('healthcare'), VHT: SINGLE('healthcare'),
  XLY: SINGLE('consumerCyclical'), VCR: SINGLE('consumerCyclical'),
  XLP: SINGLE('consumerDefensive'), VDC: SINGLE('consumerDefensive'),
  XLE: SINGLE('energy'), VDE: SINGLE('energy'),
  XLU: SINGLE('utilities'), VPU: SINGLE('utilities'),
  XLI: SINGLE('industrials'), VIS: SINGLE('industrials'),
  XLB: SINGLE('basicMaterials'), VAW: SINGLE('basicMaterials'),
  XLRE: SINGLE('realEstate'), VNQ: SINGLE('realEstate'),
  XLC: SINGLE('communication'), VOX: SINGLE('communication'),
})

// Fondos de bonos / renta fija comunes.
export const BOND_FUNDS = new Set([
  'BND', 'BNDX', 'AGG', 'TLT', 'IEF', 'IEI', 'SHY', 'SHV', 'BIL', 'SGOV', 'TIP', 'VTIP', 'LQD', 'HYG', 'JNK',
  'VGIT', 'VGSH', 'VGLT', 'VCIT', 'VCSH', 'VCLT', 'BSV', 'BIV', 'BLV', 'MUB', 'GOVT', 'SCHZ', 'EMB', 'USFR', 'TFLO', 'IUSB', 'BOND',
])
// Fondos cotizados de cripto: van con la cripto.
export const CRYPTO_FUNDS = new Set(['IBIT', 'FBTC', 'GBTC', 'BITB', 'ARKB', 'BTCO', 'HODL', 'ETHA', 'ETHE', 'FETH'])

// ── Respaldo para acciones (sin red, y en el demo) ──────────────────────────
// Sector GICS vigente de las acciones de EE. UU. más comunes y de algunas
// latinoamericanas que cotizan allí. Corrige el mapa viejo de Invest
// (invest-web, SECTOR_MAP): Alphabet y Meta son Comunicaciones desde 2018.
const BY_SECTOR = {
  technology: ['AAPL', 'MSFT', 'NVDA', 'AVGO', 'ORCL', 'CRM', 'AMD', 'ADBE', 'CSCO', 'ACN', 'IBM', 'INTC', 'QCOM', 'TXN', 'NOW', 'INTU', 'AMAT', 'MU', 'PLTR', 'ADI', 'LRCX', 'KLAC', 'TSM', 'ASML', 'SAP', 'SHOP', 'GLOB'],
  communication: ['GOOGL', 'GOOG', 'META', 'NFLX', 'DIS', 'T', 'VZ', 'TMUS', 'CMCSA', 'SPOT', 'AMX'],
  consumerCyclical: ['AMZN', 'TSLA', 'HD', 'MCD', 'NKE', 'SBUX', 'LOW', 'BKNG', 'TJX', 'MELI', 'BABA', 'CMG', 'ABNB', 'DESP'],
  consumerDefensive: ['WMT', 'COST', 'PG', 'KO', 'PEP', 'PM', 'MO', 'MDLZ', 'CL', 'TGT'],
  financial: ['JPM', 'BAC', 'WFC', 'GS', 'MS', 'C', 'V', 'MA', 'AXP', 'BRK-B', 'BRK.B', 'BLK', 'SCHW', 'PYPL', 'NU', 'GGAL', 'ITUB', 'BBD', 'CIB', 'BAP'],
  healthcare: ['JNJ', 'UNH', 'LLY', 'PFE', 'ABBV', 'MRK', 'TMO', 'ABT', 'AMGN', 'NVO', 'ISRG', 'DHR', 'BMY', 'GILD', 'CVS'],
  energy: ['XOM', 'CVX', 'COP', 'SLB', 'OXY', 'PBR', 'YPF', 'EC'],
  industrials: ['CAT', 'HON', 'UPS', 'BA', 'GE', 'RTX', 'LMT', 'DE', 'UNP', 'UBER'],
  utilities: ['NEE', 'DUK', 'SO', 'D'],
  basicMaterials: ['LIN', 'NEM', 'FCX', 'SHW', 'VALE', 'SQM'],
  realEstate: ['AMT', 'PLD', 'O', 'EQIX', 'SPG'],
}
export const STOCK_SECTORS = Object.freeze(Object.fromEntries(
  Object.entries(BY_SECTOR).flatMap(([sec, list]) => list.map(t => [t, sec])),
))

const up = (t) => String(t || '').trim().toUpperCase()

// Reparto publicado de un fondo (o null si no está en la tabla).
export function fundSectors(ticker) {
  const t = up(ticker)
  return FUND_SECTORS[t] || SECTOR_FUNDS[t] || null
}

// Sector de una acción: el de los fundamentales (rubro en inglés → clave) o,
// si no hay, el mapa fijo. null si no se sabe.
export function stockSector(ticker, fund = null) {
  return sectorKey(fund?.sector) || STOCK_SECTORS[up(ticker)] || null
}

const BOND_RX = /\b(bond|treasur|fixed income|municipal|aggregate)/i

// rows: filas de Posiciones ({ t, type, valueUsd }); fundamentals: { TICKER: { sector, industry } }.
// → { total, groups: [{ key, usd, share, funds: { TICKER: usd } }] (de mayor a
//   menor), lookedThrough: ['VOO', …], asOf: 'AAAA-MM-DD' | null (la más vieja
//   de los fondos que se miraron por dentro) }
export function sectorExposure(rows, { fundamentals = {} } = {}) {
  const by = new Map()
  const looked = new Set()
  let total = 0
  let asOf = null
  const add = (key, usd, fund = null) => {
    if (!(usd > 0)) return
    const g = by.get(key) || { key, usd: 0, funds: {} }
    g.usd += usd
    if (fund) g.funds[fund] = (g.funds[fund] || 0) + usd
    by.set(key, g)
  }
  for (const r of rows || []) {
    const v = Number(r?.valueUsd)
    if (!(v > 0)) continue
    total += v
    const t = up(r.t)
    const f = fundamentals?.[t] || fundamentals?.[r.t] || null
    if (r.type === 'Crypto' || CRYPTO_FUNDS.has(t)) { add('crypto', v); continue }
    const fund = fundSectors(t)
    if (fund) {
      const wsum = Object.values(fund.w).reduce((a, x) => a + x, 0)
      for (const [sec, w] of Object.entries(fund.w)) add(sec, v * (w / wsum), fund.asOf ? t : null)
      if (fund.asOf) {
        looked.add(t)
        if (!asOf || fund.asOf < asOf) asOf = fund.asOf
      }
      continue
    }
    if (BOND_FUNDS.has(t)) { add('fixedIncome', v); continue }
    if (r.type === 'ETF') {
      add(BOND_RX.test(`${f?.industry || ''} ${f?.category || ''}`) ? 'fixedIncome' : 'otherFunds', v)
      continue
    }
    if (r.type === 'Stock') { add(stockSector(t, f) || 'otherStocks', v); continue }
    add('other', v)
  }
  const groups = [...by.values()]
    .map(g => ({ ...g, share: total > 0 ? g.usd / total : 0 }))
    .sort((a, b) => b.usd - a.usd || a.key.localeCompare(b.key))
  return { total, groups, lookedThrough: [...looked].sort(), asOf }
}

// Torta: los `n` grupos más grandes y el resto junto en 'rest' (solo si el
// resto son dos o más grupos; si es uno, va con su nombre).
export function sectorSlices(groups, n = 4) {
  const list = (groups || []).filter(g => g.usd > 0)
  if (list.length <= n + 1) return list.map(g => ({ key: g.key, usd: g.usd, share: g.share }))
  const head = list.slice(0, n).map(g => ({ key: g.key, usd: g.usd, share: g.share }))
  const tail = list.slice(n)
  head.push({ key: 'rest', usd: tail.reduce((a, g) => a + g.usd, 0), share: tail.reduce((a, g) => a + g.share, 0) })
  return head
}

// La mayor exposición y qué fondos le aportan (de mayor a menor aporte): la
// oración de la tarjeta nombra un fondo solo si mirar dentro de él suma.
export function topExposure(exp) {
  const g = exp?.groups?.[0]
  if (!g) return null
  const funds = Object.entries(g.funds || {}).filter(([, usd]) => usd > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t)
  return { key: g.key, share: g.share, funds }
}

// Vista elegida en la tarjeta (Por tipo / Por sector), recordada en este
// dispositivo como las demás preferencias del módulo.
export const ALLOC_VIEW_KEY = 'fos_invest_alloc_view'
export function readAllocView() {
  try { return localStorage.getItem(ALLOC_VIEW_KEY) === 'sector' ? 'sector' : 'type' } catch { return 'type' }
}
export function saveAllocView(v) {
  try { localStorage.setItem(ALLOC_VIEW_KEY, v === 'sector' ? 'sector' : 'type') } catch { /* modo privado: vale para esta visita */ }
}
