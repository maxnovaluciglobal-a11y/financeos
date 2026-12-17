// Textos de componentes diferidos (AuthGate, GuestBackup, SnoozeButton) fuera del
// diccionario principal (src/i18n/lazySection.js). Cada componente se envuelve en
// LateStringsGate: el español llega con este módulo y el resto de idiomas a demanda.
import { createSection } from '../lazySection.js'
import es from './strings.es.js'

const lateSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const LateStringsGate = lateSection.Gate
