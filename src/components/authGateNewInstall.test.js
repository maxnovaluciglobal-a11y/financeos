// C-15 (revisión integral, 17-dic-2026): en la app de tienda recién instalada
// (ninguna cuenta antes en el dispositivo) la pantalla de acceso abre en "Crear
// cuenta"; con una cuenta previa, o en la web, sigue en "Iniciar sesión".
import { describe, it, expect, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { authTabFromSearch } from '../utils/deepLink.js'

let native = true
let fresh = true
vi.mock('../native/platform.js', async (orig) => ({ ...(await orig()), isNativeApp: () => native, nativePlatform: () => (native ? 'android' : null) }))
vi.mock('../core/deviceOwner.js', async (orig) => ({ ...(await orig()), isFreshDevice: () => fresh }))
vi.mock('../i18n/useT.js', async () => {
  const { translate } = await import('../i18n/translate.js')
  const useT = () => ({ t: (key, vars) => translate('es', key, vars), lang: 'es' })
  return { useT, useTFor: useT }
})
vi.mock('../core/auth.js', () => ({
  MIN_PASSWORD_LENGTH: 8,
  signUpWithPassword: vi.fn(), signInWithPassword: vi.fn(), signInWithGoogle: vi.fn(), signInWithApple: vi.fn(),
  resetPasswordForEmail: vi.fn(), resendSignupConfirmation: vi.fn(),
}))
const { default: AuthGate } = await import('./AuthGate.jsx')
const { translate } = await import('../i18n/translate.js')

const render = () => {
  globalThis.window = { location: { search: '', hash: '' } }
  return renderToStaticMarkup(createElement(AuthGate, { onAuthenticated() {} }))
}
afterEach(() => { delete globalThis.window; native = true; fresh = true })

describe('acceso en la app recién instalada (C-15)', () => {
  it('authTabFromSearch: newInstall abre en registro; un enlace explícito sigue mandando', () => {
    expect(authTabFromSearch('', '', { newInstall: true })).toBe('signup')
    expect(authTabFromSearch('', '', { newInstall: false })).toBe('login')
    expect(authTabFromSearch('')).toBe('login')
    expect(authTabFromSearch('?open=signup', '', { newInstall: false })).toBe('signup')
  })
  it('app de tienda sin cuenta previa: "Crear cuenta" primero, con "Iniciar sesión" a mano', () => {
    const html = render()
    expect(html).toContain(translate('es', 'authGate.titleSignup'))
    expect(html).toContain('data-testid="authgate-legal"')
    expect(html).toContain(translate('es', 'authGate.tabLogin'))
  })
  it('app de tienda con una cuenta previa: "Iniciar sesión"', () => {
    fresh = false
    expect(render()).not.toMatch(/id="authgate-tab-signup"[^>]*aria-selected="true"/)
  })
  it('web: "Iniciar sesión" como siempre', () => {
    native = false
    expect(render()).not.toMatch(/id="authgate-tab-signup"[^>]*aria-selected="true"/)
  })
})
