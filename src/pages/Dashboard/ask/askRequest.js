// src/pages/Dashboard/ask/askRequest.js — abrir "Pregúntale a moyiq" desde
// otra pantalla (revisión integral, 17-dic-2026: la tarjeta salió del cuerpo
// del Inicio y vive a un toque en "Más"). La fila de Más deja el pedido y va
// al Inicio; el Inicio lo toma una vez al montar y abre la hoja.
export const ASK_REQUEST_KEY = 'fos_open_ask'

export function requestAsk(store = globalThis.sessionStorage) {
  try { store?.setItem(ASK_REQUEST_KEY, '1') } catch { /* modo privado: el Inicio abre sin la hoja */ }
}

// true una sola vez por pedido.
export function takeAskRequest(store = globalThis.sessionStorage) {
  try {
    if (store?.getItem(ASK_REQUEST_KEY) !== '1') return false
    store.removeItem(ASK_REQUEST_KEY)
    return true
  } catch { return false }
}
