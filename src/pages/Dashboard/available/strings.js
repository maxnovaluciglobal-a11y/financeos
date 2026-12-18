// Textos de la hoja «Cómo se calcula» fuera del diccionario principal
// (src/i18n/lazySection.js): llegan con la hoja, no en el JS inicial.
import { createSection } from '../../../i18n/lazySection.js'
import es from './strings.es.js'

const availableSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const AvailableStringsGate = availableSection.Gate
