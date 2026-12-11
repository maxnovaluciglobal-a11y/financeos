// @ts-check
// src/pages/Import/importSpeed.js — atajos para que importar una cartola tome
// menos pasos (09-dic-2026).
//
// 1. Formato recordado: al importar, se guarda qué columna es fecha, detalle y
//    monto para ESE encabezado de archivo. La próxima cartola del mismo banco
//    salta el paso de columnas y va directo a revisar.
// 2. Saltar columnas también cuando se reconoce el banco (bankTemplates.js).
// 3. Categoría por comercio: cambiar la categoría de una fila la aplica a las
//    demás filas del mismo comercio que no eligió la persona.
//
// Todo queda en el dispositivo. La clave `fos_import_layouts_v1` es de la
// cuenta activa (core/deviceOwner.js): no va en DEVICE_KEYS a propósito.
// Solo guarda nombres de columnas y el modo del monto, nunca montos ni detalles.

import { significantWords } from '../../utils/categoryRules.js'

export const LAYOUTS_KEY = 'fos_import_layouts_v1'
/** Tope de formatos recordados: alcanza para varias cuentas y tarjetas. */
export const LAYOUTS_MAX = 20

/** Firma del encabezado: mismas columnas en el mismo orden = mismo formato. */
export function layoutKey(headers) {
  if (!Array.isArray(headers) || headers.length === 0) return ''
  return headers.map(h => String(h ?? '').trim().toLowerCase()).join('\u0001')
}

/** ¿Alcanza el mapeo para armar los movimientos? (misma regla que el botón Siguiente). */
export function isMappingComplete(mapping, modeConfig) {
  if (!mapping?.date || !mapping?.description) return false
  if (modeConfig?.mode === 'debit_credit') return !!(mapping.debit || mapping.credit)
  return !!mapping.amount
}

function readAll(storage) {
  try {
    const raw = storage?.getItem(LAYOUTS_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter(x => x && typeof x.key === 'string' && x.mapping && typeof x.mapping === 'object') : []
  } catch { return [] }
}

/**
 * Formato recordado para estos encabezados, solo si todas sus columnas siguen
 * existiendo en el archivo y el mapeo está completo.
 * @returns {{mapping: Record<string,string>, modeConfig: any} | null}
 */
export function findLayout(headers, storage = globalThis.localStorage) {
  const key = layoutKey(headers)
  if (!key) return null
  const hit = readAll(storage).find(x => x.key === key)
  if (!hit) return null
  const cols = new Set(headers)
  const mapping = {}
  for (const [field, col] of Object.entries(hit.mapping)) {
    if (typeof col !== 'string' || !col) continue
    if (!cols.has(col)) return null
    mapping[field] = col
  }
  const modeConfig = hit.modeConfig && typeof hit.modeConfig === 'object' ? hit.modeConfig : { mode: 'single', negativeIsExpense: true }
  return isMappingComplete(mapping, modeConfig) ? { mapping, modeConfig } : null
}

/** Guarda (o mueve arriba) el formato de este archivo. Nunca lanza. */
export function saveLayout(headers, mapping, modeConfig, storage = globalThis.localStorage, now = new Date().toISOString()) {
  const key = layoutKey(headers)
  if (!key || !isMappingComplete(mapping, modeConfig)) return
  const clean = {}
  for (const [field, col] of Object.entries(mapping || {})) if (typeof col === 'string' && col) clean[field] = col
  const { mode, negativeIsExpense, dateFormat } = modeConfig || {}
  const entry = { key, mapping: clean, modeConfig: { mode, negativeIsExpense: negativeIsExpense !== false, ...(dateFormat ? { dateFormat } : {}) }, savedAt: now }
  const next = [entry, ...readAll(storage).filter(x => x.key !== key)].slice(0, LAYOUTS_MAX)
  try { storage?.setItem(LAYOUTS_KEY, JSON.stringify(next)) } catch { /* sin almacenamiento: la próxima vez se pide el mapeo de nuevo */ }
}

/**
 * Formato recordado + plantilla del banco: el dateFormat recordado manda, pero
 * si no lo tiene (formatos guardados antes de dic-2026, cuando las plantillas
 * de LatAm no lo declaraban) se completa con el de la plantilla en vez de
 * perderlo y caer en la región del usuario.
 */
export function withTemplateDateFormat(modeConfig, templateDateFormat) {
  if (!templateDateFormat || modeConfig?.dateFormat) return modeConfig
  return { ...modeConfig, dateFormat: templateDateFormat }
}

/** Comercio de una fila de la vista previa ("UBER *TRIP 123" → "uber"). */
export function merchantOf(row) {
  return significantWords(row?.originalDescription || row?.description || '')[0] || ''
}

/**
 * Pone `category` en la fila `index` y en las demás filas del mismo comercio y
 * tipo cuya categoría no eligió la persona (vacía, sugerida o 'Importado').
 * No toca lo que puso una regla ni lo que vino del archivo.
 * @returns {{rows: any[], propagated: number}}
 */
export function setCategoryForMerchant(rows, index, category) {
  const target = rows[index]
  if (!target) return { rows, propagated: 0 }
  const merchant = category ? merchantOf(target) : ''
  let propagated = 0
  const next = rows.map((r, i) => {
    if (i === index) return { ...r, category, categorySuggested: false, categoryByRule: false, categoryByUser: true }
    if (!merchant || r.type !== target.type || r.categoryByUser || r.categoryByRule) return r
    const open = !r.category || r.categorySuggested || r.category === 'Importado'
    if (!open || merchantOf(r) !== merchant) return r
    propagated++
    return { ...r, category, categorySuggested: false, categoryByUser: true }
  })
  return { rows: next, propagated }
}
