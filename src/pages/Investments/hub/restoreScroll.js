// src/pages/Investments/hub/restoreScroll.js — volver a la lista donde se la
// dejó (17-dic-2026). Al abrir la ficha de un activo, usePageStack guarda el
// scroll en la entrada de Inversiones (fosScroll) y al volver con Atrás (botón
// "‹ Inversiones", botón atrás de Android o gesto de iOS) intenta restaurarlo;
// pero Portafolio y Resumen cargan sus datos después de montar y la página
// todavía no tiene alto: el intento de usePageStack queda en 0. Este ayudante
// espera a que el contenido crezca (ResizeObserver) hasta llegar al punto
// guardado, por un tiempo corto, y se rinde si la persona ya empezó a moverse.

export const RESTORE_WINDOW_MS = 4000
const POLL_MS = 120

/** El scroll guardado en la entrada actual del historial (0 si no hay). */
export function savedScroll(state) {
  const n = Number(state?.fosScroll)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** ¿El contenedor ya tiene alto para llegar a `top`? */
export function canReach({ scrollHeight, clientHeight }, top) {
  return scrollHeight - clientHeight >= top - 2
}

/**
 * Restaura `top` en `root` cuando se pueda. Devuelve la función que cancela.
 * `watch` es el nodo que crece al cargar (la pantalla de Inversiones).
 */
export function restoreWhenReady({ root, watch, top, win = typeof window !== 'undefined' ? window : null, ms = RESTORE_WINDOW_MS }) {
  if (!root || !(top > 0)) return () => {}
  let done = false
  let ro = null
  let timer = null
  let poll = null
  const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown']
  const stop = () => {
    if (done) return
    done = true
    ro?.disconnect()
    if (timer) clearTimeout(timer)
    if (poll) clearInterval(poll)
    for (const e of evs) root.removeEventListener(e, stop)
  }
  const tick = () => {
    if (done) return
    if (canReach(root, top)) { root.scrollTop = top; stop() }
  }
  for (const e of evs) root.addEventListener(e, stop, { passive: true })
  if (win && typeof win.ResizeObserver === 'function' && watch) {
    ro = new win.ResizeObserver(tick)
    ro.observe(watch)
  }
  // Además, un sondeo corto: ResizeObserver (y requestAnimationFrame) no
  // corren mientras la página no se pinta (pestaña en segundo plano, vista
  // web recién vuelta a primer plano).
  poll = setInterval(tick, POLL_MS)
  timer = setTimeout(stop, ms)
  tick()
  return stop
}
