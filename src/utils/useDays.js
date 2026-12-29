// src/utils/useDays.js — días distintos en que la cuenta usó la app en ESTE
// dispositivo (29-dic-2026). La antigüedad de la cuenta y la cantidad de
// movimientos no miden uso: una cuenta vieja en un teléfono nuevo, o un resumen
// importado el primer día, hacían salir la encuesta y el pedido de reseña a los
// pocos segundos de abrir. Apple rechazó la 1.0.3 (6) por eso (guía 5.6.3).
// Solo cuenta días; no guarda qué se hizo.
export const USE_DAYS_KEY = 'fos_use_days'
export const NPS_USE_DAYS = 5
export const REVIEW_USE_DAYS = 10

function storage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

/** Anota el día de hoy (una vez) y devuelve cuántos días distintos van. Sin
 *  almacenamiento devuelve 0: ante la duda, no se pide nada. */
export function recordUseDay(now = Date.now(), store = storage()) {
  const d = new Date(now)
  const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
  try {
    if (!store) return 0
    let v = null
    try { v = JSON.parse(store.getItem(USE_DAYS_KEY) || 'null') } catch { /* dato roto: empieza de nuevo */ }
    const n = Number.isInteger(v?.n) && v.n > 0 ? v.n : 0
    if (n && v.last === today) return n
    store.setItem(USE_DAYS_KEY, JSON.stringify({ n: n + 1, last: today }))
    return n + 1
  } catch { return 0 }
}
