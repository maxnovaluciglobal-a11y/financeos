// src/pages/Settings/FeaturesScreen.jsx — Ajustes › Funciones (poda P3, 30-oct-2026).
// Encender o apagar los módulos que usa una minoría. Apagado solo significa
// que no ocupa fila en "Más" ni en el riel: los datos no se tocan y vuelven
// a aparecer al encenderlo. Las cuentas de antes de la poda conservan
// Propiedades y Modo asesor; Inversiones empieza apagado en toda cuenta
// (utils/modules.js).
import { useRef, useState } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import Sheet from '../../components/ui/Sheet.jsx'
import { useT } from '../../i18n/useT.js'
import { moduleOn, setModule } from '../../utils/modules.js'
import { canShowInvestments } from '../../native/storePolicy.js'
import { srow, slbl, ssub, Switch, Setting } from './settingsUi.jsx'

export default function FeaturesScreen() {
  const { settings, updateSettings } = useApp()
  const { t } = useT()
  const [askTab, setAskTab] = useState(false)
  const toggle = (id) => {
    const on = !moduleOn(settings, id)
    updateSettings({ ...settings, ...setModule(settings, id, on) })
    // Decisión de Walter (18-dic-2026): al encender Inversiones, la pregunta de la
    // barra sale como hoja. La abre la persona con su toque, así que no pasa por
    // core/autoSheet.js (no es una hoja que salga sola).
    if (id === 'investments' && on && settings.investTab === undefined) setAskTab(true)
  }
  return (
    <div>
      <p style={{ ...ssub, fontSize: 'var(--t-subhead)', lineHeight: 1.5, margin: '0 0 6px' }}>{t('settings.features.intro')}</p>
      <Setting id="properties" style={srow}>
        <div>
          <div style={slbl} id="settings-feat-properties">{t('settings.features.properties')}</div>
          <div style={ssub}>{t('settings.features.properties.sub')}</div>
        </div>
        <Switch checked={moduleOn(settings, 'properties')} labelledBy="settings-feat-properties" onChange={() => toggle('properties')} />
      </Setting>
      <Setting id="advisor" style={srow}>
        <div>
          <div style={slbl} id="settings-feat-advisor">{t('settings.features.advisor')}</div>
          <div style={ssub}>{t('settings.features.advisor.sub')}</div>
        </div>
        <Switch checked={moduleOn(settings, 'advisor')} labelledBy="settings-feat-advisor" onChange={() => toggle('advisor')} />
      </Setting>
      {/* Gratis y sin ProGate: los datos de mercado no tienen licencia comercial (INV-1). */}
      {canShowInvestments() && <Setting id="investments" style={{ ...srow, borderBottom: 'none' }}>
        <div>
          <div style={slbl} id="settings-feat-investments">{t('settings.features.investments')}</div>
          <div style={ssub}>{t('settings.features.investments.sub')}</div>
        </div>
        <Switch checked={moduleOn(settings, 'investments')} labelledBy="settings-feat-investments" onChange={() => toggle('investments')} />
      </Setting>}
      {/* Decisión 10: el interruptor para cambiar la respuesta cuando se quiera. */}
      {canShowInvestments() && moduleOn(settings, 'investments') && <InvestTabSetting settings={settings} updateSettings={updateSettings} t={t} />}
      <InvestTabAsk open={askTab} onClose={() => setAskTab(false)} onAnswer={(v) => { updateSettings({ ...settings, ...setModule(settings, 'investments', true), investTab: v }); setAskTab(false) }} t={t} />
    </div>
  )
}

// settings.investTab: undefined = sin preguntar · true = en la barra · false = "Ahora no".
// Cerrar la hoja sin responder deja undefined: se vuelve a preguntar la próxima vez
// que se encienda el módulo, y mientras tanto el interruptor queda apagado.
export function InvestTabAsk({ open, onClose, onAnswer, t }) {
  const laterRef = useRef(null)
  return (
    <Sheet open={open} onClose={onClose} ariaLabelledby="invest-tab-ask-title" maxWidth={420} initialFocusRef={laterRef}>
      <div data-testid="invest-tab-ask">
        <h2 id="invest-tab-ask-title" style={{ fontSize: 'var(--t-title)', fontWeight: 700, margin: '0 0 6px', fontFamily: 'var(--sans)' }}>{t('settings.features.investTab.ask')}</h2>
        <p style={{ ...ssub, fontSize: 'var(--t-subhead)', lineHeight: 1.5, margin: '0 0 16px' }}>{t('settings.features.investTab.sub')}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" className="fos-btn-primary" onClick={() => onAnswer(true)}>{t('settings.features.investTab.yes')}</button>
          <button type="button" ref={laterRef} className="fos-btn-secondary" onClick={() => onAnswer(false)}>{t('settings.features.investTab.notNow')}</button>
        </div>
      </div>
    </Sheet>
  )
}

export function InvestTabSetting({ settings, updateSettings, t }) {
  const set = (v) => updateSettings({ ...settings, investTab: v })
  return (
    <Setting id="investTab" style={{ ...srow, borderBottom: 'none', borderTop: '0.5px solid var(--brd)' }}>
      <div>
        <div style={slbl} id="settings-feat-investtab">{t('settings.features.investTab')}</div>
        <div style={ssub}>{t('settings.features.investTab.sub')}</div>
      </div>
      <Switch checked={settings.investTab === true} labelledBy="settings-feat-investtab" onChange={() => set(settings.investTab !== true)} />
    </Setting>
  )
}
