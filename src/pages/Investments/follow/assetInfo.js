// src/pages/Investments/follow/assetInfo.js — nombre y una línea corta de cada
// activo de las listas de Descubrir (17-dic-2026, revisión de Mercado a 375 px).
//
// El nombre es propio (no se traduce) y sirve de respaldo cuando la cotización
// no trae `name` (demo sin red, fuente caída). La línea es una clave de
// fl.what.* (strings.<idioma>.js): solo describe qué es el activo, nunca si
// conviene. Activos que son la misma empresa (ITUB e ITUB4.SA) comparten clave.
// Puro, sin red: lo prueban follow.test.js y discoverRows.test.js.
import { LATAM, POPULAR } from '../hub/tickerSearch.js'

// [símbolo, nombre, clave de la línea]
const ROWS = [
  // ETF amplios
  ['SPY', 'SPDR S&P 500 ETF', 'sp500'],
  ['VOO', 'Vanguard S&P 500 ETF', 'sp500'],
  ['IVV', 'iShares Core S&P 500 ETF', 'sp500'],
  ['VTI', 'Vanguard Total Stock Market ETF', 'usTotal'],
  ['QQQ', 'Invesco QQQ (Nasdaq 100)', 'nasdaq100'],
  ['VXUS', 'Vanguard Total International Stock ETF', 'exUs'],
  ['VEA', 'Vanguard FTSE Developed Markets ETF', 'developed'],
  ['VWO', 'Vanguard FTSE Emerging Markets ETF', 'emerging'],
  // Dividendos
  ['SCHD', 'Schwab U.S. Dividend Equity ETF', 'divUs'],
  ['VYM', 'Vanguard High Dividend Yield ETF', 'divHigh'],
  ['HDV', 'iShares Core High Dividend ETF', 'divHigh'],
  ['VIG', 'Vanguard Dividend Appreciation ETF', 'divGrowth'],
  ['DGRO', 'iShares Core Dividend Growth ETF', 'divGrowth'],
  ['DVY', 'iShares Select Dividend ETF', 'divSteady'],
  // Bonos
  ['BND', 'Vanguard Total Bond Market ETF', 'bondUs'],
  ['AGG', 'iShares Core U.S. Aggregate Bond ETF', 'bondUs'],
  ['TLT', 'iShares 20+ Year Treasury Bond ETF', 'bondLong'],
  ['IEF', 'iShares 7-10 Year Treasury Bond ETF', 'bondMid'],
  ['SHY', 'iShares 1-3 Year Treasury Bond ETF', 'bondShort'],
  ['BNDX', 'Vanguard Total International Bond ETF', 'bondIntl'],
  // Grandes de EE. UU.
  ['AAPL', 'Apple', 'aapl'],
  ['MSFT', 'Microsoft', 'msft'],
  ['NVDA', 'NVIDIA', 'nvda'],
  ['GOOGL', 'Alphabet (Google)', 'googl'],
  ['META', 'Meta Platforms', 'meta'],
  ['AMZN', 'Amazon', 'amzn'],
  ['AMD', 'Advanced Micro Devices', 'amd'],
  ['TSLA', 'Tesla', 'tsla'],
  ['AVGO', 'Broadcom', 'avgo'],
  ['CRM', 'Salesforce', 'crm'],
  // América Latina en EE. UU. (ADR)
  ['MELI', 'MercadoLibre', 'meli'],
  ['PBR', 'Petrobras', 'petrobras'],
  ['VALE', 'Vale', 'vale'],
  ['ITUB', 'Itaú Unibanco', 'bankBr'],
  ['BBD', 'Banco Bradesco', 'bankBr'],
  ['SQM', 'SQM', 'sqm'],
  ['CX', 'Cemex', 'cemex'],
  ['ERJ', 'Embraer', 'embraer'],
  ['BSAC', 'Banco Santander Chile', 'bankCl'],
  ['AMX', 'América Movil', 'amx'],
  // Brasil
  ['ITUB4.SA', 'Itaú Unibanco', 'bankBr'],
  ['BBDC4.SA', 'Banco Bradesco', 'bankBr'],
  ['VALE3.SA', 'Vale', 'vale'],
  ['PETR4.SA', 'Petrobras', 'petrobras'],
  ['ABEV3.SA', 'Ambev', 'beerBr'],
  ['B3SA3.SA', 'B3', 'b3'],
  ['WEGE3.SA', 'WEG', 'weg'],
  // México
  ['AMXB.MX', 'América Movil', 'amx'],
  ['WALMEX.MX', 'Walmart de México', 'walmex'],
  ['FEMSAUBD.MX', 'FEMSA', 'femsa'],
  ['GFNORTEO.MX', 'Grupo Financiero Banorte', 'bankMx'],
  ['CEMEXCPO.MX', 'Cemex', 'cemex'],
  ['BIMBOA.MX', 'Grupo Bimbo', 'bimbo'],
  // Chile
  ['SQM-B.SN', 'SQM', 'sqm'],
  ['BCI.SN', 'Banco BCI', 'bankCl'],
  ['FALABELLA.SN', 'Falabella', 'falabella'],
  ['COPEC.SN', 'Empresas Copec', 'copec'],
  ['ENELCHILE.SN', 'Enel Chile', 'enel'],
  ['CCU.SN', 'CCU', 'beerCl'],
  ['CMPC.SN', 'Empresas CMPC', 'cmpc'],
]

export const ASSET_INFO = Object.freeze(Object.fromEntries(ROWS.map(([t, name, what]) => [t, Object.freeze({ name, what })])))
const POP = new Map(POPULAR.map(x => [x.t, x.name]))
const up = (t) => String(t || '').toUpperCase().trim()

/** Nombre del activo: el de la cotización y, si no vino, el conocido (o null). */
export function assetName(ticker, quoteName = null) {
  const t = up(ticker)
  const q = typeof quoteName === 'string' ? quoteName.trim() : ''
  if (q && up(q) !== t) return q
  return ASSET_INFO[t]?.name || POP.get(t) || null
}

/** Clave de la línea corta (fl.what.*) o null si el activo no está en las listas. */
export function assetWhatKey(ticker) {
  const w = ASSET_INFO[up(ticker)]?.what
  return w ? `fl.what.${w}` : null
}

/** Todas las claves de línea que usan las listas (para las pruebas de los 4 idiomas). */
export const WHAT_KEYS = Object.freeze([...new Set(ROWS.map(r => `fl.what.${r[2]}`))])

/** Universo del buscador por nombre (I-12): conocidos, los de Descubrir y los
 *  de América Latina, sin repetir el símbolo. Nombres propios, no se traducen. */
export const SEARCH_UNIVERSE = Object.freeze((() => {
  const seen = new Set()
  const out = []
  for (const x of [...POPULAR, ...ROWS.map(([t, name]) => ({ t, name })), ...LATAM]) {
    if (seen.has(x.t)) continue
    seen.add(x.t)
    out.push(Object.freeze({ t: x.t, name: x.name }))
  }
  return out
})())
