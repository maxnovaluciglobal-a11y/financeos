// src/pages/Subscriptions/SubRow.jsx — fila de una suscripción.
// Mismo lenguaje que Movimientos fijos (recurring.module.css): nombre arriba,
// categoría · frecuencia · próximo pago abajo, monto mensual a la derecha.
// Estado con ícono + palabra (StateTag); pausar/activar con un interruptor que
// nombra la suscripción; el chevron abre cobro real, costo anual, editar y borrar.
import { lazy, Suspense, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useT } from '../../i18n/useT.js'
import Money from '../../components/Money.jsx'
import { StateTag } from '../../components/ledger/index.js'
import { Btn } from '../../components/ui/index.jsx'
import rs from '../../components/recurring/recurring.module.css'
import { subLabel, fmtMoneyFor } from '../../utils/index.js'
import { toggleKeys, shortDate } from './subsList.js'
import s from './subscriptions.module.css'

const SubPaidMark = lazy(() => import('../../components/ahead/pageBits.jsx').then(m => ({ default: m.SubPaidMark })))

export default function SubRow({ sub, showStatus = true, monthly, annual, nextDate, overdue = false, currency, language, today, recurring, incomes, expenses, freqLabel, onToggle, onEdit, onDelete }) {
  const { t, lang } = useT()
  const [open, setOpen] = useState(false)
  const isActive = sub.status === 'active'
  const cur = sub.currency || currency
  const keys = toggleKeys(sub)
  const detailsId = `sub-${sub.id}`
  return (
    <li className={[rs.row, s.row].join(' ')}>
      <div className={[rs.body, s.body].join(' ')}>
        <div className={[rs.name, isActive ? '' : s.nameOff].join(' ')}>{sub.name}</div>
        <div className={rs.meta}>
          {/* Barrido 16-dic (P6): con el filtro "Activas" puesto, "Activa" en cada fila sobra. */}
          {showStatus && <StateTag tone={isActive ? 'ok' : 'muted'} label={isActive ? t('subs.status.active') : t('subs.status.inactive')} size={13} />}
          <span>{subLabel(sub.category, lang)}</span>
          {/* B3 (16-dic): "Mensual" sobra al lado de "/mes"; solo otras frecuencias. */}
          {sub.frequency !== 'monthly' && <span>{freqLabel}</span>}
          {/* A5 (16-dic): el cobro del mes que ya pasó sin registrar es "Vencido", como en Pagos fijos. */}
          {isActive && overdue && <span className={rs.overdue}>{t('rec.status.overdue')}</span>}
          {isActive && !overdue && nextDate && <span>{t('subs.list.next', { date: shortDate(nextDate, lang, today) })}</span>}
        </div>
        {isActive && (
          <Suspense fallback={null}>
            <SubPaidMark subId={sub.id} recurring={recurring} incomes={incomes} expenses={expenses} today={today} />
          </Suspense>
        )}
      </div>
      <div className={s.side}>
        <span className={[rs.amt, isActive ? '' : s.amtOff].join(' ')}>
          <Money>{fmtMoneyFor(monthly, cur, language)}</Money>
          <span className={s.per}>{t('subs.th.perMonth')}</span>
        </span>
        <div className={rs.right}>
        <button type="button" className={s.switch} onClick={() => onToggle(sub)}
          aria-label={t(keys.action, { name: sub.name })}>
          <span aria-hidden="true" className={[s.track, isActive ? s.trackOn : ''].join(' ')}><span className={s.knob} /></span>
        </button>
        <button type="button" className={rs.iconBtn} aria-expanded={open} aria-controls={detailsId}
          aria-label={t('subs.list.details', { name: sub.name })} onClick={() => setOpen(v => !v)}>
          <ChevronDown size={18} strokeWidth={1.7} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform var(--dur) var(--ease)' }} />
        </button>
        </div>
      </div>
      {open && (
        <div id={detailsId} className={[rs.edit, s.detail].join(' ')}>
          <div>
            <div className={s.detailRow}>
              <span className={s.detailLbl}>{t('subs.list.charge')}</span>
              <span className={s.detailVal}><Money>{fmtMoneyFor(sub.amount, cur, language)}</Money> · {freqLabel}</span>
            </div>
            <div className={s.detailRow}>
              <span className={s.detailLbl}>{t('subs.list.perYear')}</span>
              <span className={s.detailVal}><Money>{fmtMoneyFor(annual, cur, language)}</Money></span>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Btn size="sm" variant="ghost" onClick={() => onEdit(sub)} aria-label={t('ui.editItem', { name: sub.name })}>{t('subs.list.edit')}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => onDelete(sub.id)} aria-label={t('ui.deleteItem', { name: sub.name })}>{t('subs.list.delete')}</Btn>
          </div>
        </div>
      )}
    </li>
  )
}
