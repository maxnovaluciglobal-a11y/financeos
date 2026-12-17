// src/components/plansScreen.js — ¿se muestra la pantalla de planes (LicenseGate)?
//
// C-03 (18-dic-2026, decisión de Walter): en la app de tienda, mientras no exista
// la compra dentro de la tienda, la pantalla de planes es un toque obligatorio que
// no decide nada (una sola tarjeta «Starter · Gratis»). Se salta: la cuenta queda
// en Starter (acknowledgeStarter + setServerEntitlement 'starter', y el registro
// del lead de Starter sin consentimiento de marketing) y se pasa directo al
// onboarding.
//
// La única llave es NATIVE_FLAGS.iapReady (native/storePolicy.js): el día que la
// compra de la tienda esté integrada (~6-ene-2027) se enciende y esta pantalla
// vuelve sola en la app de tienda, sin tocar nada más. La web no cambia.
import { isNativeApp, nativePlatform } from '../native/platform.js'
import { NATIVE_FLAGS, storePurchaseAllowed } from '../native/storePolicy.js'

export function skipPlansScreen(win = globalThis, flags = NATIVE_FLAGS) {
  if (!isNativeApp(win)) return false
  return !storePurchaseAllowed(nativePlatform(win), flags)
}
