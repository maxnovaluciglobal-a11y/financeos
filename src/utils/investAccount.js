// src/utils/investAccount.js — el valor de la cuenta de inversión (posiciones +
// efectivo sin invertir), calculado con las MISMAS funciones que la escena de
// Resumen (Hoy.jsx: portfolioTotals + cashBook + depositGain). Lo guarda la foto
// de Inversiones para que el acceso del Inicio y de Más muestre la misma cifra
// que la pantalla a la que lleva (15-dic-2026).
// Patrimonio NO lo usa: sigue sumando solo las posiciones (valueUsd), porque el
// efectivo depositado suele estar ya registrado en otra cuenta de moyiq.
import { cashBook } from './investCash.js'
import { depositGain } from './investDeposit.js'
import { currencyOf, portfolioTotals, toUsd } from './investValuation.js'

// null si el libro no alcanza para una cifra con efectivo (sin operaciones, sin
// depósitos ni compras, o con montos que no se pudieron convertir): entonces la
// escena también muestra solo las posiciones.
export function accountValueUsd({ holdings, quotes, rates, ops }) {
  if (!Array.isArray(ops) || ops.length === 0 || !holdings?.length) return null
  const q = quotes || {}
  const ccyOf = (tk) => currencyOf(tk, q[tk]?.currency)
  const totals = portfolioTotals(holdings, tk => q[tk] || null, ccyOf, rates || {})
  const ledger = cashBook(ops, holdings, {
    ccyOf,
    priceOf: (tk) => (q[tk]?.price > 0 ? q[tk].price : null),
    toUsd: (v, c) => toUsd(v, c, rates || {}),
  })
  const dep = depositGain({ ledger, totals, opsMissing: false })
  if (!dep || (dep.basis !== 'deposits' && dep.basis !== 'purchases') || !Number.isFinite(dep.value)) return null
  return Math.round(dep.value * 100) / 100
}
