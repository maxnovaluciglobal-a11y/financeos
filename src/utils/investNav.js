// src/utils/investNav.js — direcciones de Inversiones completo (F0).
//
// moyiq no enruta por URL: cada pantalla es un id de página y el historial
// guarda { fosPage, fosDepth, fosFrom } en history.state (usePageStack.js).
// Sobre eso, Inversiones agrega dos datos a SU entrada del historial:
//  · invTab: la pestaña (Resumen · Portafolio · Siguiendo · Planificar ·
//    Mercado; hasta el 20-nov-2026 'hoy' y 'lista', que siguen valiendo).
//    Cambiar de pestaña reemplaza la entrada (como una pestaña nativa: no se
//    apila), así Atrás desde la ficha vuelve a la pestaña de donde se vino.
//  · invTicker: el activo de la ficha ('investAsset', pantalla empujada).
// history.state vive solo en esta pestaña del navegador (no se manda a ningún
// lado). La pestaña elegida además queda en `fos_invest_tab` (clave de la
// cuenta, core/deviceOwner.js); el ticker de la ficha NO se guarda en el
// dispositivo.
// Enlaces: ?open=invest-resumen | invest-portafolio | invest-siguiendo |
// invest-planificar | invest-mercado | invest-alertas (Siguiendo › Mi lista
// con las alertas a la vista: el aviso push de una alerta) (utils/deepLink.js). Los viejos
// invest-hoy e invest-lista redirigen a Resumen y Siguiendo (LEGACY_TABS). La search que se
// lee es la que resolvió deepLink.initialSearch() al arrancar, así el enlace
// sobrevive a la vuelta de OAuth o del correo de confirmación.
// F1: Portafolio tiene 4 sub-pestañas (invSub en la misma entrada del
// historial y `fos_invest_port_tab`, también clave de la cuenta).
// F4: Siguiendo tiene 2 desde el 26-nov-2026, Mi lista (con las alertas en
// cada fila) y Descubrir (invFollow y `fos_invest_follow_tab`). Las viejas
// Alertas y Comparar caen en Mi lista (LEGACY_FOLLOW). Desde la ficha se puede
// pedir "Comparar" con ese activo (queueFollow, una vez, en memoria): abre la
// hoja de Comparar sobre Mi lista. Desde Resumen, "Alerta" (queueNewAlert)
// abre Mi lista con la hoja "Nueva alerta".
// Etapa 3 del rediseño (17-dic-2026, decisión de Walter): Mercado deja de ser
// una pestaña aparte y entra en la pestaña que se llamaba Siguiendo, que ahora
// se llama "Mercado" (el id interno sigue siendo 'siguiendo', así enlaces,
// historial y lo guardado siguen valiendo) con 3 sub-pestañas: Mi lista,
// Descubrir y Noticias e índices ('noticias', lo que antes era Mercado). Todo
// lo que pedía 'mercado' (?open=invest-mercado, onTab('mercado'), una entrada
// del historial o la pestaña guardada con ese nombre) abre Mercado › Noticias
// e índices.
import { bootInitialSearch } from './deepLink.js'

export const INVEST_TABS = ['resumen', 'portafolio', 'siguiendo', 'planificar']
export const DEFAULT_TAB = 'resumen'
// Nombres anteriores (20-nov-2026, coherencia 360 I-7): enlaces, historial y
// la pestaña guardada en el dispositivo con el nombre viejo abren la nueva.
// 'mercado' (hasta el 17-dic-2026 una pestaña) abre Mercado › Noticias e
// índices (MARKET_SUB, ver bootTab y queueInvestTab).
export const LEGACY_TABS = { hoy: 'resumen', lista: 'siguiendo', follow: 'siguiendo', mercado: 'siguiendo' }
export const MARKET_ALIAS = 'mercado'
export const MARKET_SUB = 'noticias'
export const TAB_KEY = 'fos_invest_tab'
export const ASSET_PAGE = 'investAsset'
export const ASSET_EVENT = 'fos:invest-asset'
const TICKER_RE = /^[\^A-Z0-9.\-=]{1,15}$/

export const PORT_TABS = ['posiciones', 'movimientos', 'dividendos', 'objetivos']
export const DEFAULT_PORT_TAB = 'posiciones'
export const PORT_TAB_KEY = 'fos_invest_port_tab'

export const FOLLOW_TABS = ['lista', 'descubrir', 'noticias']
export const DEFAULT_FOLLOW_TAB = 'lista'
export const FOLLOW_TAB_KEY = 'fos_invest_follow_tab'
export const isFollowTab = (t) => FOLLOW_TABS.includes(t)
// Sub-pestañas de antes del 26-nov-2026 (enlaces, historial, lo guardado):
// abren Mi lista, que ahora tiene las alertas y el botón Comparar.
export const LEGACY_FOLLOW = { alertas: 'lista', comparar: 'lista', mercado: 'noticias' }
export function normFollowTab(t) {
  if (isFollowTab(t)) return t
  return Object.prototype.hasOwnProperty.call(LEGACY_FOLLOW, t) ? LEGACY_FOLLOW[t] : null
}

export const isTab = (t) => INVEST_TABS.includes(t)
// Pestaña con su nombre actual: la vieja se traduce; cualquier otra cosa, null.
export function normTab(t) {
  if (isTab(t)) return t
  return Object.prototype.hasOwnProperty.call(LEGACY_TABS, t) ? LEGACY_TABS[t] : null
}
export const isPortTab = (t) => PORT_TABS.includes(t)
export function normAssetTicker(t) {
  const s = String(t ?? '').toUpperCase().trim()
  return TICKER_RE.test(s) ? s : null
}

// Enlaces a una sub-pestaña: ?open=invest-alertas (el aviso push de una
// alerta de precio) abre Siguiendo › Mi lista con las alertas a la vista.
// El nombre del enlace no cambia: lo usan los avisos ya enviados.
// ?open=invest-mercado (y invest-noticias) abre Mercado › Noticias e índices.
export const OPEN_SUBS = { alertas: { tab: 'siguiendo', follow: 'alertas' }, mercado: { tab: 'siguiendo', follow: MARKET_SUB }, noticias: { tab: 'siguiendo', follow: MARKET_SUB } }
const openName = (open) => /^invest-([a-z]+)$/.exec(String(open || ''))?.[1] ?? null

// ?open=invest-<pestaña> → pestaña, o null.
export function tabFromOpen(open) {
  const m = openName(open)
  if (!m) return null
  return Object.prototype.hasOwnProperty.call(OPEN_SUBS, m) ? OPEN_SUBS[m].tab : normTab(m)
}
// ?open=invest-<sub> → lo pedido en Siguiendo por el enlace ('alertas'), o null.
// bootFollowTab lo traduce a la sub-pestaña de hoy (Mi lista).
export function followFromOpen(open) {
  const m = openName(open)
  return m && Object.prototype.hasOwnProperty.call(OPEN_SUBS, m) ? OPEN_SUBS[m].follow : null
}
export function followFromSearch(search) {
  try { return followFromOpen(new URLSearchParams(search || '').get('open')) } catch { return null }
}
export function tabFromSearch(search) {
  try { return tabFromOpen(new URLSearchParams(search || '').get('open')) } catch { return null }
}

// Pestaña inicial: la de esta entrada del historial → la del enlace (una sola
// vez por carga) → la guardada → Resumen. Los nombres viejos valen.
export function initialTab({ state = null, linkTab = null, saved = null } = {}) {
  return normTab(state?.invTab) || normTab(linkTab) || normTab(saved) || DEFAULT_TAB
}

// Navegación con flechas, Inicio y Fin en la fila de pestañas (patrón APG).
export function tabKeyTarget(key, current, tabs = INVEST_TABS) {
  const i = tabs.indexOf(current)
  const n = tabs.length
  if (key === 'ArrowRight') return tabs[(i + 1) % n]
  if (key === 'ArrowLeft') return tabs[(i - 1 + n) % n]
  if (key === 'Home') return tabs[0]
  if (key === 'End') return tabs[n - 1]
  return null
}

// ── Navegador (no puro) ───────────────────────────────────────────
let linkUsed = false
let memTicker = null
// Destino pedido desde otra pantalla de moyiq (p. ej. "Registrar el aporte"
// en Panorama): se usa una vez, al montar Inversiones.
let queued = null
export function queueInvestTab(tab, sub = null) {
  const tb = normTab(tab)
  queued = tb ? { tab: tb, sub: isPortTab(sub) ? sub : null } : null
  if (tab === MARKET_ALIAS) queueFollowSub(MARKET_SUB)
}

function readHistoryState() {
  try { return typeof history !== 'undefined' ? history.state : null } catch { return null }
}
function mergeHistoryState(patch) {
  try {
    if (typeof history === 'undefined') return
    history.replaceState({ ...(history.state || {}), ...patch }, '')
  } catch { /* historial no disponible: vale solo en memoria */ }
}

const bootSearch = () => bootInitialSearch() ?? (typeof location !== 'undefined' ? location.search : '')

export function bootTab({ search = bootSearch(), storage = null } = {}) {
  if (queued) { const t = queued.tab; queued = queued.sub ? { sub: queued.sub } : null; mergeHistoryState({ invTab: t }); return t }
  const linkTab = linkUsed ? null : tabFromSearch(search)
  const linkFollow = linkUsed ? null : followFromSearch(search)
  linkUsed = true
  // Como cualquier enlace: si esta entrada del historial ya tiene pestaña
  // (recarga, Atrás), manda esa. Si no, el aviso abre Siguiendo › Alertas.
  if (linkFollow && !normTab(readHistoryState()?.invTab)) {
    followQueued = { sub: linkFollow, compare: null, focus: null, newAlert: false }
    mergeHistoryState({ invTab: linkTab })
    return linkTab
  }
  let saved = null
  try { saved = storage?.getItem(TAB_KEY) ?? null } catch { saved = null }
  const state = readHistoryState()
  // La pestaña Mercado de antes (en el historial o guardada): Noticias e índices.
  const raw = normTab(state?.invTab) ? state.invTab : linkTab ? null : saved
  if (raw === MARKET_ALIAS) { queueFollowSub(MARKET_SUB); mergeHistoryState({ invTab: 'siguiendo' }) }
  return initialTab({ state, linkTab, saved })
}

export function rememberTab(tab, storage = null) {
  if (!isTab(tab)) return
  mergeHistoryState({ invTab: tab })
  try { storage?.setItem(TAB_KEY, tab) } catch { /* modo privado: queda en el historial de la pestaña */ }
}

// Sub-pestaña de Portafolio: la pedida desde otra pantalla → la de esta
// entrada del historial → la guardada → Posiciones.
export function bootPortTab({ storage = null } = {}) {
  if (queued?.sub) { const sub = queued.sub; queued = null; return sub }
  const st = readHistoryState()?.invSub
  if (isPortTab(st)) return st
  let saved = null
  try { saved = storage?.getItem(PORT_TAB_KEY) ?? null } catch { saved = null }
  return isPortTab(saved) ? saved : DEFAULT_PORT_TAB
}
export function rememberPortTab(sub, storage = null) {
  if (!isPortTab(sub)) return
  mergeHistoryState({ invSub: sub })
  try { storage?.setItem(PORT_TAB_KEY, sub) } catch { /* modo privado */ }
}

// Sub-pestaña de Siguiendo: la pedida (queueFollow) → la de esta entrada del
// historial → la guardada → Mi lista.
let followQueued = null
export function queueFollow({ sub = null, compare = null } = {}) {
  const list = Array.isArray(compare) ? compare.map(normAssetTicker).filter(Boolean).slice(0, 4) : null
  // La sub-pestaña puede venir con su nombre viejo ('alertas', 'comparar').
  followQueued = { sub: normFollowTab(sub) ? sub : null, compare: list && list.length ? list : null, focus: null, newAlert: false }
  queueInvestTab('siguiendo')
}
// Solo la sub-pestaña de Mercado (sin tocar la pestaña): la toma bootFollowTab
// al montar. La usa el hub al llevar a Noticias e índices desde otra pestaña.
export function queueFollowSub(sub) {
  if (!normFollowTab(sub)) return
  followQueued = { ...(followQueued || { compare: null, focus: null, newAlert: false }), sub }
}
// "Alerta" desde Resumen: Siguiendo › Mi lista con la hoja "Nueva alerta"
// abierta al llegar (sin símbolo: la hoja ofrece tus activos para elegir).
// Se lee una sola vez (takeNewAlert).
export function queueNewAlert() {
  queueFollow({ sub: 'lista' })
  followQueued = { ...followQueued, newAlert: true }
}
export function takeNewAlert() {
  const n = !!followQueued?.newAlert
  if (followQueued) followQueued = { ...followQueued, newAlert: false }
  return n
}
// Planificar › Aportes pedido desde Resumen ("Repartir" el aporte del mes):
// abre esa parte con el monto (también en el ejemplo, donde no se guarda).
// Se lee una sola vez.
let planQueued = null
export function queuePlanAporte(usd = null) {
  const v = Math.round(Number(usd) * 100) / 100
  planQueued = { sub: 'aportes', usd: v > 0 ? v : null }
}
// Fase 3 (uiFlags.investV3): una sección de Planificar pedida desde otra
// pestaña ('objetivos' desde Portafolio, 'calc', 'planes', 'riesgo' desde
// Resumen). Se lee una sola vez
// con takePlanQueue, como el aporte.
export const PLAN_SECTIONS = ['objetivos', 'calc', 'planes', 'aportes', 'oportunidades', 'riesgo']
export function queuePlanSection(sub) {
  planQueued = PLAN_SECTIONS.includes(sub) ? { sub, usd: null } : null
}
// Sub-píldora de Planificar (vista única, 17-dic-2026): Repartir, Objetivos,
// Riesgo o Planes. La de esta entrada del historial → la de esta sesión del
// navegador (sessionStorage, solo el nombre de la píldora) → Repartir. La
// pedida desde otra pantalla manda (Planificar la resuelve con pillOf).
export const PLAN_PILLS = ['repartir', 'objetivos', 'riesgo', 'planes']
export const PLAN_PILL_KEY = 'fos_invest_plan_pill'
const sessionStore = () => { try { return typeof sessionStorage !== 'undefined' ? sessionStorage : null } catch { return null } }
export function savedPlanPill({ storage = sessionStore() } = {}) {
  const st = readHistoryState()?.invPlanPill
  if (PLAN_PILLS.includes(st)) return st
  let saved = null
  try { saved = storage?.getItem(PLAN_PILL_KEY) ?? null } catch { saved = null }
  return PLAN_PILLS.includes(saved) ? saved : null
}
export function rememberPlanPill(pill, { storage = sessionStore() } = {}) {
  if (!PLAN_PILLS.includes(pill)) return
  mergeHistoryState({ invPlanPill: pill })
  try { storage?.setItem(PLAN_PILL_KEY, pill) } catch { /* modo privado: queda en el historial */ }
}
export function takePlanQueue() {
  const q = planQueued
  planQueued = null
  return q
}
// Lo pedido para Comparar (se lee una sola vez).
export function takeQueuedCompare() {
  const c = followQueued?.compare || null
  if (followQueued) followQueued = { ...followQueued, compare: null }
  return c
}
export function bootFollowTab({ storage = null } = {}) {
  if (followQueued?.sub) {
    const want = followQueued.sub
    const sub = normFollowTab(want)
    // 'alertas' (aviso push, Ajustes): Mi lista, con las alertas enfocadas una vez.
    followQueued = { ...followQueued, sub: null, focus: want === 'alertas' ? 'alertas' : null }
    mergeHistoryState({ invFollow: sub })
    return sub
  }
  const st = normFollowTab(readHistoryState()?.invFollow)
  if (st) return st
  let saved = null
  try { saved = storage?.getItem(FOLLOW_TAB_KEY) ?? null } catch { saved = null }
  return normFollowTab(saved) || DEFAULT_FOLLOW_TAB
}
// Lo que hay que mostrar al abrir Mi lista ('alertas' o null), una sola vez.
export function takeFollowFocus() {
  const f = followQueued?.focus || null
  if (followQueued) followQueued = { ...followQueued, focus: null }
  return f
}
export function rememberFollowTab(sub, storage = null) {
  if (!isFollowTab(sub)) return
  mergeHistoryState({ invFollow: sub })
  try { storage?.setItem(FOLLOW_TAB_KEY, sub) } catch { /* modo privado */ }
}

// Destino pedido con la app YA abierta (aviso push tocado, src/utils/swOpen.js):
// deja en cola la pestaña (y la sub-pestaña de Siguiendo) y avisa con
// OPEN_EVENT a Inversiones y Siguiendo si están montadas, que la toman sin
// recargar. Si no lo están, la toman al montar (bootTab / bootFollowTab).
export const OPEN_EVENT = 'fos:invest-open'
export function openInvestLink(open) {
  const tab = tabFromOpen(open)
  if (!tab) return false
  const follow = followFromOpen(open)
  if (follow) queueFollow({ sub: follow })
  else queueInvestTab(tab)
  linkUsed = true // el enlace de arranque ya no manda
  try { window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { tab, follow } })) } catch { /* SSR/test */ }
  return true
}

export function currentAssetTicker() {
  return normAssetTicker(readHistoryState()?.invTicker) || memTicker
}

// Abre la ficha de un ticker. setPage es el `go` de usePageStack: empuja la
// pantalla (o no hace nada si ya estamos en la ficha) y después se anota el
// ticker en esa misma entrada del historial.
// opts.tab: pestaña inicial de la ficha ('mine' desde Portafolio, F3).
export function openAsset(setPage, ticker, { tab = null } = {}) {
  const t = normAssetTicker(ticker)
  if (!t || typeof setPage !== 'function') return false
  memTicker = t
  setPage(ASSET_PAGE)
  // Ticker nuevo: la vista (pestaña y rango) arranca de cero.
  mergeHistoryState({ invTicker: t, invAssetTab: ASSET_VIEW_TABS.includes(tab) ? tab : null, invAssetRange: null })
  try { window.dispatchEvent(new CustomEvent(ASSET_EVENT, { detail: { ticker: t } })) } catch { /* SSR/test */ }
  return true
}

// Vista de la ficha (F3): pestaña y rango en la entrada del historial, así
// Atrás/Adelante vuelve a lo que se estaba mirando. Nada se guarda en el
// dispositivo.
export const ASSET_VIEW_TABS = ['ind', 'fund', 'mine', 'news']
export const ASSET_VIEW_RANGES = ['1M', '3M', '6M', '1A', '3A']
export function assetView(state = readHistoryState()) {
  return {
    tab: ASSET_VIEW_TABS.includes(state?.invAssetTab) ? state.invAssetTab : null,
    range: ASSET_VIEW_RANGES.includes(state?.invAssetRange) ? state.invAssetRange : null,
  }
}
export function rememberAssetView({ tab, range } = {}) {
  const patch = {}
  if (ASSET_VIEW_TABS.includes(tab)) patch.invAssetTab = tab
  if (ASSET_VIEW_RANGES.includes(range)) patch.invAssetRange = range
  if (Object.keys(patch).length) mergeHistoryState(patch)
}

// Solo para pruebas.
export function __resetInvestNav() { linkUsed = false; memTicker = null; queued = null; followQueued = null; planQueued = null }
