// @ts-check
// src/utils/perDay.js — "≈ $X por día · N días" bajo "Disponible del mes"
// (benchmark P2, 18-dic-2026). Lo disponible que queda repartido en los días
// que faltan del período, hoy incluido. Nunca negativo: con el disponible en
// cero o en rojo no hay cifra por día (el Inicio sigue diciendo lo de siempre).
import { periodOf, periodPosition } from './period.js'

/**
 * Días que faltan del período `key`, hoy incluido; null si no es el período en curso.
 * @param {string} key @param {{ now?: Date | string, prefs?: any }} [opts]
 */
export function periodDaysLeft(key, { now = new Date(), prefs } = {}) {
  if (!key) return null
  const pos = periodPosition(periodOf(key, { now, prefs }), now)
  return pos.mode === 'current' ? pos.daysLeft : null
}

/**
 * @param {number} free  disponible del período
 * @param {number | null | undefined} daysLeft  días que faltan, hoy incluido
 * @returns {{ perDay: number, days: number } | null}
 */
export function perDayAllowance(free, daysLeft) {
  const days = Number(daysLeft)
  const f = Number(free)
  if (!Number.isFinite(days) || days < 1 || !Number.isFinite(f) || f <= 0) return null
  return { perDay: f / Math.floor(days), days: Math.floor(days) }
}
