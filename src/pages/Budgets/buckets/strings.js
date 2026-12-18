// Textos del presupuesto en tres partes fuera del diccionario principal
// (src/i18n/lazySection.js): llegan con Presupuestos, no en el JS inicial.
import { createSection } from '../../../i18n/lazySection.js'
import es from './strings.es.js'

const bucketsSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const BucketsStringsGate = bucketsSection.Gate
