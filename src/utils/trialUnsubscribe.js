// src/utils/trialUnsubscribe.js — baja de la secuencia de la prueba de Pro
// (C-35 / COM-10): enlace del pie de esos correos, ?unsub=trial&id=<uuid>.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Desde el 12-dic-2026 también la de los correos de activación y de regreso
// (?unsub=lifecycle&id=). Devuelve el id (compatibilidad) o null.
export const UNSUB_KINDS = ['trial', 'lifecycle']

export function unsubscribeKind(search) {
  try { const k = new URLSearchParams(search || '').get('unsub'); return UNSUB_KINDS.includes(k) ? k : 'trial' } catch { return 'trial' }
}

export function trialUnsubscribeTarget(search) {
  try {
    const p = new URLSearchParams(search || '')
    const id = p.get('id') || ''
    return UNSUB_KINDS.includes(p.get('unsub')) && UUID_RE.test(id) ? id : null
  } catch { return null }
}

export async function unsubscribeTrial(id, { kind = 'trial', supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '', fetchImpl = fetch } = {}) {
  try {
    const t = UNSUB_KINDS.includes(kind) ? kind : 'trial'
    const res = await fetchImpl(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/lead-unsubscribe?t=${t}&id=${encodeURIComponent(id)}`, { method: 'POST' })
    const data = await res.json().catch(() => null)
    return res.ok && data?.ok === true
  } catch { return false }
}
