// src/utils/properties.js — Propiedades como lista (F-33, decisión de Walter,
// 18-dic-2026). Antes una propiedad existía solo como el texto libre `project`
// de un movimiento, y un error de tipeo creaba otra. Ahora "Agregar propiedad"
// la crea (settings.properties: lista de nombres, viaja en el respaldo y el
// sync como settings.propertyValues) y al registrar se elige de una lista.
//
// Sin migración y sin pérdida: los movimientos y las deudas siguen guardando
// el NOMBRE en `project`. La lista junta las propiedades creadas y todo nombre
// ya usado en movimientos o deudas, sin repetir mayúsculas ni espacios.

const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ')
const keyOf = (s) => norm(s).toLowerCase()

export function propertyNames({ settings, incomes, expenses, debts } = {}) {
  const seen = new Map()
  const add = (v) => { const n = norm(v); if (n && !seen.has(keyOf(n))) seen.set(keyOf(n), n) }
  for (const n of Array.isArray(settings?.properties) ? settings.properties : []) add(n)
  for (const r of [...(incomes || []), ...(expenses || []), ...(debts || [])]) add(r?.project)
  return [...seen.values()]
}

// Nombre tal como está en la lista (mismas mayúsculas) o el escrito, limpio.
export function canonicalProperty(names, value) {
  const k = keyOf(value)
  if (!k) return ''
  return (names || []).find(n => keyOf(n) === k) || norm(value)
}

// Patch de settings para "Agregar propiedad". null si el nombre está vacío o
// ya existe (en la lista o en algún movimiento).
export function addPropertyPatch(settings, name, existing = []) {
  const n = norm(name)
  if (!n) return null
  const list = Array.isArray(settings?.properties) ? settings.properties : []
  if ([...list, ...existing].some(x => keyOf(x) === keyOf(n))) return null
  return { properties: [...list, n] }
}
