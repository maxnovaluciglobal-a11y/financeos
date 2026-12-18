// src/pages/Settings/NotificationsScreen.jsx — Ajustes › Notificaciones (R10, rial #55).
// Un canal por fila con una frase de qué envía. Hoy hay un solo canal que se
// puede encender o apagar: los avisos push de este dispositivo (opt-in, ligados
// a la licencia o, desde el 12-dic-2026, a la cuenta Starter). Desde el
// 24-nov-2026, debajo, los avisos locales de tus finanzas
// (LocalAlertsSettings.jsx); en la app de tienda solo esos.
import { Suspense, useState } from 'react'
import { Btn } from '../../components/ui/index.jsx'
import StateTag from '../../components/ledger/StateTag.jsx'
import { useT } from '../../i18n/useT.js'
import { hasProEntitlement } from '../../utils/licenseValidator.js'
import { pushSupported, isPushEnabled, disablePush, pushServerReady } from '../../core/push.js'
import { requestPushPermission } from '../../core/pushPrimer.js'
import { markPushAskDone } from '../../core/pushAsk.js'
import { srow, slbl, ssub, Setting } from './settingsUi.jsx'
import { isNativeApp } from '../../native/platform.js'
// Avisos de tus finanzas (locales, 24-nov-2026): tipos y, en la app de tienda, el permiso.
import LocalAlertsSettings from './LocalAlertsSettings.jsx'
// Resumen semanal (2.5, 18-dic-2026): tarjeta del Inicio, día y aviso opcional.
import RecapSettings from '../../components/recap/RecapSettings.jsx'

export default function NotificationsScreen() {
  const { t } = useT()
  const [on, setOn]     = useState(isPushEnabled())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg]   = useState('')
  // Sin licencia también (Starter web): basta con un servidor donde guardarlos.
  const supported = pushSupported() && pushServerReady()

  async function toggle() {
    if (busy) return
    setBusy(true); setMsg('')
    try {
      if (on) {
        await disablePush()
        // Quien los apaga acá no quiere que la app se los vuelva a ofrecer sola.
        markPushAskDone()
        setOn(false)
      } else {
        // Antes del diálogo del navegador, la hoja con ejemplos.
        const r = await requestPushPermission({ source: 'settings' })
        if (r.ok) { setOn(true) }
        else if (r.error !== 'dismissed') {
          setMsg(r.error === 'permission_denied'
            ? t('settings.push.permissionDenied')
            : t('settings.push.genericError'))
        }
      }
    } finally { setBusy(false) }
  }

  const actionLabel = busy ? t('settings.sync.busy') : on ? t('settings.sync.disable') : t('settings.sync.enable')

  return (
    <div>
      {/* La app de tienda no recibe push web: ahí solo están los avisos locales. */}
      {!isNativeApp() && <Setting id="push" style={{ ...srow, borderBottom: 'none', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0, flex: '1 1 220px' }}>
          <div style={slbl}>{t('settings.push.channel.title')}</div>
          <div style={{ ...ssub, lineHeight: 1.6, marginTop: 4 }}>{t(hasProEntitlement() ? 'settings.push.channel.sends' : 'settings.push.channel.sendsStarter')}</div>
          <div style={{ marginTop: 8, fontSize: 'var(--t-footnote)' }} role="status">
            {!supported ? <StateTag tone="muted" label={t('settings.push.unsupported')} />
              : on ? <StateTag tone="ok" label={t('settings.push.state.on')} />
              : <StateTag tone="muted" label={t('settings.push.state.off')} />}
          </div>
          {msg && <div style={{ ...ssub, color: 'var(--neg)', marginTop: 8, lineHeight: 1.6 }}>{msg}</div>}
        </div>
        {supported && (
          <Btn variant="ghost" onClick={toggle} disabled={busy} aria-label={`${actionLabel} · ${t('settings.push.channel.title')}`}>
            {actionLabel}
          </Btn>
        )}
      </Setting>}
      <Suspense fallback={null}><LocalAlertsSettings /></Suspense>
      <RecapSettings />
    </div>
  )
}
