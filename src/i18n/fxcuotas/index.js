// src/i18n/fxcuotas/index.js — textos de la moneda por movimiento («tu tasa»)
// y de las compras en cuotas, fuera del diccionario principal
// (src/i18n/lazySection.js). El español viaja con el chunk que lo importa (el
// alta rápida, Movimientos, Deudas); en, pt y de llegan con import() la
// primera vez. withFxStrings() envuelve cada pieza en su <Gate>: nunca se ve
// una clave cruda ni un instante en español.
import { createElement, Suspense } from 'react'
import { createSection } from '../lazySection.js'
import es from './strings.es.js'

const section = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const FxStringsGate = section.Gate

/** Con `fallback` trae su propio <Suspense>; sin él espera el de más arriba. */
export function withFxStrings(Comp, fallback) {
  const Wrapped = (props) => {
    const inner = createElement(FxStringsGate, null, createElement(Comp, props))
    return fallback === undefined ? inner : createElement(Suspense, { fallback }, inner)
  }
  Wrapped.displayName = `withFxStrings(${Comp.displayName || Comp.name || 'Component'})`
  return Wrapped
}
