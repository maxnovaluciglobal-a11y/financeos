// src/utils/investAccount.js — LAS cifras de Inversiones, una sola cuenta para
// todas las pantallas (decisión de Walter del 17-dic-2026, D-01 / F-05 / P-03 /
// I-01 / I-02 / I-04):
//  · Total en inversiones = posiciones + efectivo en el bróker. Es la misma
//    cifra en el Inicio, Más, Panorama, Resumen, Portafolio y Patrimonio. El
//    efectivo del bróker cuenta en el patrimonio y se muestra como su propia
//    línea ("Efectivo en el bróker").
//  · Ganancia total = desde que invertiste (precio + dividendos + ventas), frente
//    a lo depositado; sin libro de operaciones, frente a lo pagado.
//  · Hoy = el cambio de hoy de las posiciones.
//  · Para invertir = el efectivo en el bróker (nunca negativo). Resumen y la
//    tarjeta de Planificar muestran este mismo número.
// Todo sale de investFigures (depositGain sobre cashBook + portfolioTotals):
// Resumen la llama con lo que ya calculó, Portafolio y Planificar con
// accountFigures, y la foto que lee el Inicio/Patrimonio también.
import { cashBook } from './investCash.js'
import { depositGain } from './investDeposit.js'
import { currencyOf, portfolioTotals, toUsd } from './investValuation.js'

const r2 = (n) => Math.round(n * 100) / 100
const fin = (n) => typeof n === 'number' && Number.isFinite(n)

// ledger: cashBook(...) o null (sin libro). totals: portfolioTotals(...).
// → { totalUsd, positionsUsd, cashUsd, toInvestUsd, withCash, gainUsd, gainPct,
//     dayUsd, dayPct, basis, dep } o null si no hay cifra.
export function investFigures({ ledger = null, totals = null, opsMissing = false } = {}) {
  const dep = depositGain({ ledger, totals, opsMissing })
  if (!dep || !fin(dep.value)) return null
  // Con libro completo (depósitos o compras registradas) el total lleva el
  // efectivo; si no, solo las posiciones y se dice (withCash: false).
  const withCash = dep.basis === 'deposits' || dep.basis === 'purchases'
  const cashUsd = withCash && fin(dep.cash) ? dep.cash : 0
  return {
    totalUsd: dep.value,
    positionsUsd: dep.value - cashUsd,
    cashUsd,
    toInvestUsd: cashUsd > 0 ? cashUsd : 0,
    withCash,
    gainUsd: fin(dep.gain) ? dep.gain : null,
    gainPct: fin(dep.pct) ? dep.pct : null,
    dayUsd: dep.day,
    dayPct: dep.dayPct,
    basis: dep.basis,
    dep,
  }
}

// Lo mismo desde los datos crudos (posiciones, cotizaciones, tasas y libro).
// ops null + opsMissing: el libro no se pudo leer (cifra sin efectivo).
export function accountFigures({ holdings, quotes, rates, ops, opsMissing = false }) {
  const list = (holdings || []).filter(h => Number(h?.sh) > 0)
  if (!list.length) return null
  const q = quotes || {}
  const rt = rates || {}
  const ccyOf = (tk) => currencyOf(tk, q[tk]?.currency)
  const totals = portfolioTotals(list, tk => q[tk] || null, ccyOf, rt)
  const ledger = opsMissing || !Array.isArray(ops) ? null : cashBook(ops, list, {
    ccyOf,
    priceOf: (tk) => (q[tk]?.price > 0 ? q[tk].price : null),
    toUsd: (v, c) => toUsd(v, c, rt),
  })
  return investFigures({ ledger, totals, opsMissing: opsMissing || !Array.isArray(ops) })
}

// Lo que guarda la foto del dispositivo (solo números, nunca tickers):
// accountUsd y cashUsd solo si el total lleva efectivo; la ganancia siempre.
export function snapshotFigures(raw) {
  const f = accountFigures({ ...raw, opsMissing: !Array.isArray(raw?.ops) })
  if (!f) return {}
  const out = {}
  if (f.withCash) { out.accountUsd = r2(f.totalUsd); out.cashUsd = r2(f.cashUsd) }
  if (f.gainUsd != null) { out.gainUsd = r2(f.gainUsd); out.gainPct = f.gainPct }
  return out
}

// Compatibilidad: el total con efectivo, o null si el libro no alcanza (sin
// operaciones, sin depósitos ni compras, o montos sin convertir).
export function accountValueUsd({ holdings, quotes, rates, ops }) {
  if (!Array.isArray(ops) || ops.length === 0) return null
  const f = accountFigures({ holdings, quotes, rates, ops })
  return f && f.withCash ? r2(f.totalUsd) : null
}
