// src/native/deviceTraces.js — al salir de la cuenta, en la app de tienda, no
// queda nada de ella fuera de la app: ni avisos ya programados (el sistema los
// entrega aunque la sesión esté cerrada, hasta 14 días después y con montos) ni
// cifras en el widget. Lo llama core/auth.js con import(): en la web no se baja.
import { registerPlugin } from '@capacitor/core'
import { cancelLocal } from '../core/localAlerts/native.js'
import { setLeaving } from './leaving.js'
import { clearedWidgetSnapshot, pushWidgetSnapshot } from './widgetSnapshot.js'

// Salir nunca espera a un plugin que no responde.
export const CLEAR_TIMEOUT_MS = 1500

async function clearWidget() {
  if (globalThis.Capacitor?.isPluginAvailable?.('MoyiqNative') !== true) return
  const lang = globalThis.document?.documentElement?.lang?.slice(0, 2) || 'es'
  await pushWidgetSnapshot(registerPlugin('MoyiqNative'), JSON.stringify(clearedWidgetSnapshot({ lang })))
}

/** Nunca lanza. Mientras dura la salida nadie vuelve a programar ni a escribir. */
export async function clearDeviceTraces() {
  setLeaving(true)
  let timer
  await Promise.race([
    Promise.allSettled([cancelLocal(), clearWidget()]),
    new Promise(r => { timer = setTimeout(r, CLEAR_TIMEOUT_MS) }),
  ])
  clearTimeout(timer)
}
