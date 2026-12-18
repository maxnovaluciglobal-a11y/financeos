// src/components/plan/strings.js — textos de «Completa tu plan» (1.3) fuera del
// diccionario principal (src/i18n/lazySection.js): el español viaja con el chunk
// de la tarjeta; en, pt y de llegan con import() la primera vez.
import { createSection } from '../../i18n/lazySection.js'
import es from './strings.es.js'

const planSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const PlanStringsGate = planSection.Gate
