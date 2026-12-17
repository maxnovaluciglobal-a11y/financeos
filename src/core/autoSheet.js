// src/core/autoSheet.js — a lo sumo una hoja automática por sesión (barrido de
// texto del 16-dic-2026, P3). Antes, en la web, el pedido de avisos podía salir
// encima de la encuesta NPS o de un aviso de la prueba de Pro.
// Orden de llegada = orden de prioridad: el cambio de cuenta y la prueba de Pro
// salen al cargar; el pedido de avisos, al guardar el 3.er movimiento; la NPS, al
// día 14 o a los 10 movimientos. La primera que sale se queda con la sesión y las
// demás esperan a la próxima. La reseña de la tienda va después de NPS, en la
// misma secuencia, y no cuenta aparte.
let owner = null

/** Reserva la sesión para `kind`. Devuelve false si ya salió otra hoja. */
export function claimAutoSheet(kind) {
  if (owner && owner !== kind) return false
  owner = kind
  return true
}

export const autoSheetOwner = () => owner

/** Solo para pruebas. */
export function resetAutoSheet() { owner = null }
