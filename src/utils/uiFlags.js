// src/utils/uiFlags.js — interruptores de diseño del bloque "Ahora" (31-oct-2026).
// Lo que estos cambios sacan de la vista sigue en el código. Poner un valor en
// false devuelve la versión anterior completa; ver docs/retomar-bloque-ahora.md.
export const UI_FLAGS = {
  // Alta rápida de una sola tarea: el resto queda detrás de "Más opciones".
  quickAddCompact: true,
  // Categorías del alta rápida por uso reciente (false: por frecuencia).
  quickAddRecentCats: true,
  // Mantener unos minutos la fecha elegida en el alta rápida.
  quickAddEntryMemory: true,
  // Vista previa en las pantallas vacías.
  emptyPreviews: true,
  // Pestañas que se deslizan según su orden (false: fundido corto).
  tabSlide: true,
  // Entrega 1.5 (18-nov-2026): Inicio con escena a sangre, cifra gigante y
  // ChartLupa. Encendido en producción desde el 19-nov-2026 (OK de Walter);
  // `?ui=inicio-clasico` vuelve al Inicio anterior. Ver inicioLupaOn().
  inicioLupa: true,
  // Gastos que se registran solos, fase 1 (19-nov-2026): alta por URL
  // (?add=gasto&monto=…, el Atajo de Apple Pay), dictado en el "+" y la guía en
  // Ajustes › Registro automático. false lo apaga en producción; demo y
  // desarrollo local lo siguen mostrando. Ver docs/registro-automatico.md.
  registroAutomatico: true,
  // Escena morada detrás del título de TODAS las pantallas (20-nov-2026,
  // pedido de Walter). `?ui=sin-escena` la apaga en la pestaña para comparar.
  pageScene: true,
  // Invest completo dentro de moyiq, fase F0 (20-nov-2026): Inversiones pasa a
  // ser una sección con 5 pestañas (Hoy · Portafolio · Lista · Planificar ·
  // Mercado), ficha del activo y buscador. ENCENDIDO en producción desde el
  // 23-nov-2026 (Walter: publicar todo). `?ui=invest-full`
  // / `?ui=invest-simple` lo fijan en la pestaña. Apagado, Inversiones queda
  // exactamente como antes. Ver investFullOn().
  investFull: true,
  // Inversiones con escena (14-dic-2026, prototipo aprobado por Walter):
  // Resumen abre con la escena del Inicio (valor, veredicto, gráfico montaña
  // con lupa y 4 acciones), 4 pestañas (Mercado en una línea de Resumen) y
  // "Vista completa" en Ajustes › Inversiones. Encendido para todos el
  // 14-dic-2026 (OK de Walter). `?ui=invest-clasico` vuelve a la versión
  // anterior en la pestaña; `?ui=invest-escena` la fuerza. Ver investSceneOn().
  investScene: true,
  // Inversiones, fase 3 (16-dic-2026, pedido de Walter: "haz la fase 3"):
  // Planificar sin sub-pestañas ("Repartir un monto" con "Escalonar"),
  // Objetivos dentro de Planificar y guardados en la cuenta, Dividendos en un
  // solo lugar, una sola hoja de operación (ficha y Portafolio), próximos
  // resultados de lo que sigues en Mi lista y "Vista completa" solo en Ajustes.
  // Encendido para todos el 16-dic-2026 (OK de Walter tras probarlo en el demo).
  // `?ui=invest-v2` vuelve a la versión anterior en la pestaña. Ver investV3On().
  investV3: true,
}

export function registroAutomaticoOn({ isDemo = false, isDev = false } = {}) {
  return isDemo || isDev || UI_FLAGS.registroAutomatico === true
}
// Contexto del navegador (no puro): demo por ?demo=true, desarrollo por Vite.
export function registroAutomaticoHere() {
  const isDemo = typeof window !== 'undefined' && /[?&]demo=true\b/.test(window.location.search)
  let isDev = false
  try { isDev = !!import.meta.env?.DEV } catch { isDev = false }
  return registroAutomaticoOn({ isDemo, isDev })
}

// ¿Se ve el Inicio nuevo? Orden: parámetro de revisión (`?ui=inicio-lupa`
// lo enciende, `?ui=inicio-clasico` lo apaga; queda guardado en la pestaña
// para que sobreviva a la navegación) → demo → desarrollo local → UI_FLAGS.
export const INICIO_LUPA_KEY = 'fos_ui_inicio_lupa'
export function inicioLupaOn({ isDemo = false, isDev = false, search = '', session = null } = {}) {
  const ui = new URLSearchParams(search || '').get('ui')
  if (ui === 'inicio-lupa' || ui === 'inicio-clasico') {
    try { session?.setItem(INICIO_LUPA_KEY, ui === 'inicio-lupa' ? '1' : '0') } catch { /* modo privado: vale solo para esta carga */ }
    return ui === 'inicio-lupa'
  }
  let saved = null
  try { saved = session?.getItem(INICIO_LUPA_KEY) ?? null } catch { saved = null }
  if (saved === '1' || saved === '0') return saved === '1'
  if (isDemo || isDev) return true
  return UI_FLAGS.inicioLupa
}

// ¿Cada pantalla abre con la escena morada? `?ui=sin-escena` / `?ui=escena`
// lo fija en la pestaña (sessionStorage), igual que el Inicio.
export const PAGE_SCENE_KEY = 'fos_ui_page_scene'
export function pageSceneOn({ search = '', session = null } = {}) {
  const ui = new URLSearchParams(search || '').get('ui')
  if (ui === 'escena' || ui === 'sin-escena') {
    try { session?.setItem(PAGE_SCENE_KEY, ui === 'escena' ? '1' : '0') } catch { /* modo privado */ }
    return ui === 'escena'
  }
  let saved = null
  try { saved = session?.getItem(PAGE_SCENE_KEY) ?? null } catch { saved = null }
  if (saved === '1' || saved === '0') return saved === '1'
  return UI_FLAGS.pageScene === true
}
export function pageSceneHere() {
  let session = null
  try { session = typeof sessionStorage !== 'undefined' ? sessionStorage : null } catch { session = null }
  return pageSceneOn({ search: typeof location !== 'undefined' ? location.search : '', session })
}

// ¿Inversiones completo (F0+)? Mismo orden que inicioLupaOn: parámetro de
// revisión guardado en la pestaña → demo → desarrollo local → UI_FLAGS.
export const INVEST_FULL_KEY = 'fos_ui_invest_full'
export function investFullOn({ isDemo = false, isDev = false, search = '', session = null } = {}) {
  const ui = new URLSearchParams(search || '').get('ui')
  if (ui === 'invest-full' || ui === 'invest-simple') {
    try { session?.setItem(INVEST_FULL_KEY, ui === 'invest-full' ? '1' : '0') } catch { /* modo privado: vale solo para esta carga */ }
    return ui === 'invest-full'
  }
  let saved = null
  try { saved = session?.getItem(INVEST_FULL_KEY) ?? null } catch { saved = null }
  if (saved === '1' || saved === '0') return saved === '1'
  if (isDemo || isDev) return true
  return UI_FLAGS.investFull === true
}
export function investFullHere() {
  let session = null
  try { session = typeof sessionStorage !== 'undefined' ? sessionStorage : null } catch { session = null }
  const search = typeof location !== 'undefined' ? location.search : ''
  let isDev = false
  try { isDev = !!import.meta.env?.DEV } catch { isDev = false }
  return investFullOn({ isDemo: /[?&]demo=true\b/.test(search), isDev, search, session })
}

// ¿Inversiones con escena? Mismo orden que investFullOn.
export const INVEST_SCENE_KEY = 'fos_ui_invest_scene'
export function investSceneOn({ isDemo = false, isDev = false, search = '', session = null } = {}) {
  const ui = new URLSearchParams(search || '').get('ui')
  if (ui === 'invest-escena' || ui === 'invest-clasico') {
    try { session?.setItem(INVEST_SCENE_KEY, ui === 'invest-escena' ? '1' : '0') } catch { /* modo privado: vale solo para esta carga */ }
    return ui === 'invest-escena'
  }
  let saved = null
  try { saved = session?.getItem(INVEST_SCENE_KEY) ?? null } catch { saved = null }
  if (saved === '1' || saved === '0') return saved === '1'
  if (isDemo || isDev) return true
  return UI_FLAGS.investScene === true
}

export function investSceneHere() {
  let session = null
  try { session = typeof sessionStorage !== 'undefined' ? sessionStorage : null } catch { session = null }
  const search = typeof location !== 'undefined' ? location.search : ''
  let isDev = false
  try { isDev = !!import.meta.env?.DEV } catch { isDev = false }
  return investSceneOn({ isDemo: /[?&]demo=true\b/.test(search), isDev, search, session })
}

// ¿Inversiones fase 3? Mismo orden que investSceneOn.
export const INVEST_V3_KEY = 'fos_ui_invest_v3'
export function investV3On({ isDemo = false, isDev = false, search = '', session = null } = {}) {
  const ui = new URLSearchParams(search || '').get('ui')
  if (ui === 'invest-v3' || ui === 'invest-v2') {
    try { session?.setItem(INVEST_V3_KEY, ui === 'invest-v3' ? '1' : '0') } catch { /* modo privado: vale solo para esta carga */ }
    return ui === 'invest-v3'
  }
  let saved = null
  try { saved = session?.getItem(INVEST_V3_KEY) ?? null } catch { saved = null }
  if (saved === '1' || saved === '0') return saved === '1'
  if (isDemo || isDev) return true
  return UI_FLAGS.investV3 === true
}
export function investV3Here() {
  let session = null
  try { session = typeof sessionStorage !== 'undefined' ? sessionStorage : null } catch { session = null }
  const search = typeof location !== 'undefined' ? location.search : ''
  let isDev = false
  try { isDev = !!import.meta.env?.DEV } catch { isDev = false }
  return investV3On({ isDemo: /[?&]demo=true\b/.test(search), isDev, search, session })
}
