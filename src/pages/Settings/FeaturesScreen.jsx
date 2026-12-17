// src/pages/Settings/FeaturesScreen.jsx — Ajustes › Funciones (poda P3, 30-oct-2026).
// Encender o apagar los módulos que usa una minoría. Apagado solo significa
// que no ocupa fila en "Más" ni en el riel: los datos no se tocan y vuelven
// a aparecer al encenderlo. Las cuentas de antes de la poda conservan
// Propiedades y Modo asesor; Inversiones empieza apagado en toda cuenta
// (utils/modules.js).
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { moduleOn, setModule } from '../../utils/modules.js'
import { canShowInvestments } from '../../native/storePolicy.js'
import { srow, slbl, ssub, Switch, Setting } from './settingsUi.jsx'

export default function FeaturesScreen() {
  const { settings, updateSettings } = useApp()
  const { t } = useT()
  const toggle = (id) => updateSettings({ ...settings, ...setModule(settings, id, !moduleOn(settings, id)) })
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
      {/* Decisión 10 (18-dic-2026): con Inversiones encendido se pregunta UNA vez si
          va en la barra (en lugar de Presupuestos). Es una pregunta en la misma
          pantalla donde se encendió, no una hoja que salga sola: no compite con
          las hojas automáticas (core/autoSheet.js). Respondida, queda como
          interruptor para cambiarla cuando se quiera. */}
      {canShowInvestments() && moduleOn(settings, 'investments') && <InvestTabSetting settings={settings} updateSettings={updateSettings} t={t} />}
    </div>
  )
}

// settings.investTab: undefined = sin preguntar · true = en la barra · false = "Ahora no".
export function InvestTabSetting({ settings, updateSettings, t }) {
  const set = (v) => updateSettings({ ...settings, investTab: v })
  if (settings.investTab === undefined) {
    return (
      <div role="group" aria-labelledby="settings-feat-investtab-ask" data-testid="invest-tab-ask"
        style={{ ...srow, flexDirection: 'column', alignItems: 'stretch', borderBottom: 'none', borderTop: '0.5px solid var(--brd)' }}>
        <div>
          <div style={slbl} id="settings-feat-investtab-ask">{t('settings.features.investTab.ask')}</div>
          <div style={ssub}>{t('settings.features.investTab.sub')}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" className="fos-btn-primary" style={{ width: 'auto', flex: 1 }} onClick={() => set(true)}>{t('settings.features.investTab.yes')}</button>
          <button type="button" className="fos-btn-secondary" style={{ width: 'auto', flex: 1 }} onClick={() => set(false)}>{t('settings.features.investTab.notNow')}</button>
        </div>
      </div>
    )
  }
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
