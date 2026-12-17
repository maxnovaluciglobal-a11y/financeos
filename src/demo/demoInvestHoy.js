// src/demo/demoInvestHoy.js — datos de ejemplo de la pestaña Hoy (F2).
//
// Salen de demoInvestRows (VOO, AAPL, BTC-USD, MSFT: valor 12.500, costo
// 11.000, hoy +50) para que Hoy, Portafolio y la tarjeta de Panorama digan lo
// mismo. Todo es ficticio y la pantalla lo rotula "Datos de ejemplo": no hay
// fuente ni hora de precios. Las series son deterministas (misma semilla por
// símbolo) y terminan EXACTAMENTE en el precio de ejemplo, así el gráfico
// acaba en la cifra de arriba. Nada se pide a la red ni se guarda.
import { DEMO_CAPITAL, demoInvestRows } from './demoInvest.js'
import { demoInvestHoldings, demoInvestOps, sharedDemoInvestStore } from './demoInvestBook.js'
import { DEMO_BAR, demoMonth } from './demoMarket.js'
import { DEFAULT_USD_RATES } from '../pages/shared/constants.js'

export { DEMO_CAPITAL }
export const DEMO_WATCH = ['NVDA', 'QQQ']

// Las MISMAS posiciones (y stops) que Portafolio: demoInvestHoldings.
export function demoHoldings() {
  return demoInvestHoldings()
}

// Posiciones, capital, regla y libro: la tienda del demo que también usa
// Portafolio (sharedDemoInvestStore), con la forma de core/investData.js. Solo
// la lista de seguimiento de Hoy es propia. Precios reales, como la app.
export function demoHoyStore(store = sharedDemoInvestStore()) {
  return {
    listHoldings: (o) => store.listHoldings(o),
    listWatchlist: () => Promise.resolve({ ok: true, data: [...DEMO_WATCH] }),
    getProfile: () => store.getProfile(),
    listOperations: () => store.listOperations(),
    columns: () => store.columns(),
  }
}

export function demoQuotes() {
  const out = {}
  for (const r of demoInvestRows()) out[r.t] = { ticker: r.t, price: r.price, changePct: r.dayPct, currency: 'USD', name: r.name, sample: true }
  return out
}

// Operaciones: el MISMO libro que Portafolio (demoInvestOps: depósito de
// 12.000, compras, venta parcial de MSFT y dividendos). Antes Hoy tenía su
// propio libro (depósito de 11.500) y "Depositado" decía 11.500 en Resumen y
// 12.000 en Portafolio (QA pre-tiendas 23-nov-2026, I2).
export function demoOperations(now = Date.now()) {
  return demoInvestOps(now)
}

// Perfil de cada símbolo: deriva diaria (+ sube con el tiempo) y volatilidad.
// MSFT baja (queda bajo sus dos medias), NVDA sube fuerte el último mes (RSI
// alto), SPY sube (tendencia alcista del mercado).
const PROFILE = {
  VOO: { drift: 0.0006, vol: 0.008 },
  AAPL: { drift: 0.0001, vol: 0.012 },
  'BTC-USD': { drift: 0.0012, vol: 0.03, weekends: true },
  MSFT: { drift: -0.0009, vol: 0.011 },
  NVDA: { drift: 0.0005, vol: 0.015, burst: 0.012 },
  QQQ: { drift: 0.0005, vol: 0.01 },
  SPY: { drift: 0.0006, vol: 0.008 },
  ECH: { drift: 0.0002, vol: 0.011 },
}
const LAST = { NVDA: 182, QQQ: 520, SPY: 600, ECH: 28.5 }

function seedOf(s) {
  return [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) || 1
}

// Cierres diarios de ejemplo de `days` días corridos que terminan en `end`
// (ms UTC, medianoche) con el último cierre = `last`. { ts (s), date, close }.
export function demoCloses(sym, { days = 366, end = todayUtc(), last = null } = {}) {
  const p = PROFILE[sym] || (FX_RE.test(String(sym)) ? FX_PROFILE : { drift: 0.0003, vol: 0.01 })
  let seed = seedOf(sym)
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
  const out = []
  let px = last ?? priceOf(sym) ?? 100
  for (let i = 0; i < days; i++) {
    const d = new Date(end - i * 86400000)
    const wd = d.getUTCDay()
    if (!p.weekends && (wd === 0 || wd === 6)) continue
    out.push({ ts: Math.floor(d.getTime() / 1000), date: d.toISOString().slice(0, 10), close: Math.round(px * 100) / 100 })
    const burst = p.burst && i < 22 ? p.burst : 0
    px = px / (1 + p.drift + burst + (rnd() - 0.5) * 2 * p.vol)
  }
  return out.reverse()
}

// Tipo de cambio de ejemplo (COP=X, CLP=X…): termina en el tipo fijo de moyiq
// y el dólar sube un poco en el año, para que "¿De dónde viene tu ganancia?"
// muestre el efecto del dólar en el demo. EURUSD=X (cinta) no entra.
const FX_RE = /^([A-Z]{3})=X$/
const FX_PROFILE = { drift: 0.00012, vol: 0.004 }
function priceOf(sym) {
  const r = demoInvestRows().find(x => x.t === sym)
  if (r) return r.price
  const fx = FX_RE.exec(String(sym))
  if (fx && DEFAULT_USD_RATES[fx[1]]) return DEFAULT_USD_RATES[fx[1]]
  return LAST[sym] ?? null
}
export function todayUtc(now = Date.now()) {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

// Historia de ejemplo por pedido (mismos rangos que la API).
export function demoHistory(sym, range = '1y', end = todayUtc()) {
  const days = range === '5y' ? 5 * 366 : range === '1mo' ? 31 : 366
  return demoCloses(sym, { days, end })
}

// Cinta de ejemplo: la MISMA que Mercado (demo/demoMarket.js, DEMO_BAR), con
// sus cierres del último mes (demoMonth, terminan en el precio de la cinta).
// Antes Hoy tenía su propia cinta redonda (petróleo US$70, oro US$2.650, VIX
// 16,4) y Mercado otra (US$61,24, US$4.052,30, VIX 17,8) — 30-nov-2026.
export function demoMarket() {
  return {
    items: DEMO_BAR.map(it => ({ ...it, spark: it.sym === '^VIX' ? [] : demoMonth(it.sym) })),
    sample: true,
  }
}
