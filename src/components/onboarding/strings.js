// src/components/onboarding/strings.js — textos del onboarding corto (1.3, primer
// valor en menos de un minuto) fuera del diccionario principal
// (src/i18n/lazySection.js): el español viaja con el chunk del onboarding, que ya
// es diferido; en, pt y de llegan con import() la primera vez.
import { createSection } from '../../i18n/lazySection.js'
import es from './strings.es.js'

const onboardingSection = createSection(es, {
  en: () => import('./strings.en.js'),
  pt: () => import('./strings.pt.js'),
  de: () => import('./strings.de.js'),
})

export const OnboardingStringsGate = onboardingSection.Gate
