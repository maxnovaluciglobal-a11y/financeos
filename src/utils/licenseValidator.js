// src/utils/licenseValidator.js
// VALIDADOR v2.0 — Supabase. ACTIVO en producción (lo usan App.jsx, LicenseGate, Settings).
import { licenseKeyHash, LICENSE_HASH_RE } from './syncCrypto.js'
import { authClient } from '../core/authClient.js'
import { withLeadLang } from './leadsLang.js'
import { withStarterConsent, shouldRequestOptin } from './marketingConsent.js'
import { logRejection } from './errorLog.js'
import { leadSubmitBody } from '../core/turnstile.js'
import { isPaidPlan } from './plans.js'
// Valida la clave contra la RPC `validate_license` de Supabase y cachea en localStorage
// (fnos_license_v2). VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY están en Vercel.
//
// Características:
//   - bypass offline cerrado (sin red, solo acepta la clave si coincide con la cacheada)
//   - sin migración v1→v2 (deslogueaba usuarios activos) → ahora migra fnos_license_v1 → fnos_license_v2

const LS_V2 = 'fnos_license_v2'
const LS_V1 = 'fnos_license_v1'
const REVALIDATE_MS = 7 * 24 * 60 * 60 * 1000 // re-valida online cada 7 días
const KEY_RE = /^FNOS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/
// El prefijo FNOS- es estructural (validate_license, hash y llave del sync
// salen de la clave completa) pero es un resto de FinanceOS: la app ya no lo
// muestra (formato "XXXX-XXXX-XXXX", auditoría de correos 18-nov-2026) y
// acepta la clave con o sin él; internamente siempre se usa la clave completa.
export const LICENSE_PREFIX = 'FNOS-'
const KEY_BODY_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/
const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY

function readCache()  { try { return JSON.parse(localStorage.getItem(LS_V2) || 'null') } catch { return null } }
// El plan cambió en este dispositivo (activar, prueba, vencer): quien muestra el
// plan puede volver a leerlo (usePlan escucha este evento).
export const PLAN_EVENT = 'fnos:plan-change'
function notifyPlan() {
  try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(PLAN_EVENT)) } catch { /* sin window: nada que avisar */ }
}
function writeCache(o) { try { localStorage.setItem(LS_V2, JSON.stringify(o)) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } notifyPlan() }

// Sin esto, una llamada colgada (red rara, Supabase caído) deja a quien la
// espera sin resolver nunca — App.jsx usa el resultado para decidir si
// mostrar la app, y sin timeout el usuario ve pantalla en blanco para
// siempre. Resuelve a `null` (mismo criterio en los dos call sites de abajo:
// "no sabemos" en vez de colgar) sin abortar la promesa original, que sigue
// corriendo en segundo plano por si el caller igual la usa (p.ej. writeCache
// en isLicenseActive, que no espera este helper).
function withTimeout(promiseLike, ms) {
  const timeout = new Promise(resolve => setTimeout(() => resolve(null), ms))
  return Promise.race([promiseLike, timeout])
}

// Migración v1 → v2 (no desloguear a quien ya activó en v1.x offline)
;(function migrateV1() {
  try {
    if (localStorage.getItem(LS_V2)) return
    const old = localStorage.getItem(LS_V1)
    if (old) writeCache({ key: old.trim().toUpperCase(), plan: 'personal', ts: 0 }) // ts:0 → revalida online pronto
  } catch { /* sin almacenamiento o clave v1 ilegible: no hay nada que migrar */ }
})()

// Lo que la app guarda de la respuesta de validate_license. trial / noCard
// (migración 20261126000000): la licencia es la prueba de 30 días; noCard, la
// que se empieza en la app sin tarjeta (reverse trial).
export function licenseFields(data) {
  return {
    plan: data?.plan || 'personal',
    exp: data?.expires_at ? Number(data.expires_at) : null,
    trial: data?.trial === true,
    trialEnds: data?.trial_ends_at ? Number(data.trial_ends_at) : null,
    noCard: data?.no_card_trial === true,
  }
}

async function verifyOnline(key) {
  if (!SUPABASE_URL || !SUPABASE_ANON) return { offline: true }
  try {
    const res = await withTimeout(fetch(`${SUPABASE_URL}/rest/v1/rpc/validate_license`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON,
        Authorization: `Bearer ${SUPABASE_ANON}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_key: await licenseKeyHash(key) }),
    }), 10000)
    if (!res) return { offline: true } // timeout: mismo criterio que el catch de abajo, tratar como sin red
    if (!res.ok) return { offline: true, httpError: res.status } // RPC 404 / red → tratar como offline
    const data = await res.json()
    if (data && data.valid) return { valid: true, ...licenseFields(data) }
    return { valid: false }
  } catch { return { offline: true } }
}

// Activación: el usuario ingresa una clave (LicenseGate) o la cuenta devuelve
// el hash de la suya (App.jsx, user_entitlements; C-39/C-21). El hash se guarda
// tal cual: sirve para validar, el sync por frase de paso y los avisos, pero no
// para descifrar una copia vieja del sync (esa llave salía de la clave).
export function normalizeLicenseInput(key) {
  const raw = String(key || '').trim()
  if (LICENSE_HASH_RE.test(raw)) return raw.toLowerCase()
  const up = raw.toUpperCase()
  if (KEY_BODY_RE.test(up)) return LICENSE_PREFIX + up
  return KEY_RE.test(up) ? up : null
}
export function isLicenseHash(key) { return LICENSE_HASH_RE.test(String(key || '').trim()) }

function cacheEntry(key, r) {
  return { key, plan: r.plan, exp: r.exp ?? null, ts: Date.now(), trial: !!r.trial, trialEnds: r.trialEnds ?? null, noCard: !!r.noCard }
}

export async function validateLicense(key) {
  if (!key) return false
  const clean = normalizeLicenseInput(key)
  if (!clean) return false

  const r = await verifyOnline(clean)
  if (r.valid) { writeCache(cacheEntry(clean, r)); return true }
  if (r.offline) {
    // Sin red / RPC caída: aceptar SOLO si coincide con la clave ya activada (no "hay cualquier cache")
    const c = readCache()
    return !!(c && c.key === clean)
  }
  return false // online respondió: clave inválida
}

// ¿Hay sesión activa? (App.jsx la usa en init — debe ser SÍNCRONA)
export function isLicenseActive() {
  const c = readCache()
  if (!c || !c.key) return false
  // Expiración (licencias de prueba): si venció, desloguear de inmediato — sin llamar al server
  if (c.exp && Date.now() > c.exp) { clearLicense(); return false }
  // Re-validación silenciosa en background si venció el TTL (no bloquea el arranque)
  if (Date.now() - (c.ts || 0) > REVALIDATE_MS) {
    verifyOnline(c.key).then(r => {
      if (r.valid) writeCache(cacheEntry(c.key, r))
      else if (r.valid === false) clearLicense() // revocada o vencida → desloguear
      // offline: dejar la cache como está
    }).catch(logRejection('licenseValidator:105'))
  }
  return true
}

export function saveLicense(_key) {}                       // no-op: validateLicense persiste
export function getLicenseKey()  { return readCache()?.key  || '' }
export function getLicensePlan() { return readCache()?.plan || 'starter' }
export function clearLicense()   { try { localStorage.removeItem(LS_V2) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } notifyPlan() }
// Datos de la licencia activa en este dispositivo (sin la clave).
export function getLicenseInfo() {
  const c = readCache()
  if (!c || !c.key) return null
  return { plan: c.plan || 'starter', exp: c.exp ?? null, trial: !!c.trial, trialEnds: c.trialEnds ?? null, noCard: !!c.noCard }
}
// ¿Esta cuenta tiene Pro en este dispositivo? Una licencia validada por el
// servidor con un plan pago: Pro comprado, Enterprise, la de pago único de antes
// o la prueba de 30 días sin tarjeta (que también es una licencia, emitida por
// start_pro_trial y atada a la cuenta). Sync, avisos del navegador y el reporte
// por correo se apoyan en esto; el servidor vuelve a validar cada llamada.
export function hasProEntitlement() {
  const c = readCache()
  if (!c || !c.key) return false
  if (c.exp && Date.now() > c.exp) return false
  return isPaidPlan(c.plan)
}

// Starter (gratis, sin clave): un flag propio, separado de fnos_license_v2 a
// propósito — isLicenseActive() exige un `key` real y no debe empezar a
// aceptar "sin clave" como sesión válida, eso rompería la semántica de
// "licencia activa" para todo lo que ya la usa. LicenseGate llama a esto
// cuando el usuario elige "Empezar gratis" en vez de comprar o activar.
const LS_STARTER = 'fnos_starter_ack'
export function isStarterAcknowledged() { try { return localStorage.getItem(LS_STARTER) === '1' } catch { return false } }
export function acknowledgeStarter()    { try { localStorage.setItem(LS_STARTER, '1') } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }
export function clearStarterAck()       { try { localStorage.removeItem(LS_STARTER) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }

// Asocia un email a la licencia activa (best-effort: no bloquea la activación si falla).
// Se usa en el momento de activar la clave, para poder contactar al cliente
// (avisos de vencimiento en pruebas, novedades, soporte).
export async function setLicenseEmail(email) {
  const clean = String(email || '').trim()
  if (!clean || !SUPABASE_URL || !SUPABASE_ANON) return false
  const key = getLicenseKey()
  if (!key) return false
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/set_license_email`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON,
        Authorization: `Bearer ${SUPABASE_ANON}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_key: await licenseKeyHash(key), p_email: clean }),
    })
    if (!res.ok) return false
    const data = await res.json()
    return !!(data && data.ok)
  } catch { return false }
}

// Fallback de idioma para los registros de lead cuando el llamador no pasa
// el de la app: el del navegador (withLeadLang lo normaliza o lo descarta).
function browserLang() {
  return typeof navigator !== 'undefined' ? navigator.language : null
}

// Pide el correo de doble opt-in (send-optin-confirmation) para la fila recién
// registrada. Best-effort: si falla, el lead queda sin confirmar y no recibe
// marketing, que es el lado seguro. Solo Content-Type: la función no pide
// auth (deploy --no-verify-jwt) y así el preflight CORS es mínimo.
function requestOptinEmail(source, id) {
  if (!SUPABASE_URL) return
  fetch(`${SUPABASE_URL}/functions/v1/send-optin-confirmation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source, id }),
  }).catch(logRejection('licenseValidator:165'))
}

// SEG-1: las altas de leads pasan por la Edge Function lead-submit (verifica Turnstile y
// llama a la RPC con el service role), no por /rest/v1/rpc. Responde el mismo status y JSON
// que la RPC. Sin apikey ni Authorization: la función no los pide (docs/turnstile.md).
export function postLead(rpc, args, turnstileToken, fetchImpl = fetch) {
  return fetchImpl(`${SUPABASE_URL}/functions/v1/lead-submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(leadSubmitBody(rpc, args, turnstileToken)),
  })
}

// Registra el email de quien elige Starter (best-effort: no bloquea la
// activación si falla). Starter no tiene clave, así que no puede pasar por
// setLicenseEmail — sin esto, nadie que arranca gratis quedaba registrado.
// `lang` (idioma de la app) solo viaja como p_lang si LEADS_LANG_ENABLED
// (ver leadsLang.js); sin él se usa el del navegador. `consentMarketing` es
// la casilla de LicenseGate: viaja como p_consent_marketing y, si está
// marcada, dispara el correo de doble opt-in — las dos cosas solo con
// MARKETING_DOI_ENABLED (ver marketingConsent.js).
export async function registerStarterLead(email, lang, consentMarketing = false, turnstileToken = '') {
  const clean = String(email || '').trim()
  if (!clean || !SUPABASE_URL || !SUPABASE_ANON) return false
  try {
    const res = await postLead('register_starter_lead',
      withStarterConsent(withLeadLang({ p_email: clean }, lang ?? browserLang()), consentMarketing), turnstileToken)
    if (!res.ok) return false
    const data = await res.json()
    // Mismo patrón que diagnostico.html: si el registro devolvió id, se
    // dispara el email 1 (bienvenida) de la secuencia de nurture de Starter
    // sin bloquear la activación — best-effort, nunca puede tumbar el flujo
    // de "Empezar gratis". Sin esto el gap era real: el cron (ver
    // 20260918000500) solo manda los emails 2/3, nunca el 1. El email 1 es de
    // servicio (cómo empezar a usar la cuenta) y sale con o sin casilla de
    // marketing; los 2/3 exigen el doble opt-in confirmado.
    if (data && data.ok && data.id) {
      fetch(`${SUPABASE_URL}/functions/v1/send-nurture-starter-email`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON,
          Authorization: `Bearer ${SUPABASE_ANON}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: 'welcome', leadId: data.id }),
      }).catch(logRejection('licenseValidator:207'))
    }
    if (shouldRequestOptin(data, consentMarketing)) requestOptinEmail('starter', data.id)
    return !!(data && data.ok)
  } catch { return false }
}

// Registra el lead del gate de demo (email + nombre, ver DemoGate.jsx).
// Best-effort: si falla, DemoGate deja pasar igual — el gate es para
// capturar el lead, no para bloquear a nadie por un problema de red.
export async function registerDemoLead(email, nombre, consentMarketing, lang, turnstileToken = '') {
  const cleanEmail = String(email || '').trim()
  const cleanNombre = String(nombre || '').trim()
  if (!cleanEmail || !cleanNombre || !SUPABASE_URL || !SUPABASE_ANON) return false
  try {
    const res = await postLead('register_demo_lead', withLeadLang({
      p_email: cleanEmail,
      p_nombre: cleanNombre,
      p_consent_marketing: !!consentMarketing,
    }, lang ?? browserLang()), turnstileToken)
    if (!res.ok) return false
    const data = await res.json()
    if (shouldRequestOptin(data, consentMarketing === true)) requestOptinEmail('demo', data.id)
    return !!(data && data.ok)
  } catch { return false }
}

// ── Entitlement por cuenta (user_entitlements) ──────────────────────────
// El login es obligatorio desde el 12-sep-2026, pero Starter/Pro seguían
// viviendo solo en localStorage (arriba) — por dispositivo, no por cuenta.
// Estas dos funciones sincronizan la elección de plan contra la cuenta
// autenticada (authClient, con el JWT real del usuario — no el anon key
// suelto que usa el resto de este archivo) para que un login en un
// dispositivo nuevo no vuelva a preguntar. Best-effort: si fallan, el
// usuario simplemente ve LicenseGate como si fuera la primera vez.
export async function getServerEntitlement(userId) {
  if (!authClient || !userId) return null
  try {
    const result = await withTimeout(
      authClient.from('user_entitlements').select('plan, license_key').eq('user_id', userId).maybeSingle(),
      8000
    )
    if (!result) return null // timeout: no sabemos el entitlement, App.jsx lo trata como "sin plan todavía"
    const { data, error } = result
    if (error || !data) return null
    return data
  } catch { return null }
}

// Activa en este dispositivo el Pro que ya tiene la cuenta. false = la cuenta no
// tiene Pro, la licencia no vale o no se pudo preguntar.
export async function restoreAccountPro(userId) {
  const ent = await getServerEntitlement(userId)
  if (ent?.plan !== 'pro' || !ent.license_key) return false
  if (!(await validateLicense(ent.license_key))) return false
  acknowledgeStarter()
  return true
}

export async function setServerEntitlement(userId, plan, licenseKey) {
  if (!authClient || !userId) return false
  try {
    const { error } = await authClient
      .from('user_entitlements')
      .upsert({ user_id: userId, plan, license_key: licenseKey || null, updated_at: new Date().toISOString() })
    return !error
  } catch { return false }
}

// Borra el entitlement de la cuenta (no solo el local storage del
// dispositivo). Necesario para que "Desactivar licencia" en Settings
// funcione de verdad — sin esto, el useEffect de sincronización de App.jsx
// repone el plan viejo desde el servidor antes de que el usuario llegue a
// ver LicenseGate. Requiere la policy DELETE de user_entitlements.
export async function clearServerEntitlement(userId) {
  if (!authClient || !userId) return false
  try {
    const { error } = await authClient.from('user_entitlements').delete().eq('user_id', userId)
    return !error
  } catch { return false }
}
