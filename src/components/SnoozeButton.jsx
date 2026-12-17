// src/components/SnoozeButton.jsx — "Posponer" de los avisos del Inicio
// (benchmark P11, 18-dic-2026). Un reloj de 44 px junto al aviso abre una hoja
// con dos opciones: hasta mañana o por una semana. Lo pospuesto se guarda en
// este dispositivo (utils/snooze.js) y se puede deshacer desde el aviso.
// Los pagos vencidos no llevan este botón.
import { useState } from 'react'
import { AlarmClock } from 'lucide-react'
import Sheet from './ui/Sheet.jsx'
import { useT } from '../i18n/useT.js'
import s from './snoozeButton.module.css'
import { LateStringsGate } from '../i18n/late/strings.js'


export default function SnoozeButton(props) {
  return <LateStringsGate><SnoozeButtonInner {...props} /></LateStringsGate>
}

function SnoozeButtonInner({ title, onSnooze, className }) {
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
