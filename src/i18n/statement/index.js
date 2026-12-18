// src/i18n/statement/index.js — textos del resumen de la tarjeta (PDF o
// captura), fuera del diccionario principal (src/i18n/lazySection.js). El
// español viaja con la pantalla Importar; en, pt y de llegan con import().
import { createSection } from '../lazySection.js'
import es from './strings.es.js'

const section = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const StatementStringsGate = section.Gate
export const loadStatementStrings = section.load
