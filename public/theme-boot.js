// public/theme-boot.js — pinta el tema ANTES de React (N4, 30-oct-2026).
// Sin esto, con el tema "Sistema" y el teléfono en oscuro se veía un destello
// claro al abrir: el tema real vive en IndexedDB y se aplica recién al
// hidratar. applyTheme() (src/utils/theme.js) guarda la preferencia en
// localStorage 'fos_theme_pref'; acá se lee y se resuelve igual que
// resolveTheme(). Archivo externo del mismo origen: la CSP ('self') lo permite
// sin agregar hashes. Si algo falla, no hace nada (queda el claro de siempre).
(function () {
  try {
    var pref = localStorage.getItem('fos_theme_pref')
    var dark = pref === 'dark' || (pref === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    // Transparencias (Ajustes › Apariencia): preferencia de este dispositivo.
    if (localStorage.getItem('fos_glass') === 'off') document.documentElement.setAttribute('data-glass', 'off')
  } catch (e) { /* sin almacenamiento: tema por defecto */ }
})()

// Pantalla en blanco tras un despliegue (17-dic-2026). La cookie __vdpl de
// Skew Protection quedaba con el despliegue anterior en navegadores sin
// service worker al mando (vista previa, privado, navegadores dentro de otras
// apps): el index-*.js nuevo se pedía atado al despliegue viejo, daba 404 y la
// app no llegaba a arrancar. La cookie ya no se fija (utils/skewCookie.js); acá
// se borra la que haya y, si el script principal igual falla, se recarga una
// vez. Los chunks lazy que falten los recupera vite:preloadError (main.jsx).
// El ; inicial evita que se lea como llamada al resultado del bloque de arriba.
;(function () {
  try {
    // Todas las rutas en que alguna versión pudo dejarla (con y sin barra final).
    var paths = ['/', '/app', '/app/', '/app/assets', '/app/assets/']
    for (var i = 0; i < paths.length; i++) {
      document.cookie = '__vdpl=; path=' + paths[i] + '; max-age=0; secure; samesite=lax'
      document.cookie = '__vdpl=; path=' + paths[i] + '; max-age=0'
    }
  } catch (e) { /* sin cookies: nada que borrar */ }
  try {
    window.addEventListener('error', function (ev) {
      var el = ev && ev.target
      if (!el || el.tagName !== 'SCRIPT' || !/\/app\/assets\//.test(el.src || '')) return
      var KEY = 'fnos_entry_reload_at'
      var last = Number(sessionStorage.getItem(KEY) || 0)
      if (Date.now() - last < 30000) return
      sessionStorage.setItem(KEY, String(Date.now()))
      window.location.reload()
    }, true)
  } catch (e) { /* sin sessionStorage: no se fuerza la recarga */ }
})()
