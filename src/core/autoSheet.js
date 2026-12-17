// src/core/autoSheet.js — a lo sumo una hoja automática por sesión (barrido de
// texto del 16-dic-2026, P3). Antes, en la web, el pedido de avisos podía salir
// encima de la encuesta NPS o de un aviso de la prueba de Pro.
//
// La primera que reserva se queda con la sesión y las demás esperan a la
// próxima. Desde el 17-dic-2026 (C-10) pasan por acá TODAS las hojas que salen
// solas: también Novedades ('news'), la pregunta "¿Primera vez en…?" ('tour'),
// el pedido de avisos locales de la app de tienda ('local') y el pedido de
// reseña de la tienda ('review'). Quien no consigue la sesión NO marca nada
// como visto: vuelve a intentarlo en la próxima.
//
// Prioridad (AUTO_SHEET_PRIORITY): cambio de cuenta > prueba de Pro > avisos >
// NPS > reseña > recorrido > novedades. Se aplica con el momento en que cada
// una reserva: el cambio de cuenta, al montar; la prueba y la NPS, a los 4 s
// (la NPS además espera a que no haya aviso de la prueba pendiente); los
// avisos, al crear el primer pago fijo; las de menor prioridad no reservan antes
// de AUTO_SHEET_LOW_DELAY_MS desde que arrancó la sesión (lowPriorityDelay),
// así las de arriba llegan antes. Pasado ese rato no esperan nada: la pregunta
// "¿Primera vez…?" de una pantalla que se abre más tarde sale como siempre.
// 'guest' (18-dic-2026): «Crea tu cuenta para respaldar tus datos», sin cuenta, al
// guardar el 3.er movimiento (core/guestMode.js).
export const AUTO_SHEET_PRIORITY = ['switch', 'trial', 'push', 'local', 'guest', 'nps', 'review', 'tour', 'news']
// Más que el SHOW_DELAY_MS de 4 s de ProTrialNotices y NpsPrompt.
export const AUTO_SHEET_LOW_DELAY_MS = 6000

let owner = null
let sessionStart = Date.now()

/** Reserva la sesión para `kind`. Devuelve false si ya salió otra hoja. */
export function claimAutoSheet(kind) {
  if (owner && owner !== kind) return false
  owner = kind
  return true
}

export const autoSheetOwner = () => owner

/** ¿Se puede todavía? (sin reservar). */
export const autoSheetFree = (kind) => !owner || owner === kind

/** ms que `kind` tiene que esperar antes de reservar. Solo esperan las de menor
 *  prioridad que la NPS, y solo al principio de la sesión. */
export function lowPriorityDelay(kind, now = Date.now()) {
  const i = AUTO_SHEET_PRIORITY.indexOf(kind)
  if (i <= AUTO_SHEET_PRIORITY.indexOf('nps')) return 0
  return Math.max(0, sessionStart + AUTO_SHEET_LOW_DELAY_MS - now)
}

/** Solo para pruebas. */
export function resetAutoSheet(start = Date.now()) { owner = null; sessionStart = start }
