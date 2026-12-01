// src/hooks/usePageStack.js — historial para la navegación "empujada" (R14).
// Envuelve el setPage de siempre (App.jsx / DemoShell.jsx): las páginas siguen
// llamando setPage('goals') igual que antes, pero ahora cada pantalla
// secundaria queda en el historial del navegador (misma URL, el id viaja en
// history.state), así funcionan el "‹" de la barra superior, el botón atrás
// del navegador/Android y el gesto de iOS. La lógica de qué apilar vive pura
// en components/layout/pageStack.js (con tests).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { navAction, bootEntries, backAction, backTarget, isStackState, isRootPage, nativeBackAction, resolveEntry, needsPageStateEvent, PAGE_STATE_EVENT } from '../components/layout/pageStack.js'
import { TAB_IDS, resolvePage } from '../components/layout/navConfig.js'
import { setBackNavigator } from '../native/backStack.js'
import { runViewTransition } from '../components/layout/viewTransition.js'
import { tabMotion } from '../components/layout/navConfig.js'
import { UI_FLAGS } from '../utils/uiFlags.js'

// Avisa a la página abierta que cambió el estado de su entrada (la pestaña).
function emitPageState(detail) {
  try { window.dispatchEvent(new CustomEvent(PAGE_STATE_EVENT, { detail })) } catch { /* sin window */ }
}

// Contenedor que scrollea (main del Shell). Se guarda su scroll por entrada
// para que volver no te deje arriba de todo.
const SCROLL_ROOT = '[data-scroll-root]'
const scrollRoot = () => (typeof document !== 'undefined' ? document.querySelector(SCROLL_ROOT) : null)

function setNavDir(dir) {
  try { document.documentElement.dataset.navDir = dir } catch { /* SSR/test */ }
}

// Restaura el scroll cuando la página (lazy) ya tiene alto suficiente.
function restoreScroll(top) {
  const el0 = scrollRoot()
  if (!top) { if (el0) el0.scrollTop = 0; return }
  // Primero sin esperar (la pestaña suele estar ya cargada): así la transición
  // captura la pantalla en su lugar. Si es lazy, se reintenta cuando tenga alto.
  if (el0) el0.scrollTop = top
  let tries = 0
  const tick = () => {
    const el = scrollRoot()
    if (el && el.scrollHeight - el.clientHeight >= top - 2) { el.scrollTop = top; return }
    if (++tries < 40) requestAnimationFrame(tick)
    else if (el) el.scrollTop = top
  }
  if (!el0 || el0.scrollHeight - el0.clientHeight < top - 2) requestAnimationFrame(tick)
}

export function usePageStack(page, setPageState) {
  const pageRef = useRef(page)
  pageRef.current = page
  const booted = useRef(false)
  const inAppBack = useRef(false)
  // Scroll por pestaña (causa 10): cada raíz vuelve donde se la dejó.
  const tabScroll = useRef({})
  const pendingScroll = useRef(null)
  // Lo que necesita la barra superior: a dónde vuelve "‹".
  const [stackState, setStackState] = useState(() => (typeof history !== 'undefined' ? history.state : null))

  useEffect(() => {
    if (typeof window === 'undefined' || booted.current) return
    booted.current = true
    const raw = history.state
    if (isStackState(raw)) {
      // Recarga: el navegador conserva history.state de la entrada actual.
      // Un id que hoy es alias ('subscriptions') se reescribe a su página real.
      const cur = resolveEntry(raw)
      if (cur !== raw) history.replaceState(cur, '')
      if (cur.fosPage !== pageRef.current) setPageState(cur.fosPage)
      else if (cur !== raw && needsPageStateEvent(cur, pageRef.current)) emitPageState(cur)
      setStackState(cur)
    } else {
      const entries = bootEntries(pageRef.current)
      const base = raw && typeof raw === 'object' ? raw : {}
      history.replaceState({ ...base, ...entries[0] }, '')
      for (const e of entries.slice(1)) history.pushState(e, '')
      const real = entries[entries.length - 1].fosPage
      if (real !== pageRef.current) setPageState(real)
      setStackState(history.state)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Separado del arranque: en StrictMode (dev) el efecto se monta, desmonta y
  // vuelve a montar; el listener tiene que volver a engancharse siempre.
  useEffect(() => {
    if (typeof window === 'undefined') return
    function onPop(e) {
      if (!isStackState(e.state)) return
      const st = resolveEntry(e.state)
      if (st !== e.state) history.replaceState(st, '')
      const fromButton = inAppBack.current
      inAppBack.current = false
      // Misma página (p. ej. Pagos fijos → alias Suscripciones): no se
      // remonta, así que se le avisa para que lea su pestaña de la entrada.
      const same = needsPageStateEvent(st, pageRef.current)
      const apply = () => { setPageState(st.fosPage); setStackState(st); if (same) emitPageState(st) }
      setNavDir('pop')
      // El gesto del navegador ya anima; el "‹" propio usa la transición.
      pendingScroll.current = Number(st.fosScroll) || 0
      if (fromButton) runViewTransition(apply)
      else apply()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // setPage "con historial". Mismo contrato que antes: setPage(id).
  // Un alias (setPage('subscriptions')) abre su página real con su estado
  // (la pestaña); si esa página ya está abierta, solo cambia el estado y avisa.
  const go = useCallback((raw) => {
    const from = pageRef.current
    const { page: to, state: extra } = resolvePage(raw)
    const act = navAction(from, to)
    if (act === 'none') {
      if (extra) {
        history.replaceState({ ...(history.state || {}), ...extra }, '')
        setStackState(history.state)
        emitPageState(extra)
      }
      return
    }
    const cur = isStackState(history.state) ? history.state : { fosPage: from, fosDepth: 0 }
    const depth = Number(cur.fosDepth) || 0
    const el = scrollRoot()
    if (isRootPage(from) && el) tabScroll.current[from] = el.scrollTop
    if (act === 'push') {
      history.replaceState({ ...cur, fosScroll: el ? el.scrollTop : 0 }, '')
      history.pushState({ fosPage: to, fosDepth: depth + 1, fosFrom: from, ...(extra || {}) }, '')
      setNavDir('push')
    } else {
      history.replaceState({ fosPage: to, fosDepth: depth, ...(extra || {}) }, '')
      setNavDir(tabMotion(from, to, UI_FLAGS.tabSlide))
    }
    setStackState(history.state)
    // Una pantalla nueva arranca arriba; una pestaña, donde se la dejó.
    pendingScroll.current = isRootPage(to) ? (tabScroll.current[to] || 0) : 0
    setPageState(to)
  }, [setPageState])

  // Después de pintar la página nueva y antes de que se vea (ni la transición
  // ni la persona alcanzan a ver el salto).
  useLayoutEffect(() => {
    if (pendingScroll.current == null) return
    const top = pendingScroll.current
    pendingScroll.current = null
    restoreScroll(top)
  }, [page])

  const back = useCallback(() => {
    const a = backAction(history.state, pageRef.current)
    if (a.type === 'history') {
      inAppBack.current = true
      history.back()
      return
    }
    history.replaceState({ fosPage: a.page, fosDepth: 0 }, '')
    setNavDir('pop')
    runViewTransition(() => { setStackState(history.state); setPageState(a.page) })
  }, [setPageState])

  // Botón atrás de Android (bridge.js → native/backStack.js), después de cerrar
  // hojas y menús: vuelve de pantalla, o de pestaña a Inicio; en Inicio avisa
  // que no hay a dónde volver y la app va al fondo (AND-4).
  useEffect(() => setBackNavigator(() => {
    const a = nativeBackAction(history.state, pageRef.current)
    if (a === 'history') { inAppBack.current = true; history.back(); return true }
    if (a === 'parent') { back(); return true }
    if (a === 'home') { go(TAB_IDS[0]); return true }
    return false
  }), [back, go])

  return { go, back, backTo: backTarget(stackState, page) }
}
