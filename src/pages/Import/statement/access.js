// src/pages/Import/statement/access.js — ¿quién usa el resumen de la tarjeta?
// Mismo patrón que utils/investLimits.js: un interruptor en config.features
// (statementImportProOnly) y el plan de usePlan (utils/plans.js decide qué es
// Pro). Apagado o en el demo, lo usa cualquiera.
import config from '../../../config.js'

export function statementProOnly(features = config.features) {
  return features?.statementImportProOnly === true
}

/** true = Starter: se muestra qué hace y la oferta de Pro en lugar de abrirlo. */
export function statementLocked({ enabled = statementProOnly(), isPro = false, isDemo = false } = {}) {
  return enabled && !isPro && !isDemo
}
