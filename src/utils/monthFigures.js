// @ts-check
// src/utils/monthFigures.js — piezas chicas compartidas por las cifras del mes
// (auditoría 360, G2-N1). Cada pantalla sumaba por su cuenta: unas con
// Number(), otras con `+ r.amount` (un monto guardado como texto concatenaba),
// y ninguna redondeaba. Acá viven la suma, el redondeo a centavos y la meta de
// ahorro del usuario, para que Inicio, Reportes y el Asesor digan lo mismo.

import { SAVINGS, savingsTarget } from '../core/finance/policy.js'

/**
 * Redondea a centavos y nunca devuelve −0: con montos que se compensan
 * (0,30 − 0,10 − 0,20) la coma flotante deja −5,55e-17 y la pantalla mostraba
 * "Te falta −$0,00" en rojo (ENG-N5).
 * @param {number} n
 * @returns {number}
 */
export function roundCents(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100
  return v === 0 ? 0 : v
}

/**
 * Suma `amount` de los registros, con Number() y redondeada a centavos.
 * @param {Array<{ amount?: unknown }>} records
 * @returns {number}
 */
export function sumAmounts(records) {
  let s = 0
  for (const r of records || []) s += Number(r?.amount) || 0
  return roundCents(s)
}

export const DEFAULT_SAVING_GOAL = SAVINGS.targetRate

/**
 * Meta de ahorro del usuario como fracción: la ÚNICA meta (D2, 12-dic-2026),
 * `settings.savingsTargetPct`, la misma que elige en Presupuestos. Respeta un
 * 0 % elegido a propósito; sin valor, el objetivo de core/finance/policy.js.
 * @param {{ savingsTargetPct?: unknown } | null | undefined} settings
 * @returns {number}
 */
export function savingGoal(settings) {
  return savingsTarget(settings)
}

/**
 * ¿La tasa de ahorro llega a la meta? Con tolerancia de redondeo (15 % contra
 * una meta de 15 % llega).
 * @param {number} savingRate
 * @param {number} goal
 */
export function meetsSavingGoal(savingRate, goal) {
  return (Number(savingRate) || 0) >= goal - 1e-9
}
