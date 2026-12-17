// src/components/layout/reducedMotion.js — "Reducir movimiento" también en los
// desplazamientos pedidos desde JS (A-08, revisión integral 17-dic-2026).
//
// El CSS no alcanza: `scroll-behavior` solo manda cuando el código pide
// `behavior: 'auto'`, y varias pantallas piden `behavior: 'smooth'` a mano
// (Planificar, Mercado, Pagos fijos…). installReducedMotionScroll() envuelve
// scrollIntoView / scrollTo / scrollBy una sola vez, al montar la shell, y
// baja 'smooth' a 'auto' mientras el sistema pida menos movimiento. Así cada
// pantalla nueva queda cubierta sin acordarse de consultarlo.

const QUERY = '(prefers-reduced-motion: reduce)'

export function prefersReducedMotion(win = typeof window !== 'undefined' ? window : undefined) {
  try { return !!win?.matchMedia?.(QUERY).matches } catch { return false }
}

// 'smooth' o 'auto' según la preferencia del sistema. Para el código nuevo.
export function scrollBehavior(win) {
  return prefersReducedMotion(win) ? 'auto' : 'smooth'
}

// Opciones de scroll sin el 'smooth' si hay que reducir movimiento. Pura.
export function calmScrollArgs(args, reduce) {
  if (!reduce) return args
  const [first, ...rest] = args
  if (first && typeof first === 'object' && first.behavior === 'smooth') return [{ ...first, behavior: 'auto' }, ...rest]
  return args
}

const PATCHED = Symbol.for('moyiq.reducedMotionScroll')

export function installReducedMotionScroll(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win || win[PATCHED]) return
  win[PATCHED] = true
  const wrap = (owner, name) => {
    const orig = owner?.[name]
    if (typeof orig !== 'function') return
    owner[name] = function calmScroll(...args) {
      return orig.apply(this, calmScrollArgs(args, prefersReducedMotion(win)))
    }
  }
  const El = win.Element?.prototype
  wrap(El, 'scrollIntoView')
  wrap(El, 'scrollTo')
  wrap(El, 'scrollBy')
  wrap(win, 'scrollTo')
  wrap(win, 'scrollBy')
}
