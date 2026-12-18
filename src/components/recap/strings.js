// src/components/recap/strings.js — textos de «Tu semana» y «Tu año en moyiq»
// (2.5) fuera del diccionario principal (src/i18n/lazySection.js): el español
// viaja con el chunk de la tarjeta; en, pt y de llegan con import().
import { createSection } from '../../i18n/lazySection.js'
import es from './strings.es.js'

const recapSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const RecapStringsGate = recapSection.Gate
