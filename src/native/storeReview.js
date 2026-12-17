// src/native/storeReview.js — pedir la reseña en Google Play o App Store
// (decisión de Walter del 12-dic-2026; disparo por uso desde el 17-dic-2026, C-11).
//
// Cuándo: solo en la app de tienda, por uso (día 20 o 30 movimientos,
// utils/storeReviewTrigger.js) y una vez por cuenta. NUNCA según la NPS ni
// según otra pregunta: filtrar por opinión antes del diálogo ("review gating")
// va contra la guía de In-App Review de Google y Apple lo desaconseja.
// Cómo: el diálogo nativo de la tienda (plugin InAppReview de
// @capacitor-community/in-app-review, en el repo moyiq-ios-capacitor). La
// tienda decide si lo muestra (tiene su propio tope): no se puede saber si la
// persona dejó la reseña, y tampoco se pregunta antes "¿nos dejas 5
// estrellas?" ni se condiciona nada a eso.
// Sin el plugin (versión vieja de la app nativa) o en la web no hace nada.
import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from './platform.js'
import { STORE_REVIEW_KEY, reviewAsked } from '../utils/storeReviewTrigger.js'

export { STORE_REVIEW_KEY }

function storage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

/** ¿Corresponde pedir la reseña? Pura: app de tienda y todavía no pedida. */
export function shouldAskReview({ native, asked }) {
  return !!native && !asked
}

export async function maybeAskStoreReview({
  native = isNativeApp(),
  store = storage(),
  win = globalThis.window,
  plugin = null,
} = {}) {
  if (!shouldAskReview({ native, asked: reviewAsked(store) })) return false
  try {
    if (!plugin && win?.Capacitor?.isPluginAvailable?.('InAppReview') !== true) return false
    const p = plugin || registerPlugin('InAppReview')
    try { store?.setItem(STORE_REVIEW_KEY, String(Date.now())) } catch { /* sin almacenamiento: la tienda igual pone su tope */ }
    await p.requestReview()
    return true
  } catch {
    return false
  }
}
