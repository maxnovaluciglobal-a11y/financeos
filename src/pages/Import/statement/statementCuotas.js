// @ts-check
// src/pages/Import/statement/statementCuotas.js — cuotas del resumen de la
// tarjeta → "Compras en cuotas" (Fase 3, 3.4 sobre Fase 2, 2.3). Lógica PURA,
// en el chunk de Importar.
//
// Una fila del resumen con "cuota n de of":
//   · 'linked'  la cuota n ya está en una compra en cuotas guardada (misma
//               cantidad de cuotas, descripción parecida, monto ±2 % o 1
//               unidad y la cuota n en el mismo período ±1). No se crea nada:
//               la fila queda sin marcar, así el resumen del mes siguiente no
//               la duplica.
//   · 'join'    hay una compra que encaja pero no tiene la cuota n (se importó
//               solo una cuota, o dos filas del mismo resumen): se suma a esa.
//   · 'new'     compra nueva que empieza en la cuota n: se crean la n y, si la
//               persona no lo desmarca, las que faltan (n+1..of) con fechas de
//               installmentDates y el mismo monto. Las cuotas 1..n-1 son de
//               meses pasados y no se crean.
// Dos filas de la misma compra en un resumen van a la misma compra nueva.
//
// Fecha de la compra original (18-dic-2026): algunos bancos imprimen en cada
// cuota la fecha en que se compró, no la del resumen ("15/08 FARMACIA 3/6" en
// el resumen de noviembre). Si la fila es de 2 o más períodos antes que el
// movimiento más reciente del resumen y n > 1, la cuota es de ese período:
// misma posición dentro del período que la compra (installmentDates). Esa fecha
// (`cuotaLink.date`) se usa para buscar la compra, para la cuota importada y
// para las que faltan. El lector no da un cierre confiable (la fecha completa
// más reciente puede ser el vencimiento), por eso la referencia es el último
// movimiento.
import { installmentDates, isInstallment } from '../../../utils/installments.js'
import { periodFor, getPeriodPrefs } from '../../../utils/period.js'

/** Descripción sin el "(3/6)" que agrega el lector. @param {any} s */
export const cuotaBaseDescription = (s) => String(s ?? '').replace(/\s*\(\d{1,2}\/\d{1,2}\)\s*$/, '').trim()

/**
 * Clave para comparar descripciones: minúsculas, sin tildes ni signos,
 * espacios simples y el 0 como o (la lectura de capturas los confunde).
 * @param {any} s
 */
export function cuotaDescKey(s) {
  return cuotaBaseDescription(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/0/g, 'o').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Igual, una empieza con la otra o la contiene (mínimo 3 letras). @param {any} a @param {any} b */
export function cuotaDescMatch(a, b) {
  const ka = cuotaDescKey(a), kb = cuotaDescKey(b)
  if (!ka || !kb) return false
  if (ka === kb) return true
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka]
  return short.replace(/\s/g, '').length >= 3 && long.includes(short)
}

/** Monto de cuota parecido: ±2 % o 1 unidad de la moneda. @param {any} a @param {any} b */
export function cuotaAmountClose(a, b) {
  const x = Math.abs(Number(a) || 0), y = Math.abs(Number(b) || 0)
  if (!x || !y) return false
  return Math.abs(x - y) <= Math.max(1, 0.02 * Math.max(x, y)) + 1e-9
}

/** Índice del período (por mes entero) de una fecha. @param {string} date @param {any} prefs */
function periodIndex(date, prefs) {
  const [y, m] = periodFor(String(date).slice(0, 10), undefined, { prefs, scope: 'month' }).key.split('-').map(Number)
  return y * 12 + (m - 1)
}

/**
 * Fecha de la cuota n en el resumen: la de la fila o, si es la de la compra
 * original (2 o más períodos antes de `ref`), la misma posición en el período
 * de `ref`.
 * @param {string} date fecha de la fila @param {number} n @param {string | null} ref último movimiento del resumen
 * @param {any} prefs
 */
export function cuotaStatementDate(date, n, ref, prefs) {
  if (!ref || !(Number(n) > 1)) return date
  const k = periodIndex(ref, prefs) - periodIndex(date, prefs)
  if (k < 2) return date
  return installmentDates(String(date).slice(0, 10), k + 1, prefs)[k]
}

/** Fecha más reciente (AAAA-MM-DD) de las filas del resumen. @param {any[]} rows */
function latestRowDate(rows) {
  let best = null
  for (const r of rows || []) {
    const d = String(r?.date || '')
    if (r?.status === 'error' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue
    if (!best || d > best) best = d
  }
  return best
}

/**
 * La compra en cuotas a la que pertenece una cuota leída del resumen.
 * @param {any[]} expenses filas guardadas (y las ya asignadas de este resumen)
 * @param {{ description: string, amount: number, date: string, n: number, of: number }} q
 * @param {{ prefs?: import('../../../utils/period.js').PeriodPrefs }} [opts]
 * @returns {{ kind: 'linked' | 'join', plan: string, have: number[], free?: boolean } | null}
 */
export function findCuotaPlan(expenses, q, { prefs = getPeriodPrefs() } = {}) {
  const at = periodIndex(q.date, prefs)
  /** @type {Map<string, any[]>} */
  const by = new Map()
  for (const r of expenses || []) {
    if (!isInstallment(r) || Number(r.inst.of) !== Number(q.of)) continue
    const list = by.get(r.inst.plan) || []
    list.push(r)
    by.set(r.inst.plan, list)
  }
  /** @type {{ kind: 'linked' | 'join', plan: string, have: number[], free?: boolean } | null} */
  let join = null
  for (const [plan, rows] of by) {
    if (!rows.some(r => cuotaDescMatch(r.description, q.description) && cuotaAmountClose(r.amount, q.amount))) continue
    const have = rows.map(r => Number(r.inst.n))
    const same = rows.filter(r => Number(r.inst.n) === Number(q.n))
    const free = typeof rows[0].inst.free === 'boolean' ? rows[0].inst.free : undefined
    // La cuota n de esa compra, en el mismo período (±1 por la fecha de cierre).
    if (same.some(r => Math.abs(periodIndex(r.date, prefs) - at) <= 1)) return { kind: 'linked', plan, have, free }
    if (same.length || join) continue
    // Sin la cuota n: ¿la n caería en este período según las cuotas que tiene?
    if (rows.some(r => Math.abs(periodIndex(r.date, prefs) + (Number(q.n) - Number(r.inst.n)) - at) <= 1)) join = { kind: 'join', plan, have, free }
  }
  return join
}

/**
 * Revisión: marca cada fila del resumen con su compra en cuotas (`cuotaLink`).
 * 'linked' queda sin marcar; 'new'/'join' conservan la marca que traían y
 * `addMissing` (agregar las que faltan) empieza encendido.
 * `prev` (opcional): las filas antes de una edición, para conservar las
 * elecciones de la persona.
 * @param {any[]} rows @param {any[]} expenses
 * @param {{ prefs?: import('../../../utils/period.js').PeriodPrefs, prev?: any[] }} [opts]
 */
export function linkStatementCuotas(rows, expenses, { prefs = getPeriodPrefs(), prev } = {}) {
  const pending = /** @type {any[]} */ ([])
  const ref = latestRowDate(rows)
  return rows.map((row, i) => {
    const c = row?.stmt?.cuotas
    const plain = { ...row }
    delete plain.cuotaLink
    if (!c || row.status === 'error' || row.type === 'income' || row.stmt.foreign || !(Number(row.amount) > 0)) return plain
    const date = cuotaStatementDate(row.date, c.n, ref, prefs)
    const q = { description: row.description, amount: row.amount, date, n: c.n, of: c.of }
    const hit = findCuotaPlan(expenses, q, { prefs }) || findCuotaPlan(pending, q, { prefs })
    const before = prev?.[i]?.cuotaLink
    /** @type {any} */
    const link = hit
      ? { status: hit.kind, plan: hit.plan, n: c.n, of: c.of, have: hit.have, free: hit.free }
      : { status: 'new', plan: `new:${i}`, n: c.n, of: c.of, have: [] }
    if (date !== row.date) link.date = date
    if (link.status !== 'linked') {
      link.addMissing = before ? before.addMissing !== false : true
      pending.push({ description: row.description, amount: row.amount, date, inst: { plan: link.plan, n: c.n, of: c.of } })
    }
    const out = { ...plain, cuotaLink: link }
    if (link.status === 'linked' && before?.status !== 'linked') out._include = false
    else if (link.status !== 'linked' && before?.status === 'linked') out._include = plain.status === 'valid'
    return out
  })
}

/**
 * Cuotas que faltan (posteriores, ni guardadas ni en el resumen) de la compra
 * de `row`, entre las filas marcadas. Vacío si la fila no va a una compra.
 * @param {any[]} rows @param {any} row
 * @returns {number[]}
 */
export function cuotaMissing(rows, row) {
  const link = row?.cuotaLink
  if (!link || link.status === 'linked') return []
  const group = rows.filter(r => r.cuotaLink && r.cuotaLink.plan === link.plan && r.cuotaLink.status !== 'linked' && r._include && r.status === 'valid')
  if (!group.includes(row)) return []
  const anchor = group.reduce((a, b) => (b.cuotaLink.n < a.cuotaLink.n ? b : a))
  const taken = new Set([...link.have, ...group.map(r => r.cuotaLink.n)])
  const out = []
  for (let k = anchor.cuotaLink.n + 1; k <= link.of; k++) if (!taken.has(k)) out.push(k)
  return out
}

/** La persona cambia "agregar las que faltan" en una fila: vale para su compra. @param {any[]} rows @param {number} idx @param {boolean} on */
export function setAddMissing(rows, idx, on) {
  const plan = rows[idx]?.cuotaLink?.plan
  if (!plan) return rows
  return rows.map(r => (r.cuotaLink?.plan === plan && r.cuotaLink.status !== 'linked' ? { ...r, cuotaLink: { ...r.cuotaLink, addMissing: !!on } } : r))
}

/**
 * Al importar: las filas que van a una compra en cuotas → gastos con `inst`
 * (sin id ni campos de importación: los pone quien guarda). Devuelve también
 * las filas que siguen el camino de siempre.
 * @param {any[]} rows
 * @param {{ newPlanId: () => string, prefs?: import('../../../utils/period.js').PeriodPrefs }} o
 * @returns {{ plain: any[], records: any[] }}
 */
export function cuotaPlanRecords(rows, { newPlanId, prefs = getPeriodPrefs() }) {
  const plain = []
  /** @type {Map<string, any[]>} */
  const groups = new Map()
  for (const r of rows) {
    const l = r.cuotaLink
    if (r._include && r.status === 'valid' && l && l.status !== 'linked') {
      const g = groups.get(l.plan) || []
      g.push(r)
      groups.set(l.plan, g)
    } else plain.push(r)
  }
  const records = []
  for (const [key, group] of groups) {
    const planId = key.startsWith('new:') ? newPlanId() : key
    group.sort((a, b) => a.cuotaLink.n - b.cuotaLink.n)
    const anchor = group[0]
    const { of, free } = anchor.cuotaLink
    const inst = (/** @type {number} */ n) => ({ plan: planId, n, of, ...(typeof free === 'boolean' ? { free } : {}) })
    const fields = (/** @type {any} */ r) => ({
      description: cuotaBaseDescription(r.description), category: r.category || 'Importado', account: r.account || '',
      method: r.method || '', amount: Number(r.amount) || 0, originalDescription: r.originalDescription || r.description,
      categorySuggested: !!r.categorySuggested,
    })
    const dateOf = (/** @type {any} */ r) => r.cuotaLink.date || r.date
    for (const r of group) records.push({ ...fields(r), date: dateOf(r), inst: inst(r.cuotaLink.n), fromStatement: true })
    if (group.some(r => r.cuotaLink.addMissing === false)) continue
    const taken = new Set([...anchor.cuotaLink.have, ...group.map(r => r.cuotaLink.n)])
    const n0 = anchor.cuotaLink.n
    const dates = installmentDates(dateOf(anchor), of - n0 + 1, prefs)
    for (let k = n0 + 1; k <= of; k++) {
      if (taken.has(k)) continue
      records.push({ ...fields(anchor), date: dates[k - n0], inst: inst(k), fromStatement: false })
    }
  }
  return { plain, records }
}
