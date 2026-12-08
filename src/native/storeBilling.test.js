// Compra de la App Store (RevenueCat) y Sign in with Apple en iOS (dic-2026).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { webcrypto, createHash } from 'node:crypto'
import {
  NATIVE_FLAGS, publicRevenueCatIosKey, storePurchaseAllowed, canShowStorePurchase, canShowProMarketing,
  oauthProviders, webCheckoutAllowed,
} from './storePolicy.js'
import {
  plansFromOfferings, periodOf, hasActiveStoreEntitlement, isPurchaseCancel, ensureConfigured, purchasePlan,
  restorePurchases, waitForServerPro, _resetStoreBilling, STORE_ENTITLEMENT_ID,
} from './storeBilling.js'
import { randomNonce, sha256Hex, nativeAppleSignIn, isAppleCancel } from './appleSignIn.js'
import { outcomeMessage } from './StorePaywall.jsx'
import { es, en, pt, de } from '../i18n/withSections.js'

const cap = (platform) => ({ Capacitor: { isNativePlatform: () => platform !== 'web', getPlatform: () => platform } })
const ON = { iapReady: false, iapIos: true, appleSignIn: true, investments: true }
const OFF = { iapReady: false, iapIos: false, appleSignIn: false, investments: true }

describe('storePolicy: compra de la App Store y Apple detrás de flags', () => {
  it('sin variables de compilación todo queda apagado', () => {
    expect(NATIVE_FLAGS.iapIos).toBe(false)
    expect(NATIVE_FLAGS.appleSignIn).toBe(false)
    expect(NATIVE_FLAGS.iapReady).toBe(false)
  })
  it('solo acepta la clave PÚBLICA de RevenueCat para iOS (appl_…)', () => {
    expect(publicRevenueCatIosKey('appl_AbC123')).toBe('appl_AbC123')
    expect(publicRevenueCatIosKey('  appl_AbC123 ')).toBe('appl_AbC123')
    expect(publicRevenueCatIosKey('sk_secretkey')).toBe('')
    expect(publicRevenueCatIosKey('goog_android')).toBe('')
    expect(publicRevenueCatIosKey('')).toBe('')
    expect(publicRevenueCatIosKey(undefined)).toBe('')
  })
  it('la compra de la tienda: iOS con la clave; Android y la web no cambian', () => {
    expect(storePurchaseAllowed('ios', ON)).toBe(true)
    expect(storePurchaseAllowed('ios', OFF)).toBe(false)
    expect(storePurchaseAllowed('android', ON)).toBe(false)
    expect(storePurchaseAllowed('web', ON)).toBe(false)
    expect(storePurchaseAllowed('android', { iapReady: true })).toBe(true)
    expect(webCheckoutAllowed('ios')).toBe(false)
  })
  it('canShowStorePurchase y la etiqueta PRO siguen a la compra de iOS', () => {
    expect(canShowStorePurchase(cap('ios'), ON)).toBe(true)
    expect(canShowStorePurchase(cap('ios'), OFF)).toBe(false)
    expect(canShowStorePurchase(cap('android'), ON)).toBe(false)
    expect(canShowStorePurchase({}, ON)).toBe(false)
    expect(canShowProMarketing(cap('ios'), ON)).toBe(true)
    expect(canShowProMarketing(cap('ios'), OFF)).toBe(false)
    expect(canShowProMarketing(cap('android'), ON)).toBe(false)
  })
  it('iOS: Apple primero y Google, solo con el flag; correo siempre', () => {
    expect(oauthProviders('ios', ON)).toEqual(['apple', 'google'])
    expect(oauthProviders('ios', OFF)).toEqual([])
    expect(oauthProviders('android', OFF)).toEqual(['google'])
    expect(oauthProviders('web', ON)).toEqual(['google'])
  })
})

describe('Sign in with Apple nativo (nonce)', () => {
  it('nonce al azar de 64 hex y su SHA-256', async () => {
    const n = randomNonce(32, webcrypto)
    expect(n).toMatch(/^[0-9a-f]{64}$/)
    expect(randomNonce(32, webcrypto)).not.toBe(n)
    expect(await sha256Hex('abc', webcrypto)).toBe(createHash('sha256').update('abc').digest('hex'))
  })
  it('a Apple le manda el hash y a Supabase el nonce crudo', async () => {
    const plugin = { signIn: vi.fn(async () => ({ idToken: 'tok', givenName: 'Ana', familyName: 'Pérez' })) }
    const auth = { signInWithIdToken: vi.fn(async () => ({ error: null })), updateUser: vi.fn(async () => ({})) }
    const r = await nativeAppleSignIn({ auth }, { plugin, cryptoImpl: webcrypto })
    expect(r).toEqual({})
    const sent = plugin.signIn.mock.calls[0][0]
    expect(sent.scopes).toEqual(['EMAIL', 'FULL_NAME'])
    const { provider, token, nonce } = auth.signInWithIdToken.mock.calls[0][0]
    expect(provider).toBe('apple')
    expect(token).toBe('tok')
    expect(sent.nonce).toBe(createHash('sha256').update(nonce).digest('hex'))
    expect(sent.nonce).not.toBe(nonce)
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { full_name: 'Ana Pérez', given_name: 'Ana', family_name: 'Pérez' } })
  })
  it('cerrar la hoja no es un error; sin token o con error de Supabase sí', async () => {
    const auth = { signInWithIdToken: vi.fn(async () => ({ error: null })) }
    expect(await nativeAppleSignIn({ auth }, { plugin: { signIn: async () => { throw Object.assign(new Error('x'), { code: 'SIGN_IN_CANCELED' }) } }, cryptoImpl: webcrypto })).toEqual({ cancelled: true })
    expect(isAppleCancel({ code: '1001' })).toBe(true)
    expect(isAppleCancel({ code: '1000' })).toBe(false)
    expect((await nativeAppleSignIn({ auth }, { plugin: { signIn: async () => ({}) }, cryptoImpl: webcrypto })).error).toBe('apple_no_token')
    const bad = { signInWithIdToken: async () => ({ error: { message: 'nonces mismatch' } }) }
    expect(await nativeAppleSignIn({ auth: bad }, { plugin: { signIn: async () => ({ idToken: 't' }) }, cryptoImpl: webcrypto })).toEqual({ error: 'nonces mismatch' })
    expect(await nativeAppleSignIn(null)).toEqual({ error: 'auth_not_configured' })
  })
})

const pkg = (id, period, price, type) => ({ identifier: id, packageType: type, product: { identifier: `app.moyiq.pro.${id}`, priceString: price, subscriptionPeriod: period } })

describe('RevenueCat: planes con precio y periodo de la tienda', () => {
  it('anual primero, mensual después, sin precios inventados', () => {
    const plans = plansFromOfferings({ current: { availablePackages: [pkg('$rc_monthly', 'P1M', '4,99 US$', 'MONTHLY'), pkg('$rc_annual', 'P1Y', '39,99 US$', 'ANNUAL')] } })
    expect(plans.map(p => [p.period, p.price])).toEqual([['year', '39,99 US$'], ['month', '4,99 US$']])
    expect(plans[0].pkg.identifier).toBe('$rc_annual')
  })
  it('ignora paquetes sin periodo o sin precio y ofertas vacías', () => {
    expect(plansFromOfferings(null)).toEqual([])
    expect(plansFromOfferings({ current: null })).toEqual([])
    expect(plansFromOfferings({ current: { availablePackages: [pkg('x', 'P1W', '1 US$', 'WEEKLY'), pkg('y', 'P1M', '', 'MONTHLY')] } })).toEqual([])
    expect(periodOf({ packageType: 'ANNUAL', product: {} })).toBe('year')
  })
  it('entitlement activo y cancelación de la compra', () => {
    expect(STORE_ENTITLEMENT_ID).toBe('pro')
    expect(hasActiveStoreEntitlement({ entitlements: { active: { pro: {} } } })).toBe(true)
    expect(hasActiveStoreEntitlement({ entitlements: { active: {} } })).toBe(false)
    expect(isPurchaseCancel({ code: '1' })).toBe(true)
    expect(isPurchaseCancel({ userCancelled: true })).toBe(true)
    expect(isPurchaseCancel({ data: { readableErrorCode: 'PURCHASE_CANCELLED' } })).toBe(true)
    expect(isPurchaseCancel({ code: '2' })).toBe(false)
  })
})

describe('RevenueCat: cuenta de Supabase como appUserID', () => {
  beforeEach(() => _resetStoreBilling())
  afterEach(() => _resetStoreBilling())
  const fakePlugin = (configured = false, current = null) => ({
    isConfigured: vi.fn(async () => ({ isConfigured: configured })),
    configure: vi.fn(async () => {}),
    getAppUserID: vi.fn(async () => ({ appUserID: current })),
    logIn: vi.fn(async () => ({})),
    purchasePackage: vi.fn(async () => ({ customerInfo: { entitlements: { active: { pro: {} } } } })),
    restorePurchases: vi.fn(async () => ({ customerInfo: { entitlements: { active: {} } } })),
  })
  it('configura con el id de la cuenta una sola vez', async () => {
    const p = fakePlugin()
    await ensureConfigured('uid-1', { plugin: p, apiKey: 'appl_x' })
    await ensureConfigured('uid-1', { plugin: p, apiKey: 'appl_x' })
    expect(p.configure).toHaveBeenCalledTimes(1)
    expect(p.configure).toHaveBeenCalledWith({ apiKey: 'appl_x', appUserID: 'uid-1' })
  })
  it('si el SDK ya estaba configurado con otra cuenta, cambia con logIn', async () => {
    const p = fakePlugin(true, 'otra')
    await ensureConfigured('uid-2', { plugin: p, apiKey: 'appl_x' })
    expect(p.configure).not.toHaveBeenCalled()
    expect(p.logIn).toHaveBeenCalledWith({ appUserID: 'uid-2' })
  })
  it('sin clave o sin sesión no configura nada', async () => {
    await expect(ensureConfigured('u', { plugin: fakePlugin(), apiKey: '' })).rejects.toThrow('store_not_configured')
    await expect(ensureConfigured(null, { plugin: fakePlugin(), apiKey: 'appl_x' })).rejects.toThrow('no_session')
  })
  it('compra, cancelación y restaurar', async () => {
    const p = fakePlugin()
    expect(await purchasePlan('u', { pkg: {} }, { plugin: p, apiKey: 'appl_x' })).toEqual({ ok: true, active: true })
    p.purchasePackage.mockRejectedValueOnce({ code: '1', message: 'cancelled' })
    expect(await purchasePlan('u', { pkg: {} }, { plugin: p, apiKey: 'appl_x' })).toEqual({ cancelled: true })
    p.purchasePackage.mockRejectedValueOnce({ code: '5', message: 'store problem' })
    expect(await purchasePlan('u', { pkg: {} }, { plugin: p, apiKey: 'appl_x' })).toEqual({ error: 'store problem' })
    expect(await restorePurchases('u', { plugin: p, apiKey: 'appl_x' })).toEqual({ ok: true, active: false })
  })
  it('espera a que el servidor tenga Pro y lo valida como licencia', async () => {
    const ents = [null, { plan: 'starter' }, { plan: 'pro', license_key: 'k' }]
    const getEntitlement = vi.fn(async () => ents.shift())
    const validate = vi.fn(async () => true)
    expect(await waitForServerPro('u', { getEntitlement, validate, sleep: async () => {} })).toBe(true)
    expect(getEntitlement).toHaveBeenCalledTimes(3)
    expect(validate).toHaveBeenCalledWith('k')
    expect(await waitForServerPro('u', { getEntitlement: async () => null, validate, tries: 3, sleep: async () => {} })).toBe(false)
  })
})

describe('paywall de la tienda: mensajes y dónde aparece', () => {
  it('mensaje según tienda y servidor', () => {
    expect(outcomeMessage({ kind: 'buy', result: { cancelled: true } })).toBe(null)
    expect(outcomeMessage({ kind: 'buy', result: { error: 'x' } })).toBe('storeBilling.error')
    expect(outcomeMessage({ kind: 'buy', result: { ok: true }, serverPro: true })).toBe('storeBilling.done')
    expect(outcomeMessage({ kind: 'buy', result: { ok: true }, serverPro: false })).toBe('storeBilling.pending')
    expect(outcomeMessage({ kind: 'restore', result: { ok: true, active: false } })).toBe('storeBilling.nothingToRestore')
  })
  it('ProGate, Ajustes y Plan usan el paywall de la tienda solo con la compra de iOS, nunca Stripe', () => {
    const gate = readFileSync(new URL('../components/ui/ProGate.jsx', import.meta.url), 'utf8')
    expect(gate).toMatch(/const storePay = !webPay && canShowStorePurchase\(\)/)
    expect(gate).toMatch(/\{!webPay && !storePay && \(/)
    const card = readFileSync(new URL('../pages/Settings/UpgradeCard.jsx', import.meta.url), 'utf8')
    expect(card.indexOf('storePurchaseAllowed(nativePlatform())')).toBeLessThan(card.indexOf("t('billing.native.unavailable')"))
    const plan = readFileSync(new URL('../pages/Settings/PlanScreen.jsx', import.meta.url), 'utf8')
    expect(plan).toMatch(/const storePay = isNativeApp\(\) && canShowStorePurchase\(\)/)
    const paywall = readFileSync(new URL('./StorePaywall.jsx', import.meta.url), 'utf8')
    const code = paywall.replace(/^\s*\/\/.*$/gm, '')
    expect(code).not.toMatch(/stripe|checkoutUrl|withCheckoutLang|US\$/i)
    expect(paywall).toMatch(/storeBilling\.restore/)
    expect(paywall).toMatch(/textKey="storeBilling\.legal"/)
  })
})

describe('textos storeBilling.* (es/en/pt/de)', () => {
  const pick = (d) => Object.keys(d).filter(k => k.startsWith('storeBilling.')).sort()
  it('las 4 lenguas tienen las mismas claves y variables', () => {
    const base = pick(es)
    expect(base.length).toBeGreaterThan(15)
    const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',')
    for (const d of [en, pt, de]) {
      expect(pick(d)).toEqual(base)
      for (const k of base) expect(vars(d[k]), k).toBe(vars(es[k]))
    }
  })
  it('sin voseo ni exclamaciones; el alemán no tutea; sin precios escritos a mano', () => {
    for (const k of pick(es)) expect(es[k]).not.toMatch(/\b(podés|tenés|querés|usá|revisá|probá|vos|compraste)\b/i)
    for (const d of [es, en, pt, de]) for (const k of pick(d)) {
      expect(d[k]).not.toMatch(/[¡!]/)
      expect(d[k]).not.toMatch(/\d+[.,]\d\d/)
    }
    for (const k of pick(de)) expect(de[k]).not.toMatch(/\b(du|dein|deine|dich|dir)\b/i)
  })
})
