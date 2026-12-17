// src/components/useSnoozes.js — estado de "Posponer" (benchmark P11, 18-dic-2026).
// Separado de SnoozeButton.jsx para que el botón (con su hoja) se cargue aparte
// del JS inicial (scripts/bundleBudget.js); el estado sí hace falta al pintar.
import { useCallback, useState } from 'react'
import { useApp } from '../context/AppContext.jsx'
import { useT } from '../i18n/useT.js'
import { loadSnoozes, saveSnoozes, snoozeUntil, withSnooze, isSnoozed } from '../utils/snooze.js'

/** Estado de lo pospuesto + acciones con aviso y "Deshacer". */
export function useSnoozes() {
  const app = useApp()
  const { t } = useT()
  const [map, setMap] = useState(loadSnoozes)
  const apply = useCallback((keys, until) => {
    setMap(prev => {
      const next = withSnooze(prev, keys, until)
      saveSnoozes(next)
      return next
    })
  }, [])
  const snooze = useCallback((keys, option) => {
    apply(keys, snoozeUntil(option))
    app?.showToast?.(t(option === 'week' ? 'snooze.done.week' : 'snooze.done.tomorrow'), 'ok',
      { label: t('common.undo'), onAction: () => apply(keys, null) })
  }, [apply, app, t])
  const snoozed = useCallback((key) => isSnoozed(map, key), [map])
  return { snoozed, snooze }
}
