// src/components/SnoozeButton.jsx — "Posponer" de los avisos del Inicio
// (benchmark P11, 18-dic-2026). Un reloj de 44 px junto al aviso abre una hoja
// con dos opciones: hasta mañana o por una semana. Lo pospuesto se guarda en
// este dispositivo (utils/snooze.js) y se puede deshacer desde el aviso.
// Los pagos vencidos no llevan este botón.
import { useCallback, useState } from 'react'
import { AlarmClock } from 'lucide-react'
import Sheet from './ui/Sheet.jsx'
import { useApp } from '../context/AppContext.jsx'
import { useT } from '../i18n/useT.js'
import { loadSnoozes, saveSnoozes, snoozeUntil, withSnooze, isSnoozed } from '../utils/snooze.js'
import s from './snoozeButton.module.css'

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

export default function SnoozeButton({ title, onSnooze, className }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const pick = (option) => { setOpen(false); onSnooze?.(option) }
  return (
    <>
      <button type="button" className={[s.btn, className].filter(Boolean).join(' ')} aria-haspopup="dialog"
        aria-label={t('snooze.aria', { title })} title={t('snooze.action')} onClick={() => setOpen(true)}>
        <AlarmClock size={17} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} ariaLabel={t('snooze.title')} maxWidth={420}>
        <h2 className={s.title}>{t('snooze.title')}</h2>
        <p className={s.sub}>{title}</p>
        <div className={s.options}>
          <button type="button" className={s.option} onClick={() => pick('tomorrow')}>{t('snooze.tomorrow')}</button>
          <button type="button" className={s.option} onClick={() => pick('week')}>{t('snooze.week')}</button>
        </div>
        <p className={s.note}>{t('snooze.note')}</p>
      </Sheet>
    </>
  )
}
