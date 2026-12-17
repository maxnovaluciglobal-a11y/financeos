// src/pages/Settings/AdvancedScreen.jsx — Ajustes › Avanzado (R10).
// Registro de errores, reiniciar la guía inicial e instalar como app.
// "Reemplazar por datos de ejemplo" pasó a Zona de riesgo (C-14, 17-dic-2026):
// borra los datos reales y no podía estar junto al registro de errores.
import { useApp } from '../../context/AppContext.jsx'
import { Btn } from '../../components/ui/index.jsx'
import { useT } from '../../i18n/useT.js'
import { isNativeApp } from '../../native/platform.js'
import DiagnosticsRow from './DiagnosticsRow.jsx'
import { srow, slbl, ssub, Setting } from './settingsUi.jsx'

export default function AdvancedScreen({ install }) {
  const { settings, updateSettings } = useApp()
  const { t } = useT()
  const { prompt: installPrompt, installed, isIOS, isStandalone, onInstall } = install

  return (
    <div>
      <Setting id="diagnostics">
        <DiagnosticsRow rowStyle={srow} labelStyle={slbl} subStyle={ssub} />
      </Setting>
      <Setting id="onboarding" style={srow}>
        <div><div style={slbl}>{t('settings.resetOnboarding.label')}</div><div style={ssub}>{t('settings.resetOnboarding.sub')}</div></div>
        <Btn variant="ghost" size="sm" onClick={()=>updateSettings({...settings,onboardingDone:false})}>{t('settings.resetOnboarding.btn')}</Btn>
      </Setting>
      {/* App de tienda: ya es una app; "Instalar como app" es de la PWA (I11). */}
      {!isNativeApp() && <Setting id="install" style={{ ...srow, borderBottom: 'none' }}>
        <div>
          <div style={slbl}>{t('settings.install.title')}</div>
          <div style={ssub}>
            {installed ? t('settings.install.installed.sub')
              : isIOS && !isStandalone ? t('settings.install.iosInstructions')
              : installPrompt ? t('settings.install.pending.sub')
              : t('settings.group.advanced.installUnavailable')}
          </div>
        </div>
        {!installed && !isIOS && installPrompt && <Btn variant="ghost" size="sm" onClick={onInstall}>{t('settings.install.btn')}</Btn>}
      </Setting>}
    </div>
  )
}
