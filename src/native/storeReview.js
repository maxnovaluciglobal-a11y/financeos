// src/native/storeReview.js — pedir la reseña en Google Play o App Store
// (decisión de Walter del 12-dic-2026).
//
// Cuándo: solo en la app de tienda, solo a quien respondió 9 o 10 en el NPS
// automático, y una vez por cuenta (fos_store_review viaja con la cuenta).
// Cómo: el diálogo nativo de la tienda (plugin InAppReview de
// @capacitor-community/in-app-review, en el repo moyiq-ios-capacitor). La
// tienda decide si lo muestra (tiene su propio tope): no se puede saber si la
// persona dejó la reseña, y por las reglas de las tiendas tampoco se pregunta
// antes "¿nos dejás 5 estrellas?" ni se condiciona nada a eso.
// Sin el plugin (versión vieja de la app nativa) o en la web no hace nada.
import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from './platform.js'

export const STORE_REVIEW_KEY = 'fos_store_review'
export const PROMOTER_MIN = 9

function storage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

/** ¿Corresponde pedir la reseña? Pura. */
export function shouldAskReview({ score, native, asked }) {
  return !!native && !asked && Number.isInteger(score) && score >= PROMOTER_MIN
}

export async function maybeAskStoreReview(score, {
  native = isNativeApp(),
  store = storage(),
  win = globalThis.window,
  plugin = null,
} = {}) {
  const asked = (() => { try { return !!store?.getItem(STORE_REVIEW_KEY) } catch { return false } })()
  if (!shouldAskReview({ score, native, asked })) return false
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
