// src/core/productEvents.js — medir activación y uso sin datos personales
// (decisión de Walter del 12-dic-2026; migración 20261212120000).
//
// Qué se manda: SOLO el nombre del evento. La cuenta la pone el servidor desde
// la sesión (track_event usa auth.uid()); nunca montos, categorías, textos ni
// qué activo se sigue.
//  - 'active'        : abrió la app con sesión (una vez por día y cuenta).
//  - 'invest_active' : abrió Inversiones (una vez por día y cuenta).
//  - 'first_tx', 'first_steps_done', 'import_done': hitos, una vez por cuenta.
// Para no repetir pedidos se guarda en fos_events qué ya se mandó (la clave
// fos_* viaja con la cuenta, core/deviceOwner.js). Si el envío falla no se
// marca y se reintenta la próxima vez. Nunca se muestra un error: medir no es
// algo que la persona tenga que ver. El demo no manda nada.

export const EVENTS_KEY = 'fos_events'
const DAILY = new Set(['active', 'invest_active'])
const ONCE = new Set(['first_tx', 'first_steps_done', 'import_done'])

function storage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

export function readSent(store = storage()) {
  try {
    const v = JSON.parse(store?.getItem(EVENTS_KEY) || 'null')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch { return {} }
}

const utcDay = (now) => new Date(now).toISOString().slice(0, 10)

/** ¿Hay que mandar este evento ahora? Pura. */
export function shouldSend(event, sent, now = Date.now()) {
  if (DAILY.has(event)) return sent[event] !== utcDay(now)
  if (ONCE.has(event)) return !sent[event]
  return false
}

export function markSent(event, now = Date.now(), store = storage()) {
  const sent = readSent(store)
  sent[event] = DAILY.has(event) ? utcDay(now) : true
  try { store?.setItem(EVENTS_KEY, JSON.stringify(sent)) } catch { /* sin almacenamiento: se manda otra vez, el servidor no duplica */ }
}

/** Pedido a la RPC, aparte para poder probarlo. Pura. */
export function eventRequest({ url, anonKey, token, event }) {
  return {
    url: `${String(url || '').replace(/\/+$/, '')}/rest/v1/rpc/track_event`,
    init: {
      method: 'POST',
      keepalive: true,
      headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_event: event }),
    },
  }
}

const inFlight = new Set()

/**
 * Manda el evento si corresponde. Dependencias inyectables para los tests.
 * Devuelve true si se mandó y el servidor lo aceptó.
 */
export async function trackEvent(event, {
  isDemo = false,
  getToken,
  fetchImpl = globalThis.fetch?.bind(globalThis),
  url = import.meta.env?.VITE_SUPABASE_URL,
  anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY,
  store = storage(),
  now = Date.now(),
} = {}) {
  if (isDemo || !url || !anonKey || !fetchImpl) return false
  if (!shouldSend(event, readSent(store), now) || inFlight.has(event)) return false
  inFlight.add(event)
  try {
    const token = await (getToken ? getToken() : defaultToken())
    if (!token) return false
    const { url: u, init } = eventRequest({ url, anonKey, token, event })
    const res = await fetchImpl(u, init)
    if (!res?.ok) return false
    const data = await res.json().catch(() => null)
    if (data?.ok !== true) return false
    markSent(event, now, store)
    return true
  } catch {
    return false
  } finally {
    inFlight.delete(event)
  }
}

async function defaultToken() {
  const { getSession } = await import('./auth.js')
  const s = await getSession()
  return s?.access_token || null
}
