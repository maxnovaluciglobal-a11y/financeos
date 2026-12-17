// src/main.jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { logRejection } from './utils/errorLog.js'
import './styles/globals.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { installGlobalErrorLog } from './utils/errorLog.js'
import { detectLanguage } from './i18n/translate.js'
import { captureSignupHint, readSignupHint } from './utils/signupHint.js'
import { loadLang } from './i18n/langCache.js'
import { installWebAnalytics } from './utils/webAnalytics.js'
import { watchServiceWorkerUpdates } from './core/swUpdate.js'
import { installVpDiag } from './core/vpDiag.js'
import { skewCookieStrings, clearSkewCookieStrings } from './utils/skewCookie.js'
import { installViewportFit } from './core/viewportFit.js'
import { isNativeApp } from './native/platform.js'
import { installTextScale } from './native/textScale.js'
import { captureIntake } from './utils/autoEntry.js'

// Skew Protection (C-49): fija este deploy SOLO para los chunks lazy de
// /app/assets (cookie técnica de Vercel, sin seguimiento). Vacío en local.
// Con path=/app también se fijaban el HTML y sw.js y el usuario quedaba en la
// versión anterior toda la sesión: ver utils/skewCookie.js.
/* global __VERCEL_DPL__ */
// Con un SW al mando (o cuando toma el mando) la cookie se borra: los chunks
// salen de su precache y la cookie ataba la actualización del SW al despliegue
// viejo (ver utils/skewCookie.js).
try {
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : null
  const dpl = typeof __VERCEL_DPL__ === 'string' ? __VERCEL_DPL__ : ''
  for (const c of skewCookieStrings(dpl)) document.cookie = c
  if (dpl) sw?.addEventListener?.('controllerchange', () => { for (const c of clearSkewCookieStrings()) document.cookie = c })
} catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }

// Alto real de pantalla en la app instalada de iOS antes del primer pintado
// (barra inferior pegada al borde, ver core/viewportFit.js).
installViewportFit()
try { installVpDiag() } catch { /* diagnóstico opcional */ }
installGlobalErrorLog()
installWebAnalytics()

// Alta por URL (?add=gasto&monto=…, el Atajo de Apple Pay): se guarda en la
// pestaña hasta que la app esté lista y se limpia la URL antes del primer
// render (recargar o compartir no la repite). Nunca se guarda sola: abre el
// alta rápida para confirmar. Ver utils/autoEntry.js.
try { captureIntake({ location: window.location, history: window.history, storage: window.sessionStorage }) } catch { /* sin almacenamiento: se ignora el alta */ }
// "Compartir a moyiq" (P4): /app/share?text=… (share_target de la PWA en
// Android, o la app de Android con moyiq://share). Mismo camino: se guarda en la
// pestaña, la URL vuelve a /app/ y el "+" se abre con el texto interpretado en
// el dispositivo. Ver utils/shareIntake.js.
// El módulo solo se descarga al llegar por /app/share (fuera del JS inicial):
// hasta que lo guarda y limpia la URL, la app no se pinta.
const sharing = /^\/app\/share\/?$/.test(window.location.pathname)
const shareReady = sharing
  ? import('./utils/shareIntake.js')
    .then(m => m.captureShare({ location: window.location, history: window.history, storage: window.sessionStorage }))
    .catch(logRejection('share-intake')) // sin almacenamiento: se ignora lo compartido y se pinta igual
  : Promise.resolve()

// index.html trae lang="es" fijo; hasta que AppContext/DemoContext lean los
// ajustes, el primer pintado usa el idioma del navegador (mismo criterio que el
// primer arranque). Después lo actualiza rehydrate()/updateSettings().
// V4: el diccionario de ese idioma se pide ya, junto con el resto del arranque,
// para que el primer pintado no tenga que esperarlo (no-op en español).
// 0.1 (18-dic-2026): el «Empezar» del demo trae ?lang=&cur=&country= y manda sobre
// el navegador (utils/signupHint.js; el demo no se toca: ?demo=true usa su propio idioma).
try {
  const hint = window.location.search.includes('demo=true') ? null : (captureSignupHint(window.location.search) || readSignupHint())
  const lang = hint?.language || detectLanguage()
  document.documentElement.lang = lang
  loadLang(lang)
} catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }

// REVERTIDO 2026-08-27: se probó Object.freeze(Object.prototype) acá como mitigación
// de la vulnerabilidad de prototype pollution de xlsx@0.18.5 (GHSA-4r6h-8v6p-xvw6).
// Rompió en producción: Recharts (usado por CategoryDonut y otros charts) SÍ escribe
// sobre Object.prototype en su propio código interno, y con el prototype congelado
// tira "Cannot assign to read only property 'constructor'" — el Dashboard entero caía
// al ErrorBoundary. Verificado en vivo en el demo antes de revertir.
// RESUELTO DE VERDAD 2026-08-29: xlsx reemplazado por exceljs en
// src/pages/Import/fileParser.js (sin ese CVE), con tests nuevos que cubren el
// parseo real (header en fila arbitraria, fechas, filas vacías) — ver memoria.

// ── Recuperación automática de pantalla en blanco tras un deploy ────────────
// Si un chunk lazy falla al cargar (la versión desplegada cambió y el archivo
// con hash viejo ya no existe), recargamos la página UNA vez para tomar la
// versión nueva — sin esto el usuario ve una pantalla vacía hasta refrescar.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    const KEY = 'fnos_chunk_reload_at'
    const last = Number(sessionStorage.getItem(KEY) || 0)
    if (Date.now() - last < 15000) return // evita bucles de recarga
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { /* sin sessionStorage: se recarga igual, una vez */ }
  window.location.reload()
})

// Tamaño de letra del sistema en iOS (A-03): antes de la primera pintura. En la
// web y en Android no hace nada (ver native/textScale.js).
try { installTextScale(window) } catch { /* sigue con la letra del navegador */ }

const renderApp = () => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
)
// shareReady nunca rechaza (su .catch arriba): siempre se pinta.
if (sharing) shareReady.then(renderApp).catch(logRejection('share-render'))
else renderApp()

// App nativa (Capacitor): barras del sistema, hápticos, splash, enlaces y
// botón atrás. Se descarga solo dentro de la app (native/bridge.js).
if (isNativeApp()) {
  import('./native/bridge.js').then(m => m.installNative()).catch(console.error)
}

// Register service worker for PWA (only in production). En la app nativa no:
// los archivos ya vienen dentro del paquete y se actualizan con la tienda.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeApp()) {
  window.addEventListener('load', () => {
    // H14 (ola A11): aviso de versión nueva cuando el SW nuevo toma control.
    watchServiceWorkerUpdates(navigator.serviceWorker)
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' })
      .then(reg => {
        // Buscar versión nueva al volver a la app (pestaña visible de nuevo)
        document.addEventListener('visibilitychange', () => {
          // eslint-disable-next-line no-restricted-syntax -- chequeo de versión nueva del SW: sin red falla y se reintenta al volver a la pestaña
          if (document.visibilityState === 'visible') reg.update().catch(() => {})
        })
      })
      .catch(console.error)
  })
}
