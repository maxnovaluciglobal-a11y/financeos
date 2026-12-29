// src/i18n/withSections.js — SOLO PARA TESTS. Diccionario principal + textos de
// las pantallas diferidas (src/i18n/lazySection.js), por idioma, para que los
// tests de textos (paridad, voseo, glosario, marca) revisen también lo que ya
// no vive en es/en/pt/de.js. Ningún módulo de la app debe importarlo: metería
// los 4 idiomas en su chunk (scripts/bundleBudget.js).
import { es as esMain } from './es.js'
import { en as enMain } from './en.js'
import { pt as ptMain } from './pt.js'
import { de as deMain } from './de.js'
import investEs from '../pages/Investments/i18n/strings.es.js'
import investEn from '../pages/Investments/i18n/strings.en.js'
import investPt from '../pages/Investments/i18n/strings.pt.js'
import investDe from '../pages/Investments/i18n/strings.de.js'
import apvEs from '../pages/APV/strings.es.js'
import apvEn from '../pages/APV/strings.en.js'
import apvPt from '../pages/APV/strings.pt.js'
import apvDe from '../pages/APV/strings.de.js'
import settingsEs from '../pages/Settings/strings.es.js'
import settingsEn from '../pages/Settings/strings.en.js'
import settingsPt from '../pages/Settings/strings.pt.js'
import settingsDe from '../pages/Settings/strings.de.js'
import lateEs from './late/strings.es.js'
import lateEn from './late/strings.en.js'
import latePt from './late/strings.pt.js'
import lateDe from './late/strings.de.js'
import guideEs from './guide/strings.es.js'
import guideEn from './guide/strings.en.js'
import guidePt from './guide/strings.pt.js'
import guideDe from './guide/strings.de.js'
import extrasEs from '../extras/strings.es.js'
import extrasEn from '../extras/strings.en.js'
import extrasPt from '../extras/strings.pt.js'
import extrasDe from '../extras/strings.de.js'
import aheadEs from './ahead/strings.es.js'
import aheadEn from './ahead/strings.en.js'
import aheadPt from './ahead/strings.pt.js'
import aheadDe from './ahead/strings.de.js'
import categoriesEs from './categories/strings.es.js'
import countryEs from './countryTools/strings.es.js'
import countryEn from './countryTools/strings.en.js'
import countryPt from './countryTools/strings.pt.js'
import countryDe from './countryTools/strings.de.js'
import proTrialEs from '../components/proTrial/strings.es.js'
import proTrialEn from '../components/proTrial/strings.en.js'
import proTrialPt from '../components/proTrial/strings.pt.js'
import proTrialDe from '../components/proTrial/strings.de.js'
import proTrialUiEs from '../components/proTrial/ui.es.js'
import proTrialUiEn from '../components/proTrial/ui.en.js'
import proTrialUiPt from '../components/proTrial/ui.pt.js'
import proTrialUiDe from '../components/proTrial/ui.de.js'
import categoriesEn from './categories/strings.en.js'
import categoriesPt from './categories/strings.pt.js'
import categoriesDe from './categories/strings.de.js'
import reglasEs from '../pages/Investments/reglas/strings.es.js'
import reglasEn from '../pages/Investments/reglas/strings.en.js'
import reglasPt from '../pages/Investments/reglas/strings.pt.js'
import reglasDe from '../pages/Investments/reglas/strings.de.js'
import helpEs from './help/strings.es.js'
import helpEn from './help/strings.en.js'
import helpPt from './help/strings.pt.js'
import helpDe from './help/strings.de.js'
import onbEs from '../components/onboarding/strings.es.js'
import onbEn from '../components/onboarding/strings.en.js'
import onbPt from '../components/onboarding/strings.pt.js'
import onbDe from '../components/onboarding/strings.de.js'
import planEs from '../components/plan/strings.es.js'
import planEn from '../components/plan/strings.en.js'
import planPt from '../components/plan/strings.pt.js'
import planDe from '../components/plan/strings.de.js'
import goalHeroEs from '../pages/Goals/hero/strings.es.js'
import goalHeroEn from '../pages/Goals/hero/strings.en.js'
import goalHeroPt from '../pages/Goals/hero/strings.pt.js'
import goalHeroDe from '../pages/Goals/hero/strings.de.js'
import bucketsEs from '../pages/Budgets/buckets/strings.es.js'
import bucketsEn from '../pages/Budgets/buckets/strings.en.js'
import bucketsPt from '../pages/Budgets/buckets/strings.pt.js'
import bucketsDe from '../pages/Budgets/buckets/strings.de.js'
import fxEs from './fxcuotas/strings.es.js'
import fxEn from './fxcuotas/strings.en.js'
import fxPt from './fxcuotas/strings.pt.js'
import fxDe from './fxcuotas/strings.de.js'
import recapEs from '../components/recap/strings.es.js'
import recapEn from '../components/recap/strings.en.js'
import recapPt from '../components/recap/strings.pt.js'
import recapDe from '../components/recap/strings.de.js'
import stmtEs from './statement/strings.es.js'
import stmtEn from './statement/strings.en.js'
import stmtPt from './statement/strings.pt.js'
import stmtDe from './statement/strings.de.js'

export const SECTION_DICTS = {
  invest: { es: investEs, en: investEn, pt: investPt, de: investDe },
  apv: { es: apvEs, en: apvEn, pt: apvPt, de: apvDe },
  settings: { es: settingsEs, en: settingsEn, pt: settingsPt, de: settingsDe },
  late: { es: lateEs, en: lateEn, pt: latePt, de: lateDe },
  guide: { es: guideEs, en: guideEn, pt: guidePt, de: guideDe },
  extras: { es: extrasEs, en: extrasEn, pt: extrasPt, de: extrasDe },
  ahead: { es: aheadEs, en: aheadEn, pt: aheadPt, de: aheadDe },
  categories: { es: categoriesEs, en: categoriesEn, pt: categoriesPt, de: categoriesDe },
  countryTools: { es: countryEs, en: countryEn, pt: countryPt, de: countryDe },
  proTrial: { es: proTrialEs, en: proTrialEn, pt: proTrialPt, de: proTrialDe },
  proTrialUi: { es: proTrialUiEs, en: proTrialUiEn, pt: proTrialUiPt, de: proTrialUiDe },
  reglas: { es: reglasEs, en: reglasEn, pt: reglasPt, de: reglasDe },
  help: { es: helpEs, en: helpEn, pt: helpPt, de: helpDe },
  onboarding: { es: onbEs, en: onbEn, pt: onbPt, de: onbDe },
  plan: { es: planEs, en: planEn, pt: planPt, de: planDe },
  buckets: { es: bucketsEs, en: bucketsEn, pt: bucketsPt, de: bucketsDe },
  goalHero: { es: goalHeroEs, en: goalHeroEn, pt: goalHeroPt, de: goalHeroDe },
  fxcuotas: { es: fxEs, en: fxEn, pt: fxPt, de: fxDe },
  recap: { es: recapEs, en: recapEn, pt: recapPt, de: recapDe },
  statement: { es: stmtEs, en: stmtEn, pt: stmtPt, de: stmtDe },
}

const merged = (lang, main) => Object.assign({}, main, ...Object.values(SECTION_DICTS).map(d => d[lang]))
export const es = merged('es', esMain)
export const en = merged('en', enMain)
export const pt = merged('pt', ptMain)
export const de = merged('de', deMain)
