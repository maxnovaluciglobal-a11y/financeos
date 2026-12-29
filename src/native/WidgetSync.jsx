// src/native/WidgetSync.jsx — manda a los widgets de la app nativa lo que
// muestra el Inicio (Fase 3, 3.2). Solo se descarga dentro de la app nativa
// (App.jsx lo carga con lazy() si isNativeApp()); en la web no existe.
//
// Cuándo: al cargar los datos, después de cada cambio (con espera de
// WIDGET_DEBOUNCE_MS para no escribir en cada tecla), al pasar la app a
// segundo plano (los widgets se ven justo después) y al volver (cambió el día).
// Al desmontarse (se cierra la sesión, o el bloqueo con PIN tapa la app) deja
// el widget sin cifras (clearedWidgetSnapshot): lo que protege la app no queda
// a la vista en la pantalla de inicio. El cálculo y el contrato del JSON están
// en widgetSnapshot.js. Con un binario sin MoyiqNative.setWidgetSnapshot no
// hace nada y deja de intentar.
import { useEffect, useRef } from 'react'
import { registerPlugin } from '@capacitor/core'
import { useApp } from '../context/AppContext.jsx'
import { widgetSnapshotJson, pushWidgetSnapshot, clearedWidgetSnapshot } from './widgetSnapshot.js'
import { isLeaving } from './leaving.js'
import { logClientError } from '../utils/errorLog.js'

export const WIDGET_DEBOUNCE_MS = 1500

let plugin = null
function moyiqNative() {
  try {
    if (window.Capacitor?.isPluginAvailable?.('MoyiqNative') !== true) return null
    if (!plugin) plugin = registerPlugin('MoyiqNative')
    return plugin
  } catch { return null }
}

export default function WidgetSync() {
  const { loading, incomes, expenses, setAsides, recurring, settings } = useApp() || {}
  const data = useRef(null)
  data.current = { loading, incomes, expenses, setAsides, recurring, settings }
  const off = useRef(false)
  const last = useRef('')
  const timer = useRef(null)

  const flush = useRef(null)
  flush.current = (force = false) => {
    clearTimeout(timer.current)
    if (off.current || data.current.loading || isLeaving()) return
    const p = moyiqNative()
    if (!p) { off.current = true; return }
    let json
    try { json = widgetSnapshotJson({ ...data.current, now: new Date() }) } catch (e) {
      logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'native.widgetSnapshot' })
      return
    }
    // updatedAt cambia siempre: se compara sin él.
    const key = json.replace(/"updatedAt":"[^"]*",/, '')
    if (!force && key === last.current) return
    last.current = key
    pushWidgetSnapshot(p, json).then((r) => { if (r === 'missing') off.current = true })
  }

  useEffect(() => {
    if (loading) return undefined
    clearTimeout(timer.current)
    timer.current = setTimeout(() => flush.current(), WIDGET_DEBOUNCE_MS)
    return () => clearTimeout(timer.current)
  }, [loading, incomes, expenses, setAsides, recurring, settings])

  useEffect(() => {
    const onVis = () => flush.current(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onVis)
      clearTimeout(timer.current)
      const p = off.current ? null : moyiqNative()
      if (p) {
        const st = data.current.settings || {}
        last.current = ''
        pushWidgetSnapshot(p, JSON.stringify(clearedWidgetSnapshot({ lang: st.language || 'es', currency: st.currency || 'USD' })))
      }
    }
  }, [])

  return null
}
