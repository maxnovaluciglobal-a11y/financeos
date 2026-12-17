// src/core/pushAutoAsk.js — el chequeo del pedido automático de avisos, fuera
// del JS inicial: el Shell lo carga con import() cuando se crea el primer pago
// fijo (0.3, 18-dic-2026). Las reglas están en core/pushAsk.js.
import { pushSupported, isPushEnabled, pushServerReady } from './push.js'
import { isNativeApp } from '../native/platform.js'
import { shouldAskPush, loadPushAsk } from './pushAsk.js'

/** @param {{ isDemo?: boolean, fixedCount?: number }} o */
export function autoPushAsk({ isDemo = false, fixedCount = 0 } = {}) {
  // Bloqueado en el navegador: el diálogo ya no aparecería.
  const blocked = typeof Notification !== 'undefined' && Notification.permission === 'denied'
  return shouldAskPush({
    supported: pushSupported() && !blocked, enabled: isPushEnabled(), native: isNativeApp(),
    canSave: pushServerReady(), isDemo, fixedCount, asked: loadPushAsk(),
  })
}
