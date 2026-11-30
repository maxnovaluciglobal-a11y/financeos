// AND-5 (ronda 3): la compilación de las tiendas saca Stripe e Inversiones del bundle.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { STORE_BUILD } from './storeBuild.js'
import config from '../config.js'

describe('compilación de las tiendas', () => {
  it('en la web y en los tests no está activa: la web conserva sus enlaces de pago', () => {
    expect(STORE_BUILD).toBe(false)
    expect(config.pricing.checkoutUrl).toMatch(/^https:\/\/buy\.stripe\.com\//)
    expect(config.pricing.checkoutUrlAnnual).toMatch(/^https:\/\/buy\.stripe\.com\//)
  })
  it('vite.config.js define __STORE_BUILD__ desde MOYIQ_STORE_BUILD=1', () => {
    const src = readFileSync(new URL('../../vite.config.js', import.meta.url), 'utf8')
    expect(src).toMatch(/__STORE_BUILD__:\s*JSON\.stringify\(process\.env\.MOYIQ_STORE_BUILD === '1'\)/)
  })
  it('los enlaces de Stripe dependen de STORE_BUILD', () => {
    for (const f of ['../config.js', '../pages/legal/legalMeta.js']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).toContain('STORE_BUILD')
    }
  })
  it('las páginas de Inversiones dependen de INVEST_IN_BUNDLE (tienda + sección encendida), no solo de STORE_BUILD', () => {
    // 1.0.6–1.0.7: la sección estaba encendida pero el paquete de tienda no traía
    // las páginas, y Más › Inversiones abría Inicio sin menú ni flecha para volver.
    for (const f of ['../App.jsx', '../demo/DemoShell.jsx', '../pages/Settings/InvestScreen.jsx', '../components/layout/Shell.jsx', '../components/help/guides.js']) {
      const src = readFileSync(new URL(f, import.meta.url), 'utf8')
      expect(src, f).toContain('INVEST_IN_BUNDLE')
      expect(src, f).not.toMatch(/STORE_BUILD \? null|!STORE_BUILD &&/)
    }
    const policy = readFileSync(new URL('./storePolicy.js', import.meta.url), 'utf8')
    expect(policy).toMatch(/INVEST_IN_BUNDLE = !STORE_BUILD \|\| NATIVE_FLAGS\.investments === true/)
  })
  it('B2: en la app de tienda ni Más ni Ajustes ofrecen la prueba o "Pasar a Pro" (canShowProMarketing)', () => {
    const more = readFileSync(new URL('../pages/More/index.jsx', import.meta.url), 'utf8')
    expect(more).toMatch(/\(!isPro \|\| noCardTrial\) && canShowProMarketing\(\) &&/)
    const settings = readFileSync(new URL('../pages/Settings/index.jsx', import.meta.url), 'utf8')
    expect(settings).toMatch(/const showUpgradeHint = !isDemo && canShowProMarketing\(\) &&/)
    const notices = readFileSync(new URL('../components/ProTrialNotices.jsx', import.meta.url), 'utf8')
    expect(notices).toMatch(/const web = canShowWebCheckout\(\) && canShowProMarketing\(\)/)
  })
})
