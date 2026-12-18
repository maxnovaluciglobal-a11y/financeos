// src/native/nativeLinks.js — de un enlace que abre la app nativa a la URL
// interna de la app.
//
// Entran tres formas (App.addListener('appUrlOpen') y App.getLaunchUrl()):
//   moyiq://add?monto=12500&comercio=Lider        alta rápida (mismo contrato que
//   moyiq://add?add=ingreso&monto=…               ?add= de utils/autoEntry.js)
//   moyiq://add?type=expense|income               acceso directo del ícono o botón "+"
//                                                 del widget (Fase 3): abre el "+" con
//                                                 ese tipo, sin aviso (fuente shortcut)
//   moyiq://page/recurring                        abre una pantalla (?page=, deepLink.js)
//   moyiq://open/import  ·  moyiq://app?open=…    destinos de ?open= (deepLink.js)
//   moyiq://demo?persona=ve                       demo sin cuenta (revisión de Apple)
//   https://app.moyiq.app/app/?…                  enlace universal / App Link
//   moyiq://auth-callback?code=…                  vuelta del inicio con Google/Apple (PKCE)
//   moyiq://share?text=…                          "Compartir a moyiq" desde otra app (Android:
//                                                 MainActivity convierte ACTION_SEND text/plain;
//                                                 utils/shareIntake.js lo lleva al "+")
//   moyiq://share?image=content://…               imagen compartida (Fase 3): se ve en el "+" 
//
// Solo pasan los parámetros conocidos; cualquier otro se descarta. El destino
// siempre es /app/ en el mismo origen local: un enlace nunca hace que la vista
// web cargue otro sitio. La persona confirma el alta (autoEntry nunca guarda sola).

import { SHARE_PATH, MAX_SHARE_TEXT, cleanImageRef } from '../utils/shareIntake.js'

export const NATIVE_SCHEME = 'moyiq:'
export const AUTH_CALLBACK = 'moyiq://auth-callback'
// bridge.js lo emite si falla el canje del OAuth; AuthGate lo escucha.
export const NATIVE_OAUTH_ERROR_EVENT = 'fnos:native-oauth-error'
export const UNIVERSAL_HOSTS = ['app.moyiq.app', 'demo.moyiq.app']

// Mismo contrato que INTAKE_PARAMS (utils/autoEntry.js, rama feat/registro-automatico).
export const INTAKE_PARAMS = ['add', 'monto', 'comercio', 'moneda', 'fuente', 'fecha']
const APP_PARAMS = ['open', 'page', 'plan', 'ref', 'signup', 'demo', 'persona', ...INTAKE_PARAMS]
const MAX_URL = 2048
// Lo compartido puede ser un mensaje entero (WhatsApp, SMS): más margen, y el
// texto se corta en MAX_SHARE_TEXT como en la PWA (shareIntake.js).
const MAX_SHARE_URL = 16384
const SHARE_KEYS = ['title', 'text', 'url']

function sharePath(searchParams) {
  const out = new URLSearchParams()
  for (const k of SHARE_KEYS) {
    const v = searchParams.get(k)
    if (v) out.set(k, Array.from(v).slice(0, MAX_SHARE_TEXT).join(''))
  }
  const image = cleanImageRef(searchParams.get('image'))
  if (image) out.set('image', image)
  const q = out.toString()
  return q ? `${SHARE_PATH}?${q}` : SHARE_PATH
}

function pick(params, keys) {
  const out = new URLSearchParams()
  for (const k of keys) {
    const v = params.get(k)
    if (v !== null) out.set(k, v.slice(0, 300))
  }
  return out
}

// moyiq://add y https://…/app/add: alta rápida. `type` (expense|income) es la
// forma de los accesos directos; sin monto ni comercio, fuente "shortcut".
function addPath(given, sub) {
  const params = new URLSearchParams()
  const type = (given.get('type') || '').toLowerCase()
  params.set('add', (given.get('add') || '').slice(0, 20) || (type === 'income' || type === 'ingreso' || sub === 'ingreso' || sub === 'income' ? 'ingreso' : 'gasto'))
  for (const k of INTAKE_PARAMS) { const v = given.get(k); if (k !== 'add' && v !== null) params.set(k, v.slice(0, 300)) }
  if (!params.has('fuente')) params.set('fuente', type && !params.has('monto') && !params.has('comercio') ? 'shortcut' : 'app')
  return toPath(params)
}

// Pantallas que abre moyiq://page/<id> (las mismas de ?page=, deepLink.js).
const PAGE_RE = /^[a-z][a-z-]{0,30}$/

function toPath(params) {
  const q = params.toString()
  return q ? `/app/?${q}` : '/app/'
}

/**
 * @returns {null | { kind: 'auth', code: string|null, error: string|null }
 *                | { kind: 'path', path: string }}
 */
export function parseNativeUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null
  const isShare = /^moyiq:\/\/share(?=[/?#]|$)/i.test(raw)
  if (raw.length > (isShare ? MAX_SHARE_URL : MAX_URL)) return null
  let u
  try { u = new URL(raw) } catch { return null }

  if (u.protocol === 'https:') {
    if (!UNIVERSAL_HOSTS.includes(u.hostname)) return null
    if (!/^\/app(\/|$)/.test(u.pathname)) return { kind: 'path', path: '/app/' }
    if (/^\/app\/share\/?$/.test(u.pathname)) return { kind: 'path', path: sharePath(u.searchParams) }
    if (/^\/app\/add\/?$/.test(u.pathname)) return { kind: 'path', path: addPath(u.searchParams, '') }
    const params = pick(u.searchParams, APP_PARAMS)
    if (u.hostname === 'demo.moyiq.app' && !params.has('demo')) params.set('demo', 'true')
    return { kind: 'path', path: toPath(params) }
  }
  if (u.protocol !== NATIVE_SCHEME) return null

  // moyiq://host/seg?… — en URL() el "host" de un esquema no especial queda en
  // pathname ("//add") según el navegador; se normaliza a segmentos.
  const segs = `${u.host}${u.pathname}`.replace(/^\/+/, '').split('/').filter(Boolean)
  const head = (segs[0] || '').toLowerCase()

  if (head === 'auth-callback') {
    // Solo ?code= (PKCE). Un #access_token del fragmento se ignora (NAT-5).
    const error = u.searchParams.get('error_description') || u.searchParams.get('error')
    return { kind: 'auth', code: u.searchParams.get('code'), error: error ? error.slice(0, 300) : null }
  }
  if (head === 'add') {
    return { kind: 'path', path: addPath(u.searchParams, (segs[1] || '').toLowerCase()) }
  }
  if (head === 'page') {
    const id = String(segs[1] || '').toLowerCase()
    const params = pick(u.searchParams, ['demo', 'persona'])
    if (PAGE_RE.test(id)) params.set('page', id)
    return { kind: 'path', path: toPath(params) }
  }
  if (head === 'share') {
    return { kind: 'path', path: sharePath(u.searchParams) }
  }
  if (head === 'open' && segs[1]) {
    const params = pick(u.searchParams, APP_PARAMS)
    params.set('open', segs[1])
    return { kind: 'path', path: toPath(params) }
  }
  if (head === 'demo') {
    const params = pick(u.searchParams, ['persona'])
    params.set('demo', 'true')
    return { kind: 'path', path: toPath(params) }
  }
  if (head === '' || head === 'app') {
    return { kind: 'path', path: toPath(pick(u.searchParams, APP_PARAMS)) }
  }
  return null
}
