// src/pages/Settings/PeriodSetting.jsx — Ajustes › Moneda e idioma › Período
// de tus cifras (decisión 3 de Walter, 18-dic-2026). Opcional: "Mes
// calendario" es lo de siempre y queda por defecto. "Desde el día de cobro"
// (1–31) y "Quincena" cambian cómo se cuentan Disponible, el ritmo de
// Presupuestos, Cierre del mes, el filtro de Movimientos y Señales: todo pasa
// por utils/period.js. Solo guarda dos ajustes locales (periodMode y
// periodStartDay); los datos no cambian.
import { useT } from '../../i18n/useT.js'
import { periodPrefs, currentPeriodKey } from '../../utils/period.js'
import { ssub, Setting, OptionSheetRow } from './settingsUi.jsx'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

export default function PeriodSetting({ settings, updateSettings }) {
  const { t } = useT()
  const prefs = periodPrefs(settings)
  // payday con día 1 = mes calendario (periodPrefs lo normaliza): se muestra
  // lo que la persona eligió para no saltarle el selector de día.
  const mode = settings?.periodMode === 'payday' ? 'payday' : prefs.mode
  const day = Number(settings?.periodStartDay) || 25

  // El mes activo se mueve al período de hoy con el ajuste nuevo, para que las
  // cifras no queden mirando un período que ya no es el actual.
  const save = (patch) => {
    const next = { ...settings, ...patch }
    updateSettings({ ...next, activeMonth: currentPeriodKey(new Date(), periodPrefs(next)) })
  }

  return (
    <Setting id="period">
      <OptionSheetRow
        label={t('settings.period.label')}
        sub={t('settings.period.sub')}
        value={mode}
        options={[
          { value: 'calendar', label: t('settings.period.calendar') },
          { value: 'payday', label: t('settings.period.payday') },
          { value: 'quincena', label: t('settings.period.quincena') },
        ]}
        onChange={(v) => save(v === 'payday' ? { periodMode: 'payday', periodStartDay: day } : { periodMode: v })}
      />
      {mode === 'payday' && (
        <OptionSheetRow
          label={t('settings.period.day.label')}
          sub={t('settings.period.day.sub')}
          value={day}
          options={DAYS.map(n => ({ value: n, label: t('settings.period.day.option', { n }) }))}
          onChange={(v) => save({ periodMode: 'payday', periodStartDay: Number(v) })}
        />
      )}
      {mode !== 'calendar' && (
        <p style={{ ...ssub, margin: '0 0 12px' }}>
          {mode === 'payday' ? t('settings.period.note.payday', { n: day }) : t('settings.period.note.quincena')}
        </p>
      )}
    </Setting>
  )
}
