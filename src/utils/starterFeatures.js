// src/utils/starterFeatures.js — qué incluye Starter (decisión 6 del 18-dic-2026:
// «Lo que es gratis en Starter sigue gratis»). Lista de marketing, no cláusula:
// la usan la pantalla de planes (LicenseGate) y Ajustes › Suscripción y plan.
// Textos en components/proTrial/ui.*.js (`starter.feature.<id>`). Nada de acá
// puede estar en utils/proFeatures.js (lo que abre Pro): lo frena starterFeatures.test.js.
export const STARTER_FEATURES = Object.freeze([
  'movements', // anotar ingresos y gastos
  'budget',    // presupuestos
  'recurring', // pagos fijos
  'debts',     // seguimiento de deudas (el simulador es Pro)
  'goals',     // metas
  'import',    // importar CSV, Excel, PDF
  'backup',    // exportar y restaurar el respaldo
])
