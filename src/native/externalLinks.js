// src/native/externalLinks.js — enlaces externos dentro de la app nativa (A-04).
//
// En la app de las tiendas, un <a target="_blank"> o un window.open() a otro
// dominio (noticias, Yahoo, TradingView, CoinGecko, páginas legales, portal de
// Stripe) abría Safari o el navegador de Android y la persona quedaba fuera de
// moyiq sin forma de volver. Acá se abren con @capacitor/browser
// (SFSafariViewController en iOS, Custom Tabs en Android), que trae su botón
// "Listo" / cerrar y deja la app debajo.
//
// Lo instala bridge.js, que main.jsx solo descarga si isNativeApp(): en la web
// este archivo no se carga y los enlaces siguen como siempre. Si el plugin no
// está registrado en el binario (versión vieja de la app), tampoco se toca nada.
//
// Un solo manejador delegado de clics en `window` (fase de burbujeo, para
// respetar a quien ya hizo preventDefault en React) y un envoltorio de
// window.open: así no hay que cambiar los ~30 enlaces uno por uno.

const HTTP = /^https?:$/i

/** URL absoluta http(s) de `href` resuelta contra la página, o null. */
export function resolveHttpUrl(href, base) {
  if (!href) return null
  try {
    const u = new URL(String(href), base)
    return HTTP.test(u.protocol) ? u.href : null
  } catch { return null }
}

/**
 * ¿Este enlace sale de la app? Devuelve la URL a abrir en el navegador interno,
 * o null si hay que dejar el comportamiento normal (rutas propias, mailto:,
 * tel:, blob: de descargas, enlaces con `download`).
 */
export function externalUrlFor(anchor, win) {
  if (!anchor || typeof anchor.getAttribute !== 'function') return null
  if (anchor.hasAttribute?.('download')) return null
  if (anchor.dataset?.inApp === 'off') return null
  const raw = anchor.getAttribute('href') ?? anchor.getAttribute('xlink:href')
  const loc = win?.location
  const url = resolveHttpUrl(raw, loc?.href)
  if (!url) return null
  const sameOrigin = (() => { try { return new URL(url).origin === loc?.origin } catch { return false } })()
  const target = String(anchor.getAttribute('target') || '').toLowerCase()
  const blank = target !== '' && target !== '_self' && target !== '_top' && target !== '_parent'
  // Mismo origen sin _blank: es una ruta de la app, la maneja la vista web.
  if (sameOrigin && !blank) return null
  return url
}

/** Clic "simple": botón principal, sin teclas que pidan otra pestaña o descarga. */
export function isPlainClick(e) {
  if (!e || e.defaultPrevented) return false
  if (typeof e.button === 'number' && e.button !== 0) return false
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
}

function closestAnchor(target) {
  try { return target?.closest?.('a[href], area[href]') || null } catch { return null }
}

/**
 * Abre `url` en el navegador interno. Si el plugin falla, recurre a `fallback`
 * (el window.open original) para que el enlace nunca quede muerto.
 */
export async function openInApp(browser, url, fallback) {
  try {
    await browser.open({ url, presentationStyle: 'popover' })
    return true
  } catch {
    try { fallback?.(url) } catch { /* sin salida: el clic no hace nada */ }
    return false
  }
}

/**
 * Instala el manejador de clics y el envoltorio de window.open.
 * `getBrowser()` devuelve el plugin Browser (o null si no está disponible).
 * Devuelve una función para desinstalar (tests).
 */
export function installExternalLinks(win, getBrowser) {
  const browser = getBrowser?.()
  if (!win || !browser || typeof browser.open !== 'function') return () => {}

  const original = typeof win.open === 'function' ? win.open : null
  const nativeOpen = original ? (...args) => original.apply(win, args) : null
  const fallback = (url) => nativeOpen?.(url, '_blank', 'noopener,noreferrer')

  const onClick = (e) => {
    if (!isPlainClick(e)) return
    const a = closestAnchor(e.target)
    const url = externalUrlFor(a, win)
    if (!url) return
    e.preventDefault()
    openInApp(browser, url, fallback)
  }
  win.addEventListener('click', onClick)

  // window.open(url, '_blank') de botones (PlanScreen: portal de Stripe).
  if (nativeOpen) {
    win.open = function open(url, target, features) {
      const abs = resolveHttpUrl(url, win.location?.href)
      const t = String(target || '_blank').toLowerCase()
      const sameOrigin = abs && (() => { try { return new URL(abs).origin === win.location?.origin } catch { return false } })()
      if (abs && !(sameOrigin && (t === '_self' || t === '_top' || t === '_parent'))) {
        openInApp(browser, abs, fallback)
        return null // como con 'noopener': no hay ventana a la que hablarle
      }
      return nativeOpen(url, target, features)
    }
  }

  return () => {
    win.removeEventListener('click', onClick)
    if (original) win.open = original
  }
}
