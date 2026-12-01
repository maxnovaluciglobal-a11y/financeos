// src/pages/Recurring/recTabs.js — las dos pestañas de Pagos fijos (1-dic-2026).
// "Pagos fijos" (el mes y las reglas) y "Suscripciones" (la pantalla que antes
// era aparte). La pestaña vive en history.state (REC_TAB_KEY, misma URL), no en
// localStorage: así atrás del navegador/Android y la recarga respetan dónde
// estabas, y entrar desde Más abre siempre "Pagos fijos". El id de página
// 'subscriptions' es un alias que abre la pestaña Suscripciones (navConfig.js).
// Sin React ni DOM: se prueba en node (recTabs.test.js).
import { REC_TAB_KEY } from '../../components/layout/navConfig.js'

export const REC_TABS = ['fixed', 'subs']
export const REC_TAB_DEFAULT = 'fixed'

export function isRecTab(v) {
  return REC_TABS.includes(v)
}

// Pestaña guardada en una entrada del historial, o `fallback`.
export function tabFromState(state, fallback = REC_TAB_DEFAULT) {
  const v = state && typeof state === 'object' ? state[REC_TAB_KEY] : null
  return isRecTab(v) ? v : fallback
}

// La misma entrada del historial con la pestaña elegida.
export function withTab(state, tab) {
  const base = state && typeof state === 'object' ? { ...state } : {}
  if (isRecTab(tab)) base[REC_TAB_KEY] = tab
  return base
}

// Una regla de Pagos fijos que viene de una suscripción se edita en la pestaña
// Suscripciones: id de la suscripción a abrir, o null.
export function subIdToEdit(rule) {
  return rule?.source === 'subscription' && rule.sourceId ? rule.sourceId : null
}
