// @ts-check
// src/core/finance/policy.js — ÚNICA fuente de los umbrales financieros de la app.
//
// Antes cada pantalla tenía sus números (auditoría de reglas del 08-dic-2026):
// "mínimo de ahorro" 10 % en el Coach y 20 % en el Asesor, "cerca del límite"
// 80 % en la lógica y 90 % en el texto, deseos al 35 % con un texto que decía
// 30 %, metas "con poco avance" por porcentaje mientras Metas las mide por
// ritmo… Coach, IQ Score, Modo Asesor, Reportes, PDF, Inicio, Panorama,
// Presupuestos, Metas y los avisos del teléfono leen de acá.
//
// Cambiar un número = cambiarlo acá (y en docs/metodologia-financiera.md, que
// explica de dónde sale cada uno). policy.test.js fija los valores vigentes
// para que un cambio sea siempre a propósito.

/** Tasa de ahorro del mes (ingreso − gasto) / ingreso. */
export const SAVINGS = Object.freeze({
  /** Objetivo: a partir de acá el mes está bien. */
  goodRate: 0.20,
  /** Piso: por debajo, atención (Clason: apartar al menos el 10 %). */
  minRate: 0.10,
})

/** Presupuestos por categoría. */
export const BUDGET = Object.freeze({
  /** "Cerca del límite" desde el 80 % del límite (estado y Diagnóstico). */
  warnPct: 0.80,
  /** Aviso del teléfono: más tarde, al 90 %, para no avisar de más. */
  pushAlertPct: 0.90,
})

/** Deuda personal: cuotas mínimas del mes ÷ ingreso del mes. */
export const DEBT = Object.freeze({
  /** Hasta el 30 % (incluido) está bien. */
  loadWarn: 0.30,
  /** Hasta el 40 % (incluido) es atención; más, riesgo. */
  loadHigh: 0.40,
  /** Tasa anual (%) desde la que una deuda se marca como cara. */
  highRatePct: 15,
})

/** Fondo de emergencia, en meses de gasto. */
export const EMERGENCY = Object.freeze({
  /** Objetivo base (decisión de Walter del 10-jul-2026: 3, antes 6). */
  targetMonths: 3,
  /** Ampliación sugerida en los textos ("ampliable a 6"). */
  extendedMonths: 6,
  /** Primer hito: menos de 1 mes es atención. */
  warnMonths: 1,
  /** Meses completos que promedia la base de gasto (core/finance/emergency.js). */
  baseMonths: 3,
})

/** Suscripciones: gasto mensual ÷ ingreso del mes. */
export const SUBSCRIPTIONS = Object.freeze({
  /** Menos del 3 %: bajo. */
  lowPct: 0.03,
  /** Desde el 7 %: alto (aviso). */
  highPct: 0.07,
  /** Desde el 12 %: aviso fuerte en el Diagnóstico. */
  criticalPct: 0.12,
})

/** Gastos marcados como 'Deseo', siempre sobre el INGRESO del mes. */
export const WANTS = Object.freeze({
  maxIncomePct: 0.30,
})

/**
 * Categorías de estilo de vida: un gasto nuevo en ellas se marca 'Deseo' por
 * defecto (se cambia en Movimientos). El resto, 'Necesidad'. El asistente de
 * Presupuestos usa la misma lista para separar necesidades de gustos.
 */
export const LIFESTYLE_CATEGORIES = Object.freeze(new Set([
  'Entretención', 'Ropa', 'Viajes', 'Deporte', 'Educación',
  'Streaming', 'Música', 'Delivery',
]))

/** @param {string | null | undefined} category */
export const defaultExpenseType = (category) =>
  (category && LIFESTYLE_CATEGORIES.has(category) ? 'Deseo' : 'Necesidad')

/** @typedef {'ok' | 'attention' | 'risk'} Level */

/** Nivel de la tasa de ahorro: ≥ objetivo ok · ≥ piso atención · menos, riesgo. */
export function savingsRateLevel(rate) {
  const r = Number(rate) || 0
  /** @type {Level} */
  const level = r >= SAVINGS.goodRate ? 'ok' : r >= SAVINGS.minRate ? 'attention' : 'risk'
  return level
}

/** Nivel de la carga de deuda: ≤ 30 % ok · ≤ 40 % atención · más, riesgo. */
export function debtLoadLevel(ratio) {
  const r = Number(ratio) || 0
  /** @type {Level} */
  const level = r <= DEBT.loadWarn ? 'ok' : r <= DEBT.loadHigh ? 'attention' : 'risk'
  return level
}

/** Nivel del fondo de emergencia en meses: ≥ 3 ok · ≥ 1 atención · menos, riesgo. */
export function emergencyLevel(months) {
  const m = Number(months) || 0
  /** @type {Level} */
  const level = m >= EMERGENCY.targetMonths ? 'ok' : m >= EMERGENCY.warnMonths ? 'attention' : 'risk'
  return level
}

/** Nivel de suscripciones sobre ingreso: < 7 % ok · < 12 % atención · más, riesgo. */
export function subscriptionsLevel(ratio) {
  const r = Number(ratio) || 0
  /** @type {Level} */
  const level = r < SUBSCRIPTIONS.highPct ? 'ok' : r < SUBSCRIPTIONS.criticalPct ? 'attention' : 'risk'
  return level
}

/** ¿La tasa de una deuda es cara? `rate` en % anual. */
export const isHighRateDebt = (debt) => (Number(debt?.rate) || 0) > DEBT.highRatePct

/** Proporción de 'Deseo' sobre el ingreso (0 sin ingreso). */
export function wantsShareOfIncome({ wants, income }) {
  const inc = Number(income) || 0
  return inc > 0 ? (Number(wants) || 0) / inc : 0
}

/** Colores CSS de cada nivel (dato, no marca). */
export const LEVEL_COLOR = Object.freeze({ ok: 'var(--pos)', attention: 'var(--warn)', risk: 'var(--neg)' })
