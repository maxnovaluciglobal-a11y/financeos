// src/utils/proFeatures.js — la ÚNICA lista de lo que trae Pro (C-04, 17-dic-2026).
//
// Antes había 5 listas distintas (pantalla de planes, ProGate, oferta de la prueba,
// Ajustes/Más y "Tres cosas para probar en Pro") y ninguna coincidía. Ahora toda
// pantalla que dice qué incluye Pro toma los ítems de acá, en este orden, y muestra
// los primeros N si no le cabe la lista entera. proFeatures.test.js falla si otra
// pantalla vuelve a escribir su propia lista.
//
// Textos: `pro.feature.<id>` (completo, para listas) y `pro.feature.<id>.short`
// (nombre corto, para frases como "Hasta ahora usaste: …"), en src/i18n/{es,en,pt,de}.js.
// La landing (financeos-landing: index.html, en/index.html, de/index.html) lista
// los mismos ítems con el mismo texto completo.
//
// Qué es Pro lo decide utils/plans.js (y navConfig `proOnly`), no esta lista.
// Los avisos del navegador NO son Pro (Starter los tiene desde el 12-dic-2026);
// las alertas de precio de Inversiones en el dispositivo sí.
export const PRO_FEATURES = Object.freeze([
  'sync',        // Sincronización cifrada entre dispositivos
  'priceAlerts', // Alertas de precio de Inversiones en el dispositivo
  'pdf',         // Reporte mensual en PDF (Reportes)
  'cashflow',    // Cierre del mes + simulador de deudas
  'country',     // Herramientas fiscales del país
  'properties',  // Propiedades
  'advisor',     // Modo Profesional
  'invest',      // Inversiones completo cuando termine la beta (límites de Starter apagados)
])

export const proFeatureKey = (id) => `pro.feature.${id}`
export const proFeatureShortKey = (id) => `pro.feature.${id}.short`

// Claves de los primeros n ítems (todos si no se pasa n).
export function proFeatureKeys(n = PRO_FEATURES.length) {
  return PRO_FEATURES.slice(0, n).map(proFeatureKey)
}

// Una línea corta: "Sincronización cifrada · Alertas de precio · Reportes en PDF · y más".
export function proFeatureSummary(t, n = 3) {
  const names = PRO_FEATURES.slice(0, n).map(id => t(proFeatureShortKey(id)))
  if (n < PRO_FEATURES.length) names.push(t('pro.feature.more'))
  return names.join(' · ')
}
