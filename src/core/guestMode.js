// src/core/guestMode.js — «Probar sin cuenta» (decisión 7 del 18-dic-2026: anotar
// el primer gasto antes de crear la cuenta; la cuenta pasa a ser el respaldo).
//
// Versión mínima y segura:
//  - Solo en un dispositivo donde NUNCA entró una cuenta (isFreshDevice: sin
//    dueña ni base asignada) y sin licencia guardada. Así el modo sin cuenta usa
//    la base histórica `financeos`, que todavía no es de nadie, y nunca puede
//    abrir los datos ni el plan de otra cuenta (core/deviceOwner.js).
//  - Es Starter local: los datos quedan en IndexedDB de este dispositivo, sin
//    sync, sin prueba de Pro, sin avisos del servidor y sin pantalla de planes.
//  - Al crear la cuenta (o entrar con una) en este mismo dispositivo,
//    planAccountSwitch da 'adopt': la cuenta se queda con la base tal cual, así
//    que lo anotado se conserva. Apenas una cuenta entra, isFreshDevice() pasa a
//    false y el modo sin cuenta deja de estar disponible en este dispositivo
//    (cerrar sesión vuelve a la pantalla de entrada, nunca a datos sin dueña).
// La marca vive en una clave del dispositivo (DEVICE_KEYS de deviceOwner.js).
import { isFreshDevice } from './deviceOwner.js'
import { getLicenseKey } from '../utils/licenseValidator.js'

export const GUEST_MODE_KEY = 'fnos_guest_mode'
// Cuántos movimientos antes de sugerir la cuenta como respaldo (y el aviso, una vez).
export const GUEST_PROMPT_MIN_MOVEMENTS = 3
export const GUEST_PROMPT_SEEN_KEY = 'fos_guest_backup_prompt'

function ls() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

/** ¿Se puede ofrecer «Probar sin cuenta» en este dispositivo? */
export function canUseGuestMode({ fresh = isFreshDevice(), licenseKey = getLicenseKey() } = {}) {
  return !!fresh && !licenseKey
}

/** ¿Está activo el modo sin cuenta? (la marca y, además, el dispositivo sigue sin cuenta). */
export function isGuestActive(opts = {}) {
  let flag = false
  try { flag = ls()?.getItem(GUEST_MODE_KEY) === '1' } catch { flag = false }
  return flag && canUseGuestMode(opts)
}

export function enterGuestMode() {
  if (!canUseGuestMode()) return false
  try { ls()?.setItem(GUEST_MODE_KEY, '1') } catch { return false }
  return true
}

export function clearGuestMode() {
  try { ls()?.removeItem(GUEST_MODE_KEY) } catch { /* nada que borrar */ }
}

/** Ir a «Crear cuenta». Los datos se quedan en este dispositivo (los adopta la cuenta). */
export function leaveGuestForSignup(win = typeof window !== 'undefined' ? window : null) {
  clearGuestMode()
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/app/'
  try { win?.location?.assign(`${base}?signup`) } catch { /* sin navegador */ }
}

/** ¿Toca la sugerencia de crear la cuenta? (una vez, desde el 3.er movimiento). */
export function shouldPromptGuestBackup({ active, movementCount, seen }) {
  return !!active && !seen && (Number(movementCount) || 0) >= GUEST_PROMPT_MIN_MOVEMENTS
}

export function guestPromptSeen() {
  try { return ls()?.getItem(GUEST_PROMPT_SEEN_KEY) === '1' } catch { return true }
}

export function markGuestPromptSeen() {
  try { ls()?.setItem(GUEST_PROMPT_SEEN_KEY, '1') } catch { /* se vuelve a ofrecer la próxima vez */ }
}
