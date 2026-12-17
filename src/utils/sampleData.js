// src/utils/sampleData.js — datos de ejemplo marcados (C-13 / C-14, revisión
// integral del 17-dic-2026).
// "Cargar datos de ejemplo" (onboarding, paso 1) y "Reemplazar por datos de
// ejemplo" (Ajustes › Zona de riesgo) escriben los registros de buildSeed()
// en la cuenta real. Antes no había forma de sacarlos sin "Borrar todos los
// datos". Ahora cada registro de ejemplo lleva `sample: true` y "Quitar datos
// de ejemplo" borra solo esos. Si la persona edita un registro de ejemplo,
// pasa a ser suyo (las funciones update* de AppContext le sacan la marca).
// Puro, sin React ni IndexedDB.

export const SAMPLE_STORES = ['incomes', 'expenses', 'budgets', 'debts', 'goals']

export const isSample = (r) => !!r && r.sample === true

/** Copia de un seed de buildSeed() con cada registro marcado como ejemplo. */
export function tagSample(seed) {
  const out = { ...seed }
  for (const store of SAMPLE_STORES) {
    if (Array.isArray(seed?.[store])) out[store] = seed[store].map(r => ({ ...r, sample: true }))
  }
  return out
}

/** El registro sin la marca de ejemplo (mismo objeto si no la tenía). */
export function withoutSampleFlag(item) {
  if (!item || !Object.prototype.hasOwnProperty.call(item, 'sample')) return item
  const { sample: _sample, ...rest } = item
  return rest
}

/** { store: [ids] } de los registros de ejemplo que hay en `data`. */
export function sampleIdsByStore(data) {
  const out = {}
  for (const store of SAMPLE_STORES) {
    const ids = (Array.isArray(data?.[store]) ? data[store] : []).filter(isSample).map(r => r.id)
    if (ids.length) out[store] = ids
  }
  return out
}

/** Cuántos registros de ejemplo hay en `data`. */
export function countSample(data) {
  return Object.values(sampleIdsByStore(data)).reduce((n, ids) => n + ids.length, 0)
}
