// src/utils/storeReviewTrigger.js — cuándo pedir la reseña de la tienda (C-11,
// revisión integral del 17-dic-2026). Puro y sin @capacitor/core, para que el
// chequeo no cargue nada en la web.
//
// Antes se pedía solo a quien había respondido 9 o 10 en la NPS: eso es
// "review gating" (filtrar por opinión antes de mostrar el diálogo), que la
// guía de In-App Review de Google prohíbe y Apple desaconseja. Ahora se pide
// por uso, sin relación con la NPS ni con ninguna pregunta previa: al día 20
// desde el alta o a los 30 movimientos, lo que pase primero, una vez por
// cuenta (fos_store_review viaja con la cuenta, core/deviceOwner.js).

// Además hacen falta REVIEW_USE_DAYS días distintos de uso en este dispositivo
// (utils/useDays.js): nunca en el primer inicio (Apple, guía 5.6.3).
import { REVIEW_USE_DAYS } from './useDays.js'

export const STORE_REVIEW_KEY = 'fos_store_review'
export const REVIEW_DAYS = 20
export const REVIEW_MOVEMENTS = 30
const DAY_MS = 24 * 60 * 60 * 1000

/** 'movements30' | 'day20' | null. createdAt: alta de la cuenta (ISO o ms). */
export function reviewTrigger({ createdAt, movements = 0, now = Date.now(), asked = false, native = false, useDays = 0 }) {
  if (!native || asked || !(useDays >= REVIEW_USE_DAYS)) return null
  if (Number(movements) >= REVIEW_MOVEMENTS) return 'movements30'
  const t = typeof createdAt === 'number' ? createdAt : Date.parse(createdAt || '')
  if (Number.isFinite(t) && now - t >= REVIEW_DAYS * DAY_MS) return 'day20'
  return null
}

export function reviewAsked(store) {
  try { return !!store?.getItem(STORE_REVIEW_KEY) } catch { return false }
}
