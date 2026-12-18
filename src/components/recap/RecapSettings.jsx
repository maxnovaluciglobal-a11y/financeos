// src/components/recap/RecapSettings.jsx — Ajustes › Notificaciones ›
// «Resumen semanal» (2.5). settings.weeklyRecap = { card, day, notify }:
// tarjeta del Inicio encendida por defecto, lunes, aviso opcional (apagado).
// El aviso lo programa core/localAlerts/plan.js en el teléfono; en la app de
// tienda, encenderlo sin permiso abre la hoja de ejemplos (primer.js) antes
// del permiso del sistema. Nada sale del dispositivo.
import { Suspense } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { isNativeApp } from '../../native/platform.js'
import { recapPrefs } from '../../utils/weeklyRecap.js'
import { requestLocalAlerts, localAlertsSupported } from '../../core/localAlerts/primer.js'
import { srow, slbl, ssub, Switch, Setting, OptionSheetRow } from '../../pages/Settings/settingsUi.jsx'
import { RecapStringsGate } from './strings.js'

// Domingo primero, como Date#getDay; se muestran desde el lunes.
const DAYS = [1, 2, 3, 4, 5, 6, 0]

export default function RecapSettings() {
  return <Suspense fallback={null}><RecapStringsGate><Inner /></RecapStringsGate></Suspense>
}

function weekdayName(d, locale) {
  // 2023-01-01 fue domingo.
  try { return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2023, 0, 1 + d)) } catch { return String(d) }
}

function Inner() {
  const { settings, updateSettings } = useApp()
  const { t, lang } = useT()
  const prefs = recapPrefs(settings)
  const native = isNativeApp()
  const set = (patch) => updateSettings({ ...settings, weeklyRecap: { ...prefs, ...patch } })

  async function toggleNotify() {
    if (prefs.notify) return set({ notify: false })
    if (native && localAlertsSupported()) {
      const perm = await import('../../core/localAlerts/native.js').then(n => n.localPermission()).catch(() => 'unsupported')
      if (perm === 'prompt') {
        const r = await requestLocalAlerts({ source: 'recap' })
        if (!r?.ok) return
      }
    }
    set({ notify: true })
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
  return (
    <div style={{ marginTop: 8 }}>
      <h3 style={{ margin: '12px 0 2px', fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)' }}>{t('recap.settings.title')}</h3>
      <p style={{ ...ssub, margin: '0 0 6px', lineHeight: 1.6 }}>{t('recap.settings.sub')}</p>
      <Setting id="weeklyRecap" style={srow}>
        <div style={{ minWidth: 0 }}>
          <div style={slbl} id="recap-card-label">{t('recap.settings.card')}</div>
          <div style={ssub}>{t('recap.settings.card.sub')}</div>
        </div>
        <Switch checked={prefs.card} labelledBy="recap-card-label" onChange={() => set({ card: !prefs.card })} />
      </Setting>
      <OptionSheetRow label={t('recap.settings.day')} value={prefs.day} sheetTitle={t('recap.settings.day')}
        options={DAYS.map(d => ({ value: d, label: cap(weekdayName(d, lang)) }))}
        onChange={(v) => set({ day: Number(v) })} />
      <Setting id="weeklyRecapNotify" style={{ ...srow, borderBottom: 'none' }}>
        <div style={{ minWidth: 0 }}>
          <div style={slbl} id="recap-notify-label">{t('recap.settings.notify')}</div>
          <div style={ssub}>{t(native ? 'recap.settings.notify.sub' : 'recap.settings.notify.web')}</div>
        </div>
        <Switch checked={prefs.notify} labelledBy="recap-notify-label" onChange={toggleNotify} />
      </Setting>
    </div>
  )
}
