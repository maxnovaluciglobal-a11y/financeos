// src/native/storeBilling.js — compra de Pro en la App Store con RevenueCat
// (App Store 3.1.1 / 3.1.2). Solo en la app de iOS y solo si la compilación
// trae la clave pública de RevenueCat (NATIVE_FLAGS.iapIos, storePolicy.js).
//
// Plugin: @revenuecat/purchases-capacitor (repo nativo; nombre JS "Purchases").
// Se pide por nombre con registerPlugin, como el resto de native/.
//
// Quién tiene Pro lo decide el SERVIDOR, igual que con Stripe: RevenueCat avisa
// a la función revenuecat-webhook, que emite la licencia y la deja en la cuenta
// (user_entitlements). Por eso el appUserID de RevenueCat es el id de la cuenta
// de Supabase. Después de comprar o restaurar, la app espera a que la cuenta
// tenga Pro en el servidor (waitForServerPro) y lo valida como cualquier
// licencia (validateLicense). Lo que diga el teléfono solo decide qué texto
// mostrar mientras tanto.
//
// Precios y periodos salen SIEMPRE de la tienda (priceString, subscriptionPeriod):
// nada de precios escritos a mano en la app de tienda.
import { registerPlugin } from '@capacitor/core'
import { REVENUECAT_IOS_KEY } from './storePolicy.js'

// Identificador del entitlement en RevenueCat (el mismo que lee el webhook).
export const STORE_ENTITLEMENT_ID = 'pro'

// Gestionar o cancelar la suscripción de la App Store (página de Apple).
export const APPLE_MANAGE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions'

let pluginCache = null
function defaultPlugin() {
  if (!pluginCache) pluginCache = registerPlugin('Purchases')
  return pluginCache
}

let configuredFor = null

/** Solo para tests. */
export function _resetStoreBilling() { configuredFor = null; pluginCache = null }

/**
 * Configura RevenueCat con la cuenta de la sesión (appUserID = id de Supabase).
 * Si ya estaba configurado con otra cuenta, cambia de cuenta con logIn.
 */
export async function ensureConfigured(userId, { plugin = defaultPlugin(), apiKey = REVENUECAT_IOS_KEY } = {}) {
  if (!apiKey) throw new Error('store_not_configured')
  if (!userId) throw new Error('no_session')
  if (configuredFor === userId) return
  let already = false
  try { already = (await plugin.isConfigured())?.isConfigured === true } catch { already = false }
  if (!already) {
    await plugin.configure({ apiKey, appUserID: userId })
  } else {
    const current = await plugin.getAppUserID().then(r => r?.appUserID).catch(() => null)
    if (current !== userId) await plugin.logIn({ appUserID: userId })
  }
  configuredFor = userId
}

// "P1M" / "P1Y" (ISO 8601) → 'month' | 'year'; el tipo de paquete de RevenueCat como respaldo.
export function periodOf(pkg) {
  const iso = String(pkg?.product?.subscriptionPeriod || '').toUpperCase()
  if (iso === 'P1M' || iso === 'P4W') return 'month'
  if (iso === 'P1Y' || iso === 'P12M') return 'year'
  const type = String(pkg?.packageType || '').toUpperCase()
  if (type === 'MONTHLY') return 'month'
  if (type === 'ANNUAL') return 'year'
  return null
}

/**
 * Ofertas de RevenueCat → planes para la pantalla: anual primero, después
 * mensual. Solo los de la oferta actual con periodo y precio de la tienda.
 */
export function plansFromOfferings(offerings) {
  const pkgs = offerings?.current?.availablePackages
  if (!Array.isArray(pkgs)) return []
  const out = []
  for (const pkg of pkgs) {
    const period = periodOf(pkg)
    const price = pkg?.product?.priceString
    if (!period || !price || out.some(p => p.period === period)) continue
    out.push({ id: pkg.identifier, period, price, productId: pkg.product.identifier, pkg })
  }
  return out.sort((a, b) => (a.period === b.period ? 0 : a.period === 'year' ? -1 : 1))
}

/** ¿La tienda dice que el entitlement de Pro está activo? */
export function hasActiveStoreEntitlement(customerInfo, id = STORE_ENTITLEMENT_ID) {
  return !!customerInfo?.entitlements?.active?.[id]
}

// La persona cerró la hoja de compra: no es un error que haya que mostrar.
// RevenueCat: PURCHASE_CANCELLED_ERROR = código "1"; el bridge marca userCancelled.
export function isPurchaseCancel(e) {
  if (!e) return false
  if (e.userCancelled === true || e.data?.userCancelled === true) return true
  const code = String(e.code ?? '')
  if (code === '1' || code === 'PURCHASE_CANCELLED_ERROR') return true
  const readable = String(e.readableErrorCode || e.data?.readableErrorCode || e.userInfo?.readableErrorCode || '')
  return readable === 'PURCHASE_CANCELLED' || readable === 'PURCHASE_CANCELLED_ERROR'
}

export async function loadPlans(userId, opts = {}) {
  const plugin = opts.plugin || defaultPlugin()
  await ensureConfigured(userId, { ...opts, plugin })
  return plansFromOfferings(await plugin.getOfferings())
}

/** Compra un plan. { ok, active } | { cancelled: true } | { error }. */
export async function purchasePlan(userId, plan, opts = {}) {
  const plugin = opts.plugin || defaultPlugin()
  try {
    await ensureConfigured(userId, { ...opts, plugin })
    const r = await plugin.purchasePackage({ aPackage: plan.pkg })
    return { ok: true, active: hasActiveStoreEntitlement(r?.customerInfo) }
  } catch (e) {
    if (isPurchaseCancel(e)) return { cancelled: true }
    return { error: String(e?.message || e || 'purchase_failed') }
  }
}

/** Restaura compras anteriores de este Apple ID. { ok, active } | { error }. */
export async function restorePurchases(userId, opts = {}) {
  const plugin = opts.plugin || defaultPlugin()
  try {
    await ensureConfigured(userId, { ...opts, plugin })
    const r = await plugin.restorePurchases()
    return { ok: true, active: hasActiveStoreEntitlement(r?.customerInfo) }
  } catch (e) {
    return { error: String(e?.message || e || 'restore_failed') }
  }
}

const wait = (ms) => new Promise(r => setTimeout(r, ms))

/**
 * Espera a que el servidor tenga Pro en la cuenta (el webhook de RevenueCat
 * tarda unos segundos) y lo valida como cualquier licencia. true si quedó Pro.
 */
export async function waitForServerPro(userId, { getEntitlement, validate, tries = 12, delayMs = 2500, sleep = wait } = {}) {
  for (let i = 0; i < tries; i++) {
    const ent = await getEntitlement(userId).catch(() => null)
    if (ent?.plan === 'pro' && ent.license_key && await validate(ent.license_key).catch(() => false)) return true
    if (i < tries - 1) await sleep(delayMs)
  }
  return false
}
