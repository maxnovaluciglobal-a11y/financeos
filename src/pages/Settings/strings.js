// Textos de Ajustes fuera del diccionario principal (src/i18n/lazySection.js).
import { createSection } from '../../i18n/lazySection.js'
import es from './strings.es.js'

const settingsSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const SettingsStringsGate = settingsSection.Gate
