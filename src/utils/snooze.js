// @ts-check
// src/utils/snooze.js — "Posponer" en los avisos del Inicio (benchmark P11,
// 18-dic-2026). Un aviso de "Para hacer" (presupuesto al 90 %, poco margen,
// movimientos por revisar) se puede esconder hasta mañana o por una semana.
// Se guarda solo en este dispositivo (localStorage), sin servidor. Los pagos
// vencidos NO se posponen: no pasan por acá.
//
// Forma guardada: { [clave del aviso]: ms hasta cuando queda escondido }.

export const SNOOZE_KEY = 'fos_snooze'
export const SNOOZE_OPTIONS = /** @type {const} */ (['tomorrow', 'week'])
const DAY_MS = 864e5

/** Inicio del día local `days` días después de `now`. @param {number} now @param {number} days */
function startOfDayPlus(now, days) {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 0, 0, 0, 0).getTime()
}

/** Hasta cuándo: 'tomorrow' = mañana 00:00; 'week' = dentro de 7 días, 00:00. */
/** @param {'tomorrow' | 'week'} option @param {number} [now] */
export function snoozeUntil(option, now = Date.now()) {
  return startOfDayPlus(now, option === 'week' ? 7 : 1)
}

/** @param {string | null | undefined} raw @returns {Record<string, number>} */
export function readSnoozes(raw) {
  try {
    const v = JSON.parse(raw || '{}')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    /** @type {Record<string, number>} */
    const out = {}
    for (const [k, ms] of Object.entries(v)) if (Number.isFinite(ms)) out[k] = Number(ms)
    return out
  } catch { return {} }
}

/** @param {Record<string, number>} map @param {string} key @param {number} [now] */
export function isSnoozed(map, key, now = Date.now()) {
  const until = map?.[key]
  return Number.isFinite(until) && until > now
}

/**
 * Mapa nuevo con `keys` pospuestas hasta `until` (o liberadas con until = null)
 * y sin entradas vencidas hace más de un día.
 * @param {Record<string, number>} map @param {string[]} keys @param {number | null} until @param {number} [now]
 */
export function withSnooze(map, keys, until, now = Date.now()) {
  /** @type {Record<string, number>} */
  const out = {}
  for (const [k, v] of Object.entries(map || {})) if (Number.isFinite(v) && v > now - DAY_MS) out[k] = v
  for (const k of keys || []) {
    if (until == null) delete out[k]
    else out[k] = until
  }
  return out
}

/** Lectura y escritura en localStorage (sin almacenamiento: no se pospone). */
export function loadSnoozes() {
  try { return readSnoozes(localStorage.getItem(SNOOZE_KEY)) } catch { return {} }
}
/** @param {Record<string, number>} map */
export function saveSnoozes(map) {
  try { localStorage.setItem(SNOOZE_KEY, JSON.stringify(map)) } catch { /* sin almacenamiento: vuelve a mostrarse al recargar */ }
}
