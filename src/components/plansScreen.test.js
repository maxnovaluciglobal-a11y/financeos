// C-03 (18-dic-2026): la app de tienda salta la pantalla de planes mientras no haya
// compra dentro de la tienda; vuelve sola cuando NATIVE_FLAGS.iapReady se enciende.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { skipPlansScreen } from './plansScreen.js'
import { NATIVE_FLAGS } from '../native/storePolicy.js'

const native = (platform) => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => platform } })

describe('skipPlansScreen', () => {
  it('la web siempre muestra la pantalla de planes', () => {
    expect(skipPlansScreen({})).toBe(false)
    expect(skipPlansScreen({}, { ...NATIVE_FLAGS, iapReady: true })).toBe(false)
  })
  it('la app de tienda la salta mientras no exista la compra de la tienda', () => {
    expect(NATIVE_FLAGS.iapReady).toBe(false)
    expect(skipPlansScreen(native('ios'))).toBe(true)
    expect(skipPlansScreen(native('android'))).toBe(true)
    expect(skipPlansScreen(native('otra'))).toBe(true)
  })
  it('con la compra de la tienda (iapReady) la pantalla vuelve', () => {
    expect(skipPlansScreen(native('ios'), { ...NATIVE_FLAGS, iapReady: true })).toBe(false)
    expect(skipPlansScreen(native('android'), { ...NATIVE_FLAGS, iapReady: true })).toBe(false)
  })
  it('al saltarla se elige Starter en el dispositivo y en la cuenta, sin aceptar marketing', () => {
    const src = readFileSync(new URL('./LicenseGate.jsx', import.meta.url), 'utf8')
    expect(src).toMatch(/skipPlansScreen\(\) \? <StoreStarterEntry/)
    const entry = src.slice(src.indexOf('function StoreStarterEntry'), src.indexOf('async function startCheckout'))
    expect(entry).toMatch(/recordStarterChoice\(\{ userEmail, userId, lang, marketing: false, token \}\)/)
    const record = src.slice(src.indexOf('function recordStarterChoice'), src.indexOf('const STORE_TOKEN_WAIT_MS'))
    expect(record).toMatch(/acknowledgeStarter\(\)/)
    expect(record).toMatch(/setServerEntitlement\(userId, 'starter'\)/)
    expect(record).toMatch(/registerStarterLead\(email, lang, marketing === true, tk\)/)
  })
  it('antes de elegir Starter por la cuenta, la app de tienda pregunta si ya tiene Pro', () => {
    const src = readFileSync(new URL('./LicenseGate.jsx', import.meta.url), 'utf8')
    const entry = src.slice(src.indexOf('function StoreStarterEntry'), src.indexOf('async function startCheckout'))
    const restore = entry.indexOf('if (await restoreAccountPro(userId)) { onActivate(); return }')
    expect(restore).toBeGreaterThan(-1)
    expect(restore).toBeLessThan(entry.indexOf('recordStarterChoice('))
  })
  it('empezar la prueba no escribe Starter en la cuenta (borraba la licencia recién emitida)', () => {
    const src = readFileSync(new URL('./LicenseGate.jsx', import.meta.url), 'utf8')
    const started = src.slice(src.indexOf('function handleTrialStarted'), src.indexOf('function recordStarter('))
    expect(started).toMatch(/recordStarter\(\{ keepAccountPlan: true \}\)/)
    expect(src).toMatch(/if \(userId && !keepAccountPlan\) setServerEntitlement\(userId, 'starter'\)/)
  })
})
