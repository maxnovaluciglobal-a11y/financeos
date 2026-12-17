// src/utils/investSplitWays.js — "3 formas de repartir" (Planificar › Repartir), puro.
//
// Decisión de Walter (18-dic-2026): apenas hay un monto, Repartir muestra tres
// formas ya calculadas, SOLO sobre las posiciones que la persona tiene hoy
// (nunca un activo nuevo), y ninguna viene elegida:
//  · 'mix'     Mantener tu mezcla actual: en proporción al valor de cada
//              posición (el efectivo del bróker no es una posición y no entra;
//              sin precio, la posición vale su costo, como en Posiciones).
//  · 'equal'   Partes iguales entre tus posiciones.
//  · 'targets' Acercarte a tus objetivos: allocByDrift (lo que está bajo su
//              objetivo primero, sin vender). Solo si la persona definió
//              objetivos; si no, la pantalla muestra "Define tus objetivos".
// Es aritmética con los datos de la persona, no una recomendación.
// Los % se guardan con 4 decimales (no a la décima): así "Partes iguales" da
// montos iguales al centavo y la tarjeta y la tabla dicen exactamente lo mismo
// (las dos pasan por splitAmount → splitCents, que suma el monto exacto).
import { MAX_ALLOC, allocByDrift, splitAmount } from './investPlan.js'
import { rebalanceBase } from './investRebalance.js'

export const WAY_KEYS = ['mix', 'equal', 'targets']
const r4 = (v) => Math.round(v * 10000) / 10000

// Lo que no es una posición: efectivo o fondos de liquidez cargados como fila.
const isCash = (r) => /^cash$/i.test(String(r?.type || '')) || /^(USD|CASH|\$)$/i.test(String(r?.t || ''))

// Pesos (cualquier escala) → % con 4 decimales que suman 100 (la diferencia
// del redondeo va al de mayor peso).
export function weightsToAlloc(list) {
  const items = (list || []).filter(x => x && x.w > 0)
  const sum = items.reduce((a, x) => a + x.w, 0)
  if (!(sum > 0)) return []
  const out = items.map(x => ({ t: x.t, p: r4((x.w / sum) * 100) }))
  const diff = r4(100 - out.reduce((a, x) => a + x.p, 0))
  if (out.length && diff) {
    let top = 0
    out.forEach((x, i) => { if (x.p > out[top].p) top = i })
    out[top].p = r4(out[top].p + diff)
  }
  return out.filter(x => x.p >= 0.1)
}

// Las posiciones de hoy: una por símbolo, con unidades, sin efectivo.
// → { base: [{ t, valueUsd }] (con valor, de mayor a menor), tickers: [t] (todas),
//     costOnly: [t] (sin precio: valen su costo) }
export function heldPositions(rows) {
  const held = (rows || []).filter(r => r && r.t && Number(r.sh) > 0 && !isCash(r))
  const base = rebalanceBase(held).filter(b => b.valueUsd > 0)
  const tickers = [...base.map(b => b.t), ...[...new Set(held.map(r => r.t))].filter(t => !base.some(b => b.t === t))]
  const costOnly = [...new Set(held.filter(r => r.status === 'cost').map(r => r.t))]
  return { base, tickers, costOnly }
}

const hasTargets = (targets, tickers) => !!targets && tickers.some(t => Number(targets[t]) > 0)

/**
 * rows: pb.positions.rows · amount: US$ · targets: { t: % } o null.
 * → { empty: bool, targetsMissing: bool, costOnly: [t],
 *     ways: [{ key, alloc: [{t,p}], rows: [{ t, p, amount }], total }] }
 * Sin monto (o monto inválido) las formas vienen sin `rows` (alloc sí).
 * Con una sola posición, las formas darían lo mismo: solo va 'mix'.
 */
export function splitWays(rows, amount, targets = null) {
  const { base, tickers, costOnly } = heldPositions(rows)
  if (!tickers.length) return { empty: true, targetsMissing: false, costOnly: [], ways: [] }
  const top = base.slice(0, MAX_ALLOC)
  const ways = []
  const mix = weightsToAlloc(top.map(b => ({ t: b.t, w: b.valueUsd })))
  if (mix.length) ways.push({ key: 'mix', alloc: mix })
  const eq = tickers.slice(0, MAX_ALLOC)
  if (eq.length > 1 || !mix.length) ways.push({ key: 'equal', alloc: weightsToAlloc(eq.map(t => ({ t, w: 1 }))) })
  let targetsMissing = false
  if (tickers.length > 1) {
    const tg = hasTargets(targets, tickers) ? allocByDrift(top, targets) : []
    if (tg.length) ways.push({ key: 'targets', alloc: tg })
    else targetsMissing = true
  }
  const a = Number(amount)
  for (const w of ways) {
    const sp = a > 0 ? splitAmount(a, w.alloc) : null
    if (sp?.ok) { w.rows = sp.rows; w.total = sp.total }
  }
  return { empty: false, targetsMissing, costOnly, ways }
}

// ¿El reparto escrito es exactamente esta forma? (para marcar la tarjeta elegida)
export function sameAlloc(a, b) {
  const x = (a || []).filter(v => Number(v.p) > 0)
  const y = (b || []).filter(v => Number(v.p) > 0)
  if (x.length !== y.length) return false
  const m = new Map(y.map(v => [v.t, Number(v.p)]))
  return x.every(v => m.has(v.t) && Math.abs(m.get(v.t) - Number(v.p)) < 1e-6)
}
