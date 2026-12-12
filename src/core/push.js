// src/core/push.js
// Notificaciones push opcionales (recordatorios de sistema — nunca datos financieros).
// Apagado por defecto (opt-in). Con licencia Pro la suscripción se ata a la
// licencia y a la cuenta (save_push_subscription); desde el 12-dic-2026 una
// cuenta Starter sin licencia también puede activarlas, atadas solo a la cuenta
// (save_account_push_subscription, migración 20261212140000).

import { getLicenseKey, hasProEntitlement } from '../utils/licenseValidator.js'
import { licenseKeyHash } from '../utils/syncCrypto.js'
import { authClient } from './authClient.js'
import { logClientError, logRejection } from '../utils/errorLog.js'
import { refreshPushSubscription } from './pushRefresh.js'

const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY
const VAPID_PUBLIC_KEY = 'BEASQMLXqMEigtg3UNDHW9WWQJT3mejjI9u5CW_yI1t-tuEEd6N8r22KL4ruTxWMXLlKj_z70TPkuMpoNaXgR9U'

const LS_ON = 'fnos_push_on'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
}

// ¿Hay servidor para guardar la suscripción? (sin él, solo en desarrollo)
export function pushServerReady() {
  return !!(SUPABASE_URL && SUPABASE_ANON)
}

export function isPushEnabled() {
  try { return localStorage.getItem(LS_ON) === '1' } catch { return false }
}

// Igual que sync.js: el servidor ata la suscripción a la cuenta de la sesión.
async function rpc(fn, body) {
  const { data } = (await authClient?.auth.getSession()) || {}
  const token = data?.session?.access_token
  if (!token) throw new Error('no_session')
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${fn} ${res.status}`)
  return res.json()
}

// Errores de la RPC con licencia que no impiden guardarla por cuenta: la
// licencia guardada en el dispositivo venció (fin de la prueba) o es de otra cuenta.
const LICENSE_REJECTED = new Set(['invalid_license', 'not_owner'])

// Guarda la suscripción de este navegador: con licencia Pro, atada a la
// licencia (y a la cuenta); sin licencia, o si el servidor ya no la acepta,
// atada solo a la cuenta. Devuelve { ok, error?, licensed }.
async function saveSubscription(json) {
  const args = { p_endpoint: json.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth }
  const key = hasProEntitlement() ? getLicenseKey() : ''
  if (key) {
    const r = await rpc('save_push_subscription', { p_key: await licenseKeyHash(key), ...args })
    if (!r || r.ok || !LICENSE_REJECTED.has(r.error)) return { ...(r || {}), licensed: true }
  }
  const r = await rpc('save_account_push_subscription', args)
  return { ...(r || {}), licensed: false }
}

// Pide permiso al usuario, suscribe el navegador y guarda la suscripción en el servidor.
export async function enablePush() {
  if (!pushSupported() || !pushServerReady()) return { ok: false, error: 'unsupported' }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { ok: false, error: 'permission_denied' }

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }
  const r = await saveSubscription(sub.toJSON())
  if (!r.ok) return { ok: false, error: r.error || 'save_failed' }

  try { localStorage.setItem(LS_ON, '1') } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
  // Resumen de la prueba sin tarjeta (días 10 y 13): activó los avisos del navegador.
  if (r.licensed) import('./proTrial.js').then(m => m.markTrialFeatureUsed('push')).catch(logRejection('push:trialUse'))
  return { ok: true }
}

// Al abrir la app: vuelve a guardar la suscripción de este dispositivo (una vez
// por sesión, ver pushRefresh.js). No lanza; los errores quedan en el log.
export async function refreshPushOnOpen() {
  try {
    return await refreshPushSubscription({
      supported: pushSupported,
      enabled: isPushEnabled,
      permission: () => (typeof Notification !== 'undefined' ? Notification.permission : 'default'),
      getSubscription: async () => (await navigator.serviceWorker.ready).pushManager.getSubscription(),
      save: async (json) => (pushServerReady() ? saveSubscription(json) : { ok: false, error: 'unsupported' }),
      setEnabled: (on) => { try { localStorage.setItem(LS_ON, on ? '1' : '0') } catch { /* almacenamiento no disponible */ } },
      session: typeof sessionStorage !== 'undefined' ? sessionStorage : null,
    })
  } catch (e) {
    logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'push.refresh' })
    return 'error'
  }
}

export async function disablePush() {
  try { localStorage.setItem(LS_ON, '0') } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
  if (!pushSupported()) return { ok: true }
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await rpc('delete_push_subscription', { p_endpoint: sub.endpoint }).catch(logRejection('push:79'))
      await sub.unsubscribe()
    }
  } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'push.disable' }) }
  return { ok: true }
}
