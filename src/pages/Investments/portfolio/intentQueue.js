// src/pages/Investments/portfolio/intentQueue.js — lo que Resumen pide abrir en
// Portafolio ("Registrar depósitos", "Importar", "Agregar"): se lee una sola
// vez al montar la pestaña. En memoria, sin tickers ni montos. 'trade' abre
// "Registrar operación"; 'posiciones' y 'movimientos' solo eligen la sub-pestaña
// (los enlaces "Ver…" de Resumen, 15-dic-2026).
export const PORT_INTENTS = ['deposit', 'import', 'add', 'trade', 'posiciones', 'movimientos']
let queued = null

export function queuePortIntent(intent) {
  queued = PORT_INTENTS.includes(intent) ? intent : null
}

export function takePortIntent() {
  const q = queued
  queued = null
  return q
}
