// src/utils/toolPrefill.js — regla de precarga de las herramientas por país
// (barrido de texto del 30-nov-2026).
//
// Las calculadoras fiscales (APV, Deducciones, Ahorro fiscal, RESICO, Steuer…)
// precargan montos con los ingresos, gastos o la tasa guardada del usuario.
// Esos datos están en la moneda principal de la cuenta (`settings.currency`),
// que NO cambia al cambiar el país en Ajustes. Con Sofía (COP) y el país en
// Perú, Deducciones mostraba S/2.315.000 y Steuer "55712 %": pesos colombianos
// leídos como soles o euros.
//
// Regla: una herramienta solo precarga montos del usuario cuando la moneda de
// esos datos coincide con la moneda de la herramienta. Si no coincide, arranca
// vacía (o con su propio ejemplo, marcado como ejemplo) y nunca mezcla monedas.
// No toca ninguna fórmula ni constante fiscal: solo decide qué entra.

import config from '../config.js'

// Moneda de cada país con herramienta propia.
export const COUNTRY_CURRENCY = Object.freeze({
  CL: 'CLP', PE: 'PEN', EC: 'USD', CO: 'COP', MX: 'MXN', US: 'USD',
  ES: 'EUR', PT: 'EUR', DE: 'EUR', AR: 'ARS', VE: 'VES',
})

const up = (s) => String(s || '').trim().toUpperCase()

/** Moneda de la herramienta de un país, o null si no se conoce. */
export function toolCurrencyFor(country) {
  return COUNTRY_CURRENCY[up(country)] || null
}

/**
 * Moneda en la que están los montos del usuario. Sin `currency` guardada
 * vale el default de la app (el mismo que usan AppContext y DemoContext).
 */
export function dataCurrencyOf(settings) {
  return up(settings?.currency || config.defaults.currency)
}

/** ¿Se pueden precargar montos en `dataCurrency` en una herramienta en `toolCurrency`? */
export function canPrefillFrom(dataCurrency, toolCurrency) {
  const d = up(dataCurrency), t = up(toolCurrency)
  return !!d && !!t && d === t
}

/**
 * La tasa de referencia guardada (`usdRate`) son "unidades de la moneda
 * principal por 1 US$". Una herramienta en `toolCurrency` (Multimoneda en VES,
 * Multidólar en ARS) solo puede GUARDAR su tasa nueva ("Usar") si la moneda de
 * la cuenta es esa: en una cuenta COP, guardar Bs por US$ haría que el Inicio
 * convierta pesos con la tasa del bolívar (M3 de la ronda 3, 1-dic-2026).
 */
export function canSaveToolRate(settings, toolCurrency) {
  return canPrefillFrom(dataCurrencyOf(settings), toolCurrency)
}

/** La opción de tasa nueva que la herramienta puede ofrecer ("Usar"), o null. */
export function offerableFreshRate(fresh, settings, toolCurrency) {
  return fresh && canSaveToolRate(settings, toolCurrency) ? fresh : null
}

/**
 * Registros (ingresos o gastos) que una herramienta puede usar para precargar.
 * Moneda distinta → lista vacía. Un registro con su propia `currency` distinta
 * de la herramienta también queda afuera.
 */
export function prefillRecords(records, settings, toolCurrency) {
  if (!canPrefillFrom(dataCurrencyOf(settings), toolCurrency)) return []
  const t = up(toolCurrency)
  return (records || []).filter(r => r && (!r.currency || up(r.currency) === t))
}

/**
 * Porcentaje `part / base × 100` que nunca devuelve NaN ni Infinity: base
 * cero, negativa o no numérica → 0.
 */
export function safePct(part, base) {
  const p = Number(part), b = Number(base)
  if (!Number.isFinite(p) || !Number.isFinite(b) || b <= 0) return 0
  const r = (p / b) * 100
  return Number.isFinite(r) ? r : 0
}
