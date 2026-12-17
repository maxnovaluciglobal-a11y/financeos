// src/native/textScale.js — tamaño de letra del sistema (A-03, revisión integral 17-dic-2026).
//
// Decisión de Walter: la letra sigue el tamaño que la persona eligió en el
// teléfono, igual en toda la app y sin ajuste propio.
//
//   Web      nada que hacer: globals.css deja `html { font-size: 100% }` y toda
//            la tipografía va en rem, así que sigue el tamaño del navegador.
//   Android  la WebView aplica el textZoom del sistema (MoyiqNativePlugin lo
//            actualiza si cambia con la app abierta). Acá no se toca.
//   iOS      WKWebView no sigue Dynamic Type. El contenedor nativo
//            (moyiq-ios-capacitor, TextSizeBridgeViewController.swift) deja la
//            categoría en window.__moyiqTextSize antes de que cargue la página y
//            avisa los cambios con el evento `moyiq:textsize`. Acá se traduce a
//            un porcentaje de `html { font-size }`.
//
// Este módulo va en el paquete principal (main.jsx lo llama antes de pintar):
// es chico y así la primera pintura ya sale con la letra correcta.

export const TEXT_SIZE_EVENT = 'moyiq:textsize'
const STORE_KEY = 'moyiq_text_size'

// Tope: con las categorías de accesibilidad (AX1–AX5) la app no pasa de 135 %.
// Más allá de eso la barra inferior, la escena de Inicio y las hojas dejan de
// caber en un teléfono de 375 px; para más aumento queda el Zoom del sistema.
export const MAX_TEXT_SCALE = 1.35
export const MIN_TEXT_SCALE = 0.9

// UIContentSizeCategory (valor crudo) → escala. "L" (Grande) es el valor por
// defecto de iOS = 100 %. Los pasos siguen de lejos al cuerpo de Dynamic Type
// (14/15/16/17/19/21/23 pt), achicados abajo para no bajar de ~12 px.
const CATEGORY_SCALE = {
  UICTContentSizeCategoryXS: 0.9,
  UICTContentSizeCategoryS: 0.94,
  UICTContentSizeCategoryM: 0.97,
  UICTContentSizeCategoryL: 1,
  UICTContentSizeCategoryXL: 1.1,
  UICTContentSizeCategoryXXL: 1.2,
  UICTContentSizeCategoryXXXL: 1.3,
  UICTContentSizeCategoryAccessibilityM: MAX_TEXT_SCALE,
  UICTContentSizeCategoryAccessibilityL: MAX_TEXT_SCALE,
  UICTContentSizeCategoryAccessibilityXL: MAX_TEXT_SCALE,
  UICTContentSizeCategoryAccessibilityXXL: MAX_TEXT_SCALE,
  UICTContentSizeCategoryAccessibilityXXXL: MAX_TEXT_SCALE,
}

// Categoría de iOS → escala (1 = 100 %). Desconocida o vacía ("unspecified"): 1.
export function textScaleForCategory(category) {
  return CATEGORY_SCALE[String(category || '')] ?? 1
}

export function clampTextScale(scale) {
  const n = Number(scale)
  if (!Number.isFinite(n) || n <= 0) return 1
  return Math.min(MAX_TEXT_SCALE, Math.max(MIN_TEXT_SCALE, n))
}

// Aplica la escala a <html>. Con 1 se quita el estilo en línea y manda
// globals.css (100 %, el tamaño del navegador). --text-scale queda para el CSS
// que necesite saberlo (px que deban crecer con la letra).
export function applyTextScale(doc, scale) {
  const root = doc?.documentElement
  if (!root) return 1
  const s = clampTextScale(scale)
  if (s === 1) {
    root.style.removeProperty('font-size')
    root.style.removeProperty('--text-scale')
    delete root.dataset.textScale
  } else {
    const pct = Math.round(s * 1000) / 10
    root.style.fontSize = `${pct}%`
    root.style.setProperty('--text-scale', String(s))
    root.dataset.textScale = String(s)
  }
  return s
}

function readStored(win) {
  try { return win.sessionStorage?.getItem(STORE_KEY) || null } catch { return null }
}

function store(win, category) {
  try { win.sessionStorage?.setItem(STORE_KEY, category) } catch { /* sin sessionStorage */ }
}

// Solo actúa si el contenedor de iOS dejó la categoría: en la web y en Android
// no hace nada. La última categoría avisada se guarda en sessionStorage porque
// una recarga (enlace profundo con location.replace) vuelve a correr el script
// nativo con la categoría del arranque.
export function installTextScale(win = window) {
  const initial = win.__moyiqTextSize?.category
  if (!initial) return false
  apply(win, readStored(win) || initial)
  win.addEventListener(TEXT_SIZE_EVENT, (e) => {
    const category = e?.detail?.category
    if (!category) return
    store(win, category)
    apply(win, category)
  })
  return true
}

function apply(win, category) {
  applyTextScale(win.document, textScaleForCategory(category))
}
