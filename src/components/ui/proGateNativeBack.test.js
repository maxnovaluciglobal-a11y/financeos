// C-07 (revisión integral, 17-dic-2026): en la app de tienda la pantalla de Pro
// dice "no disponible" y ahora tiene "Volver"; en la web no cambia.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let webPay = true
vi.mock('../../native/storePolicy.js', async (orig) => ({ ...(await orig()), canShowWebCheckout: () => webPay }))
vi.mock('../../hooks/usePlan.js', () => ({ usePlan: () => ({ isPro: false }) }))
vi.mock('../../hooks/useAccount.js', () => ({ useAccount: () => null }))
vi.mock('../../i18n/useT.js', async () => {
  const { translate } = await import('../../i18n/translate.js')
  const useT = () => {
    const lang = globalThis.__TEST_LANG || 'es'
    return { t: (key, vars) => translate(lang, key, vars), lang }
  }
  return { useT, useTFor: useT }
})
const { default: ProGate } = await import('./ProGate.jsx')
const { gateBackAction } = await import('./gateBack.js')
const { translate } = await import('../../i18n/translate.js')
const { loadLang } = await import('../../i18n/langCache.js')

const render = (lang = 'es') => {
  globalThis.__TEST_LANG = lang
  return renderToStaticMarkup(createElement(ProGate, { featureKey: 'nav.advisorMode' }, createElement('div', null, 'X')))
}

beforeAll(async () => { await Promise.all(['en', 'pt', 'de'].map(loadLang)) })
beforeEach(() => { webPay = true; globalThis.window = { location: { search: '' } } })
afterEach(() => { delete globalThis.window; delete globalThis.__TEST_LANG })

describe('ProGate en la app de tienda (C-07)', () => {
  it.each(['es', 'en', 'pt', 'de'])('%s: "no disponible" con botón Volver', (lang) => {
    webPay = false
    const html = render(lang)
    expect(html).toContain(translate(lang, 'billing.native.unavailable'))
    expect(html).toMatch(new RegExp(`data-gate-back=""[^>]*>${translate(lang, 'nav.goBack')}</button>`))
  })
  it('en la web no hay Volver (tiene la prueba y la compra)', () => {
    expect(render('es')).not.toContain('data-gate-back')
  })
})

describe('gateBackAction', () => {
  it('con una entrada propia debajo vuelve con el historial', () => {
    expect(gateBackAction({ fosPage: 'monthClose', fosDepth: 2 })).toEqual({ type: 'history' })
  })
  it('sin entrada debajo va a la raíz de la página', () => {
    const a = gateBackAction({ fosPage: 'monthClose', fosDepth: 0 })
    expect(a.type).toBe('page')
    expect(a.page).toBeTruthy()
    expect(a.page).not.toBe('monthClose')
  })
  it('sin estado conocido va a Inicio', () => {
    expect(gateBackAction(null)).toEqual({ type: 'page', page: 'dashboard' })
  })
})
