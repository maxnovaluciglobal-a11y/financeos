// src/components/ui/gateBack.js — "Volver" de ProGate en la app de tienda (C-07,
// revisión integral del 17-dic-2026). Ahí la pantalla de Pro dice "no
// disponible" sin precio ni prueba, y no tenía ninguna acción: la persona
// quedaba sin salida si la página no tenía "‹" (o en escritorio).
// Pura: decide qué hacer con el history.state de la pila de páginas.
import { isStackState, parentRoot } from '../layout/pageStack.js'
import { TAB_IDS } from '../layout/navConfig.js'

// { type: 'history' } → history.back(), igual que "‹" (hay una entrada propia debajo).
// { type: 'page', page } → ir a la raíz de la página, o a Inicio si ya es raíz.
export function gateBackAction(state) {
  if (isStackState(state) && Number(state.fosDepth) > 0) return { type: 'history' }
  const page = isStackState(state) ? state.fosPage : null
  const root = page ? parentRoot(page) : null
  return { type: 'page', page: root && root !== page ? root : TAB_IDS[0] }
}
