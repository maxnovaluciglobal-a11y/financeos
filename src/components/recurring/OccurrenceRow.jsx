// src/components/recurring/OccurrenceRow.jsx — una ocurrencia de un fijo.
// Previsto: ✓ confirmar · cambiar monto · omitir. Confirmado/omitido: estado.
// "Cambiar monto" confirma con otro monto "solo este mes" o, con la casilla,
// "desde ahora" (nueva entrada en el historial de la regla; el pasado no cambia).
import { sourceKey } from '../../utils/recurringLabels.js'
import { useState, useId } from 'react'
import { Check, Pencil, SkipForward, Undo2, ChevronDown, Repeat } from 'lucide-react'
import Money from '../Money.jsx'
import { useT } from '../../i18n/useT.js'
import { fmtMoney, localDateStr } from '../../utils/index.js'
import { isOverdue } from '../../utils/recurring.js'
import s from './recurring.module.css'

export function dateParts(dateStr, lang) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  let mon = '', full = dateStr
  try { mon = dt.toLocaleDateString(lang, { month: 'short' }).replace('.', '') } catch { /* idioma no soportado: queda el valor por defecto */ }
  try { full = dt.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }) } catch { /* idioma no soportado: queda el valor por defecto */ }
  return { day: d, mon, full }
}

// hideFixedTag: en la pantalla Pagos fijos, "Pago fijo"/"Ingreso fijo" en cada
// fila repite el nombre de la pantalla (Texto-UX P7, 30-nov-2026); ahí solo se
// muestra el origen cuando dice algo más (Suscripción, Cuota de deuda).
// También en Movimientos › Pagos fijos del mes (B2, 16-dic); en la hoja del mes se mantiene.
export default function OccurrenceRow({ occ, sym, onConfirm, onSkip, onUnskip, compact = false, hideFixedTag = false }) {
  const { t, lang } = useT()
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState('')
  const [fromNow, setFromNow] = useState(false)
  const uidEdit = useId()
  const p = dateParts(occ.date, lang)
  const name = occ.rule.description
  const isIncome = occ.kind === 'income'
  const pending = occ.status === 'pending'
  // UX-N12: un previsto con fecha pasada se marca "Vencido" con color de atención.
  const overdue = isOverdue(occ, localDateStr())
  const pendingLabel = t(overdue ? 'rec.status.overdue' : 'rec.status.pending')
  const showSource = !(hideFixedTag && (occ.rule.source || 'manual') === 'manual')
  // Una suscripción lleva su ícono junto a la palabra (1-dic-2026): se distingue
  // de un pago fijo propio a simple vista.
  const subIcon = occ.rule.source === 'subscription' ? <Repeat size={13} strokeWidth={1.7} aria-hidden="true" /> : null
  const signed = (v) => `${isIncome ? '+' : '−'}${fmtMoney(v, sym)}`

  function submitEdit(e) {
    e?.preventDefault?.()
    const v = Number(String(amount).replace(',', '.'))
    if (!(v > 0)) return
    onConfirm?.(occ, { amount: v, fromNow })
    setEditing(false)
  }

  // Móvil primero: a la derecha el monto y, debajo, "Confirmar" (la acción principal). Tocar
  // el nombre despliega cambiar monto / omitir — tres íconos de 44px dejaban
  // el nombre en "Federal…" a 375px.
  const expandable = pending && !compact
  return (
    <li className={s.row}>
      <div className={`${s.date} ${pending ? s.datePending : ''}`} title={p.full}>
        <span className={s.day} aria-hidden="true">{p.day}</span>
        <span className={s.mon} aria-hidden="true">{p.mon}</span>
        <span className="sr-only">{p.full}</span>
      </div>
      {expandable ? (
        <button type="button" className={`${s.body} ${s.bodyBtn}`} aria-expanded={editing} aria-controls={uidEdit}
          aria-describedby={`${uidEdit}-hint`}
          onClick={() => { setAmount(String(occ.expected || '')); setEditing(v => !v) }}>
          <span className={s.name}>{name}</span>
          {/* El nombre accesible es el texto visible (axe label-content-name-mismatch);
              la acción va como descripción. */}
          <span id={`${uidEdit}-hint`} className="sr-only">{t('rec.action.moreAria', { name })}</span>
          <span className={s.meta}>
            {showSource && <span className={s.tag}>{subIcon}{t(sourceKey(occ.rule.source, isIncome))}</span>}
            <span className={`${s.tag} ${overdue ? s.overdue : ''}`}>{pendingLabel}
              <ChevronDown size={14} strokeWidth={1.7} aria-hidden="true" style={{ transform: editing ? 'rotate(180deg)' : 'none' }} /></span>
          </span>
        </button>
      ) : (
        <div className={s.body}>
          <div className={s.name}>{name}</div>
          <div className={s.meta}>
            {showSource && <span className={s.tag}>{subIcon}{t(sourceKey(occ.rule.source, isIncome))}</span>}
            {/* Barrido 16-dic (P7): lo ya registrado lleva solo el ✓ (texto para lector y tooltip);
                las palabras quedan para los estados que piden acción. */}
            {occ.status === 'confirmed' && (() => {
              const label = t(occ.matched ? 'rec.status.matched' : 'rec.status.confirmed')
              return <span className={s.done} title={label}><Check size={14} strokeWidth={2.4} aria-hidden="true" /><span className="sr-only">{label}</span></span>
            })()}
            {occ.status === 'skipped' && <span>{t('rec.status.skipped')}</span>}
            {pending && <span className={overdue ? s.overdue : undefined}>{pendingLabel}</span>}
          </div>
        </div>
      )}
      <div className={s.right}>
        <span className={`${s.amt} ${pending ? s.amtPending : ''} ${isIncome && !pending ? s.amtIncome : ''} ${occ.status === 'skipped' ? s.skipped : ''}`}>
          <Money>{signed(occ.status === 'skipped' ? occ.expected : occ.amount)}</Money>
        </span>
        {expandable && (
          // Con la palabra a la vista (ronda 3): un ✓ verde solo se leía como
          // "ya pagado". Mismo lenguaje que "Por revisar"; el toque sigue
          // confirmando en un paso.
          // Un fijo de gasto dice "Pagado" (decisión 4, 18-dic-2026): un toque lo
          // registra con fecha de hoy y el aviso ofrece "Deshacer".
          <button type="button" className={s.confirmBtn} onClick={() => onConfirm?.(occ)}
            aria-label={t(isIncome ? 'rec.action.confirmAria' : 'rec.action.paidAria', { name })}>
            <Check size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>{t(isIncome ? 'rec.action.confirm' : 'rec.action.paid')}</span>
          </button>
        )}
        {occ.status === 'skipped' && onUnskip && !compact && (
          <button type="button" className={s.iconBtn} onClick={() => onUnskip(occ)}
            aria-label={t('rec.action.unskipAria', { name })} title={t('rec.action.unskip')}>
            <Undo2 size={17} strokeWidth={1.7} aria-hidden="true" />
          </button>
        )}
      </div>
      {editing && expandable && (
        <form id={uidEdit} className={s.edit} onSubmit={submitEdit}>
          <label className={s.editLabel} htmlFor={`${uidEdit}-amt`}>{t('rec.edit.amount')}</label>
          <input id={`${uidEdit}-amt`} type="number" inputMode="decimal" min="0" step="any" value={amount}
            onChange={e => setAmount(e.target.value)} />
          <label className={s.check}>
            <input type="checkbox" checked={fromNow} onChange={e => setFromNow(e.target.checked)} />
            {t('rec.edit.fromNow')}
          </label>
          <div className={s.editActions}>
            <button type="submit" className={s.btnSmall}><Pencil size={14} strokeWidth={1.7} aria-hidden="true" />{t('rec.edit.save')}</button>
            <button type="button" className={s.btnSmall} onClick={() => { setEditing(false); onSkip?.(occ) }}>
              <SkipForward size={14} strokeWidth={1.7} aria-hidden="true" />{t('rec.action.skip')}
            </button>
          </div>
        </form>
      )}
    </li>
  )
}
