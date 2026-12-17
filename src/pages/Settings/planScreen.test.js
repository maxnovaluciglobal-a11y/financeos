// C-12 / C-20 (revisión integral, 17-dic-2026): Starter (gratis) no ve el
// lenguaje de la licencia ni de la suscripción ("Desactivar licencia",
// "Cancelar suscripción", "Activa tu clave"); Pro pagado sí.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const lic = { plan: 'starter', info: null, key: '' }
vi.mock('../../i18n/useT.js', async () => {
  const { translate } = await import('../../i18n/translate.js')
  const useT = () => {
    const lang = globalThis.__TEST_LANG || 'es'
    return { t: (key, vars) => translate(lang, key, vars), lang }
  }
  return { useT, useTFor: useT }
})
vi.mock('../../utils/licenseValidator.js', () => ({
  getLicensePlan: () => lic.plan,
  getLicenseInfo: () => lic.info,
  getLicenseKey: () => lic.key,
  isLicenseHash: () => false,
  validateLicense: vi.fn(),
  clearLicense: vi.fn(), clearStarterAck: vi.fn(), clearServerEntitlement: vi.fn(),
}))
vi.mock('../../hooks/usePlan.js', () => ({ usePlan: () => ({ isPro: lic.plan !== 'starter' }) }))
vi.mock('./UpgradeCard.jsx', () => ({ default: () => createElement('div', { 'data-upgrade': '' }) }))
vi.mock('../../native/platform.js', () => ({ isNativeApp: () => false, nativePlatform: () => null }))

const { translate } = await import('../../i18n/translate.js')
const { loadLang } = await import('../../i18n/langCache.js')
const { default: PlanScreen } = await import('./PlanScreen.jsx')

const LANGS = ['es', 'en', 'pt', 'de']
const render = (lang) => {
  globalThis.__TEST_LANG = lang
  return renderToStaticMarkup(createElement(PlanScreen, { isDemo: false, accountUserId: 'u1' }))
}

beforeAll(async () => { await Promise.all(['en', 'pt', 'de'].map(loadLang)) })
beforeEach(() => { lic.plan = 'starter'; lic.info = null; lic.key = '' })
afterEach(() => { delete globalThis.__TEST_LANG })

describe('Ajustes › Suscripción y plan (C-12)', () => {
  it.each(LANGS)('%s · Starter: solo su plan y la tarjeta de Pro', (lang) => {
    const html = render(lang)
    expect(html).toContain('data-upgrade')
    expect(html).toContain(translate(lang, 'settings.plan.starter.label'))
    expect(html).not.toContain(translate(lang, 'settings.license.btn'))
    expect(html).not.toContain(translate(lang, 'settings.cancelSub.label'))
    expect(html).not.toContain(translate(lang, 'settings.license.label', { plan: 'Starter' }))
  })

  it.each(LANGS)('%s · Pro pagado: desactivar licencia y cancelar suscripción', (lang) => {
    lic.plan = 'pro'; lic.key = 'FNOS-AAAA-BBBB-CCCC'; lic.info = { plan: 'pro', noCard: false }
    const html = render(lang)
    expect(html).toContain(translate(lang, 'settings.license.btn'))
    expect(html).toContain(translate(lang, 'settings.cancelSub.label'))
    expect(html).not.toContain('data-upgrade')
  })

  it('Starter: el texto de su plan no habla de clave, licencia ni suscripción activa', () => {
    expect(translate('es', 'settings.plan.starter.label')).toMatch(/Starter/)
    expect(translate('es', 'settings.plan.starter.label')).toMatch(/gratis/)
  })
})

describe('sincronización para Starter (C-20)', () => {
  it.each(LANGS)('%s: dice que es de Pro, sin "activa tu clave" ni "misma licencia"', (lang) => {
    const no = translate(lang, 'settings.sync.noLicense')
    expect(no).toMatch(/Pro/)
    expect(no).not.toMatch(/clave|licen|chave|key|Schlüssel|Lizenz/i)
    expect(translate(lang, 'settings.sync.offDesc')).not.toMatch(/licen|Lizenz/i)
    expect(translate(lang, 'settings.sync.trialHint', { days: 14 })).toMatch(/14/)
  })
})
