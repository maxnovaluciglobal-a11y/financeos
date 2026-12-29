// Textos de las metas con fondo: llegan con Metas, no en el JS inicial.
import { createSection } from '../../../i18n/lazySection.js'
import es from './strings.es.js'

const goalHeroSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const GoalHeroStringsGate = goalHeroSection.Gate
