// src/components/layout/pageStack.js — navegación "empujada" en móvil (R14).
// Lógica pura (sin DOM ni React) para que sea testeable en environment: node.
//
// Modelo: las 3 raíces del TabBar (Inicio · Movimientos · Más, Inicio v2 del
// 24-nov-2026) son pestañas;
// todo lo demás es una pantalla "empujada" encima de su raíz, con "‹ Atrás"
// en la barra superior y SIN la barra inferior. Las rutas no cambian: siguen
// siendo los mismos ids de página de siempre (navConfig.js, App.jsx). El
// historial del navegador guarda { fosPage, fosDepth, fosFrom } en
// history.state con la MISMA URL (no se agregan rutas nuevas ni se toca
// ?demo=true), así el botón atrás del navegador, el de Android y el gesto de
// iOS vuelven a la pantalla anterior.
import { TAB_IDS, activeTabFor, resolvePage } from './navConfig.js'

// Una página que recibe un alias estando ya abierta (p. ej. setPage
// ('subscriptions') con Pagos fijos en pantalla) se entera por este evento:
// { detail: lo que se sumó a history.state }.
export const PAGE_STATE_EVENT = 'fos:page-state'

// Páginas secundarias que SÍ conservan el "+": son sobre registrar movimientos.
// (Ingresos es la lista de ingresos del mes; el "+" abre el registro rápido.)
export const FAB_SECONDARY_PAGES = new Set(['income'])

// Una página con subpantallas propias (Ajustes) avisa a Shell con este evento
// { label: clave i18n | null } para que el "‹" de la barra vuelva a su raíz.
export const SUB_BACK_EVENT = 'fos:sub-back'
export function announceSubBack(label) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SUB_BACK_EVENT, { detail: { label: label || null } }))
}

export function isRootPage(page) {
  return !page || TAB_IDS.includes(page)
}

// Raíz a la que "pertenece" una página (la pestaña que se enciende, R04).
export function parentRoot(page) {
  return activeTabFor(page)
}

// Qué "chrome" lleva cada página en móvil. En escritorio el sidebar manda y
// la barra/“+” no existen (CSS), así que esto solo cambia el móvil.
export function chromeFor(page) {
  const root = isRootPage(page)
  return {
    root,
    tabBar: root,
    back: !root,
    fab: root || FAB_SECONDARY_PAGES.has(page),
    parent: root ? null : parentRoot(page),
  }
}

// Tocar una pestaña (causa 11): si ya estás en esa raíz, sube al inicio; si no, va.
export function tabPress(page, id) {
  return page === id ? 'top' : 'go'
}

// Cómo registrar en el historial una navegación de `from` a `to`:
// - 'none'    misma página (no se apila nada)
// - 'replace' cambio de pestaña entre raíces (las pestañas no se apilan, como
//             en una app nativa: atrás desde Menú no vuelve a Movimientos)
// - 'push'    todo lo demás (abrir una pantalla, o ir a una raíz desde una
//             pantalla empujada, p. ej. el sidebar de escritorio)
export function navAction(from, to) {
  if (!to || from === to) return 'none'
  if (isRootPage(from) && isRootPage(to)) return 'replace'
  return 'push'
}

// Entradas iniciales del historial al abrir la app. Si se abre directo en una
// pantalla secundaria (página restaurada de localStorage), se siembra su raíz
// debajo para que "atrás" vuelva a la raíz en vez de salir de la app.
// Un alias (navConfig.js, PAGE_ALIASES) se resuelve a su página real y su
// estado (la pestaña) va en la entrada de arriba.
export function bootEntries(page) {
  const { page: p, state } = resolvePage(page)
  const extra = state || {}
  if (isRootPage(p)) return [{ fosPage: p || TAB_IDS[0], fosDepth: 0, ...extra }]
  const parent = parentRoot(p)
  return [
    { fosPage: parent, fosDepth: 0 },
    { fosPage: p, fosDepth: 1, fosFrom: parent, ...extra },
  ]
}

// Una entrada del historial con un id que hoy es alias (entradas de antes del
// cambio, o el atajo de pruebas pushState({ fosPage: 'subscriptions' })): la
// misma entrada con la página real y su estado. Sin alias, la misma entrada.
export function resolveEntry(state) {
  if (!isStackState(state)) return state
  const { page, state: extra } = resolvePage(state.fosPage)
  return extra || page !== state.fosPage ? { ...state, ...(extra || {}), fosPage: page } : state
}

// ¿Hay que avisar a la página abierta (PAGE_STATE_EVENT) que cambió el estado
// de su entrada? Pasa al volver/avanzar (o al recargar sobre un alias) entre
// dos entradas de la MISMA página: React no la remonta, así que Pagos fijos no
// vería que la entrada pide la pestaña Suscripciones (alias 'subscriptions',
// M4 de la ronda 3). `st` = la entrada ya resuelta (resolveEntry).
export function needsPageStateEvent(st, currentPage) {
  return isStackState(st) && st.fosPage === currentPage
}

// Qué hace "‹ Atrás": si hay una entrada propia debajo, history.back() (así
// queda igual que el botón del navegador); si no (estado perdido), reemplaza
// por la raíz de la página.
export function backAction(state, page) {
  const depth = Number(state?.fosDepth) || 0
  if (state?.fosPage === page && depth > 0) return { type: 'history' }
  return { type: 'replace', page: parentRoot(page) }
}

// Destino visible del botón atrás: de dónde se vino, o la raíz si no se sabe.
export function backTarget(state, page) {
  if (isRootPage(page)) return null
  const from = state?.fosPage === page ? state?.fosFrom : null
  return from && from !== page ? from : parentRoot(page)
}

// Una entrada de history.state es nuestra si trae fosPage string.
export function isStackState(state) {
  return !!state && typeof state.fosPage === 'string' && state.fosPage.length > 0
}

// Botón atrás de Android (AND-4), cuando no hay ninguna hoja abierta:
// - 'history'  hay una entrada propia debajo (pantalla empujada o subpantalla
//              de Ajustes, que guarda fos…Sub): history.back(), igual que "‹".
// - 'parent'   pantalla secundaria sin entrada debajo: a su raíz.
// - 'home'     pestaña que no es Inicio: a Inicio (las pestañas no se apilan).
// - 'root'     Inicio: la app va al fondo (nunca vuelve a la pantalla de acceso
//              ni sale del demo).
export function nativeBackAction(state, page) {
  const own = isStackState(state) && state.fosPage === page
  const depth = own ? Number(state.fosDepth) || 0 : 0
  const sub = own && Object.keys(state).some(k => /^fos\w*Sub$/.test(k) && state[k])
  if (sub || depth > 0) return 'history'
  if (!isRootPage(page)) return 'parent'
  if ((page || TAB_IDS[0]) !== TAB_IDS[0]) return 'home'
  return 'root'
}
