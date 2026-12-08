// src/native/storePolicy.js — qué se puede vender y con qué se puede entrar
// según dónde corre la app.
//
// Pagos (App Store 3.1.1 y 3.1.2; Google Play, política de pagos §2 y §4):
// dentro de una app de tienda, Pro solo se puede vender con la compra de la
// tienda (StoreKit / Play Billing). La app nativa NUNCA muestra precios, botones
// ni enlaces al checkout de Stripe.
//  - iOS: compra de la App Store con RevenueCat (native/storeBilling.js,
//    docs/ios-store-billing.md). Se enciende sola cuando la compilación trae
//    la clave PÚBLICA de RevenueCat para iOS (VITE_REVENUECAT_IOS_KEY, empieza
//    con "appl_"). Sin clave, todo sigue como antes: texto neutro sin compra.
//  - Android: sin compra de la tienda todavía (`iapReady` en false).
//
// Inicio de sesión (App Store 4.8): si la app de iOS ofrece Google, tiene que
// ofrecer también Sign in with Apple. Se enciende con VITE_APPLE_SIGN_IN=1 en la
// compilación, el día que el proveedor Apple esté configurado en Supabase Auth.
// Hasta entonces iOS entra solo con correo y contraseña. En iOS Apple usa la
// hoja nativa (native/appleSignIn.js); Google, el navegador del sistema como en
// Android (native/nativeAuth.js).
//
// Inversiones (decisión del 23-nov-2026, D1 de la revisión pre-tiendas): la v1
// de Google Play y App Store sale sin Inversiones; vuelve en una v2. Con
// `investments` en false la app nativa no muestra la sección en ningún lado
// (navegación, Panorama, Patrimonio, Ajustes, enlaces ?open=invest-*, Ayuda) y
// no le pide nada al servidor de Inversiones. La web y la PWA no cambian.

import { isNativeApp, nativePlatform } from './platform.js'
import { STORE_BUILD } from './storeBuild.js'

// Clave pública de RevenueCat para iOS ("appl_…"). Cualquier otra cosa (vacía,
// una clave secreta "sk_…" pegada por error) deja la compra apagada: una clave
// secreta nunca debe viajar en el paquete de la app.
export function publicRevenueCatIosKey(value) {
  const v = String(value ?? '').trim()
  return /^appl_[A-Za-z0-9]+$/.test(v) ? v : ''
}
export const REVENUECAT_IOS_KEY = publicRevenueCatIosKey(import.meta.env.VITE_REVENUECAT_IOS_KEY)

export const NATIVE_FLAGS = Object.freeze({
  iapReady: false,                          // compra de la tienda en Android (Play Billing): todavía no
  iapIos: REVENUECAT_IOS_KEY !== '',        // compra de la App Store con RevenueCat
  appleSignIn: import.meta.env.VITE_APPLE_SIGN_IN === '1', // proveedor Apple configurado en Supabase Auth
  investments: true,   // sección Inversiones en la app de tienda (Walter, 26-nov-2026: se enciende desde la 1.0.6)
})

// ¿Van las páginas de Inversiones dentro del paquete? En la web siempre; en la
// compilación de tienda solo si la sección está encendida. Antes de esto el
// paquete de tienda las quitaba siempre (AND-5) y, con la sección encendida
// (1.0.6–1.0.7), Más › Inversiones abría Inicio sin menú ni flecha para volver.
export const INVEST_IN_BUNDLE = !STORE_BUILD || NATIVE_FLAGS.investments === true

/** ¿Se puede mostrar el checkout de Stripe (precio, botón, enlace)? */
export function webCheckoutAllowed(platform) {
  return platform === 'web'
}

/** ¿Se puede mostrar la compra de la tienda? */
export function storePurchaseAllowed(platform, flags = NATIVE_FLAGS) {
  if (platform === 'ios') return flags.iapIos === true || flags.iapReady === true
  return platform !== 'web' && flags.iapReady === true
}

// Atajo para los componentes: ¿esta instancia vende Pro con la compra de la tienda?
export function canShowStorePurchase(win = globalThis, flags = NATIVE_FLAGS) {
  return isNativeApp(win) && storePurchaseAllowed(nativePlatform(win), flags)
}

/** Proveedores de inicio de sesión externos a mostrar, en orden. */
export function oauthProviders(platform, flags = NATIVE_FLAGS) {
  if (platform === 'ios') return flags.appleSignIn ? ['apple', 'google'] : []
  if (platform === 'android') return flags.appleSignIn ? ['google', 'apple'] : ['google']
  return ['google']
}

// Atajo para los componentes: ¿esta instancia puede mostrar el checkout web?
export function canShowWebCheckout(win = globalThis) {
  return webCheckoutAllowed(nativePlatform(win))
}

/** ¿Esta plataforma muestra Inversiones? La web siempre; la app nativa, solo con el flag. */
export function investmentsAllowed(platform, flags = NATIVE_FLAGS) {
  return platform === 'web' || flags.investments === true
}

// Atajo para los componentes. Cualquier app nativa cuenta como nativa aunque
// Capacitor no diga la plataforma (nativePlatform cae a 'web' en ese caso).
export function canShowInvestments(win = globalThis, flags = NATIVE_FLAGS) {
  return isNativeApp(win) ? flags.investments === true : true
}

// Páginas de Inversiones: en la app de tienda sin Inversiones, un enlace o una
// página guardada que apunte a ellas abre Inicio.
export const INVEST_PAGES = Object.freeze(['investments', 'investAsset'])
export function storePage(page, win = globalThis) {
  return INVEST_PAGES.includes(page) && !canShowInvestments(win) ? 'dashboard' : page
}

// La etiqueta PRO es publicidad de un plan que la app de tienda no vende
// (NAT-1): sin compra de la tienda no se muestra.
export function canShowProMarketing(win = globalThis, flags = NATIVE_FLAGS) {
  if (!isNativeApp(win)) return true
  return storePurchaseAllowed(nativePlatform(win), flags)
}
