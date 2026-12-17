// LicenseGate (primera pantalla de plan de cada alta nueva), la tarjeta de Ajustes y
// ProGate ofrecen Pro con el selector anual/mensual, igual que la landing (auditoría
// 360, C-03 / COM-3). Modelo A (26-nov-2026): la compra no trae prueba; la prueba de
// 30 días es sin tarjeta y se ofrece (botón propio) solo si el servidor dice que la
// cuenta puede empezarla. Se renderizan con renderToStaticMarkup, sin DOM: useT se
// reemplaza por el traductor real fijado a un idioma.
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { fmtPctPoints } from '../utils/index.js'

vi.mock('../i18n/useT.js', async () => {
  const { translate } = await import('../i18n/translate.js')
  const useT = () => {
    const lang = globalThis.__TEST_LANG || 'es'
    return { t: (key, vars) => translate(lang, key, vars), lang }
  }
  return { useT, useTFor: useT }
})
// ProGate solo muestra la oferta a quien no es Pro.
vi.mock('../hooks/usePlan.js', () => ({ usePlan: () => ({ isPro: false }) }))
// Estado de la prueba sin tarjeta (lo da el servidor en la app real).
vi.mock('../core/proTrial.js', () => ({
  useProTrial: () => ({ status: globalThis.__TRIAL_ELIGIBLE ? { eligible: true } : { eligible: false }, seen: {}, used: [] }),
  startProTrial: async () => ({ ok: true }),
}))

const { loadLang } = await import('../i18n/langCache.js')
const { translate, interpolate } = await import('../i18n/translate.js')
const { default: LicenseGate } = await import('./LicenseGate.jsx')
const { default: UpgradeCard } = await import('../pages/Settings/UpgradeCard.jsx')
const { default: ProGate } = await import('./ui/ProGate.jsx')

const LANGS = ['es', 'en', 'pt', 'de']
const PERIOD_PRICE = { es: '3,33', en: '3.33', pt: '3,33', de: '3,33' }
const ANNUAL_PRICE = { es: '39,99', en: '39.99', pt: '39,99', de: '39,99' }
const MONTHLY_PRICE = { es: '4,99', en: '4.99', pt: '4,99', de: '4,99' }

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const renderGate = (lang) => {
  globalThis.__TEST_LANG = lang
  return renderToStaticMarkup(createElement(LicenseGate, { onActivate() {}, userEmail: 'a@b.co', userId: 'u1' }))
}
const renderCard = (lang) => {
  globalThis.__TEST_LANG = lang
  return renderToStaticMarkup(createElement(UpgradeCard, { subStyle: {} }))
}
const renderProGate = (lang) => {
  globalThis.__TEST_LANG = lang
  return renderToStaticMarkup(createElement(ProGate, { featureKey: 'pro.gate.featureDefault' }, 'contenido'))
}
const t = (lang, key, vars) => translate(lang, key, vars)

const { trialUiDict } = await import('./proTrial/uiDict.js')
beforeAll(async () => { await Promise.all(['en', 'pt', 'de'].flatMap(l => [loadLang(l), trialUiDict.load(l)])) })

describe.each(LANGS)('LicenseGate · %s', (lang) => {
  it('ofrece Pro sin prueba con tarjeta: cobro del anual, sin insignia ni "requiere tarjeta"', () => {
    const out = text(renderGate(lang))
    expect(out).toContain(t(lang, 'billing.then.annual', { y: ANNUAL_PRICE[lang], m: MONTHLY_PRICE[lang] }))
    expect(out).not.toMatch(/Requiere tarjeta|Card required|Exige cartão|Karte erforderlich/)
  })

  // C-21 (18-dic-2026): el precio grande es el que se cobra (anual) con el equivalente
  // por mes debajo, mismo formato que ProGate, Ajustes y la landing.
  it('el anual viene preseleccionado: "US$ 39,99/año" y "(US$ 3,33/mes)"', () => {
    const html = renderGate(lang)
    const out = text(html)
    expect(out).toContain(t(lang, 'billing.price.annual', { y: ANNUAL_PRICE[lang] }))
    expect(out).toContain(t(lang, 'billing.price.annualPerMonth', { pm: PERIOD_PRICE[lang] }))
    expect(out).toContain(`US$ ${PERIOD_PRICE[lang]}`)
    expect(out).not.toContain(`US$ ${MONTHLY_PRICE[lang]}`)
    const annualLabel = `${t(lang, 'billing.period.annual')} ${t(lang, 'billing.period.save', { pct: fmtPctPoints(33) })}`
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*>${annualLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}<`))
    expect(html).toMatch(new RegExp(`aria-pressed="false"[^>]*>${t(lang, 'billing.period.monthly')}<`))
    expect(html).toContain(`aria-label="${t(lang, 'billing.period.label')}"`)
  })

  it('no filtra claves sin traducir', () => {
    expect(text(renderGate(lang))).not.toMatch(/\b(billing|licenseGate|settings)\.[a-zA-Z]+/)
  })
})

describe.each(LANGS)('Tarjeta de Pro en Ajustes · %s', (lang) => {
  it('si la cuenta puede, primero los 30 días sin tarjeta y también la compra', () => {
    globalThis.__TRIAL_ELIGIBLE = true
    try {
      const html = renderCard(lang)
      const out = text(html)
      expect(out).toContain(interpolate(trialUiDict.lookup(lang, 'settings.upgrade.title'), { days: 30 }))
      expect(out).toContain(interpolate(trialUiDict.lookup(lang, 'settings.upgrade.btn'), { days: 30 }))
      expect(out).toContain(trialUiDict.lookup(lang, 'proTrial.note'))
      expect(out).toContain(t(lang, 'menu.upgrade.title'))
      expect(html).toMatch(/aria-pressed="true"/)
      expect(out).not.toMatch(/\b(billing|licenseGate|settings|proTrial)\.[a-zA-Z]+/)
    } finally { globalThis.__TRIAL_ELIGIBLE = false }
  })
  it('muestra el precio con el formato único (anual por defecto)', () => {
    const out = text(renderCard(lang))
    expect(out).toContain(`${t(lang, 'billing.price.annual', { y: ANNUAL_PRICE[lang] })} ${t(lang, 'billing.price.annualPerMonth', { pm: PERIOD_PRICE[lang] })}`)
  })
  it('si ya usó la prueba (o pagó), solo la compra, sin prometer prueba', () => {
    const out = text(renderCard(lang))
    expect(out).toContain(t(lang, 'menu.upgrade.title'))
    expect(out).not.toContain(interpolate(trialUiDict.lookup(lang, 'settings.upgrade.title'), { days: 30 }))
    expect(out).not.toContain(trialUiDict.lookup(lang, 'proTrial.note'))
  })
})

describe.each(LANGS)('ProGate · %s', (lang) => {
  it('con la prueba disponible: botón de 30 días sin tarjeta y la compra como alternativa', () => {
    globalThis.__TRIAL_ELIGIBLE = true
    try {
      const out = text(renderProGate(lang))
      expect(out).toContain(interpolate(trialUiDict.lookup(lang, 'settings.upgrade.btn'), { days: 30 }))
      expect(out).toContain(trialUiDict.lookup(lang, 'proTrial.note'))
      expect(out).toContain(trialUiDict.lookup(lang, 'proTrial.orBuy'))
      expect(out).toContain(t(lang, 'menu.upgrade.title'))
    } finally { globalThis.__TRIAL_ELIGIBLE = false }
  })
  it('el precio sigue al selector con el formato único (anual por defecto)', () => {
    const out = text(renderProGate(lang))
    expect(out).toContain(`${t(lang, 'billing.price.annual', { y: ANNUAL_PRICE[lang] })} ${t(lang, 'billing.price.annualPerMonth', { pm: PERIOD_PRICE[lang] })}`)
    expect(out).not.toMatch(/Desde US\$|From US\$|A partir de US\$|Ab US\$/)
  })
  it('sin prueba disponible: solo la compra', () => {
    const out = text(renderProGate(lang))
    expect(out).not.toContain(interpolate(trialUiDict.lookup(lang, 'settings.upgrade.btn'), { days: 30 }))
    expect(out).toContain(t(lang, 'menu.upgrade.title'))
  })
})

// LEG-N5 (auditoría 360, 19-nov-2026): junto al botón de compra de Pro se dice que el
// plan se renueva solo hasta que se cancele, cómo se cancela, y se enlaza la baja en línea
// (desde el modelo A la compra no trae prueba: el texto ya no habla de "después de la prueba").
describe.each(LANGS)('aviso de renovación y baja junto a la compra · %s', (lang) => {
  const CANCEL = { es: 'https://moyiq.app/cancelar.html', en: 'https://moyiq.app/en/cancel.html', pt: 'https://moyiq.app/en/cancel.html', de: 'https://moyiq.app/en/cancel.html' }
  for (const [name, render] of [['LicenseGate', renderGate], ['Ajustes', renderCard], ['ProGate', renderProGate]]) {
    it(`${name}: renovación anual hasta cancelar y enlace a la baja en línea`, () => {
      const html = render(lang)
      const out = text(html)
      expect(out).toContain(t(lang, 'billing.renewal.annual'))
      expect(html).toContain(`href="${CANCEL[lang]}"`)
      expect(out).toContain(t(lang, 'billing.cancelLink'))
    })

  }

  it('«cancela cuando quieras» se dice una sola vez (billing.then.*), no también en el aviso', () => {
    const out = text(renderGate(lang))
    const once = t(lang, 'billing.then.annual', { y: ANNUAL_PRICE[lang], m: MONTHLY_PRICE[lang] }).split('. ').pop()
    expect(out.split(once).length - 1).toBe(1)
    expect(t(lang, 'billing.renewal.annual')).not.toMatch(/en cualquier momento|at any time|a qualquer momento|jederzeit/)
  })

  it('los textos nombran la renovación y el lugar del portal en los dos periodos y sin prueba', () => {
    for (const key of ['billing.renewal.monthly', 'billing.renewal.annual', 'billing.renewal.noTrial']) {
      const s = t(lang, key)
      expect(s).not.toBe(key)
      expect(s).toContain(t(lang, 'menu.manageSub'))
      expect(s).toContain(t(lang, 'nav.more'))
    }
  })
})
