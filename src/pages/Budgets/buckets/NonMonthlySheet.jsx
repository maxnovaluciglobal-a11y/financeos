// src/pages/Budgets/buckets/NonMonthlySheet.jsx — alta y edición de un gasto
// no mensual: nombre, monto al año y meses en que vence (bucketsModel.js).
import { useState } from 'react'
import Sheet from '../../../components/ui/Sheet.jsx'
import { Alert } from '../../../components/ui/index.jsx'
import { useT } from '../../../i18n/useT.js'
import { monthShortName } from '../../../utils/index.js'
import { buildNonMonthly } from './bucketsModel.js'
import b from './buckets.module.css'

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

export default function NonMonthlySheet({ item, currency, onClose, onSave, onDelete }) {
  const { t } = useT()
  const [name, setName] = useState(item?.name || '')
  const [amount, setAmount] = useState(item ? String(item.amount) : '')
  const [months, setMonths] = useState(() => new Set(item?.months || []))
  const [err, setErr] = useState('')
  const title = t(item ? 'bk.form.edit' : 'bk.form.new')
  const toggle = (mo) => setMonths(prev => { const n = new Set(prev); n.has(mo) ? n.delete(mo) : n.add(mo); return n })
  function submit(e) {
    e.preventDefault()
    const it = buildNonMonthly({ id: item?.id, name, amount, months: [...months] })
    if (!it) { setErr(t('bk.form.err')); return }
    onSave(it)
  }
  return (
    <Sheet open onClose={onClose} ariaLabel={title}>
      <h2 className={b.sheetTitle}>{title}</h2>
      {err && <Alert type="danger">{err}</Alert>}
      <form className={b.form} onSubmit={submit} noValidate>
        <label htmlFor="nm-name">{t('bk.form.name')}</label>
        <input id="nm-name" type="text" value={name} maxLength={60} placeholder={t('bk.form.namePh')} autoComplete="off"
          onChange={e => setName(e.target.value)} />
        <label htmlFor="nm-amount">{t('bk.form.amount', { currency })}</label>
        <input id="nm-amount" type="text" inputMode="decimal" value={amount} placeholder="0" autoComplete="off"
          onChange={e => setAmount(e.target.value)} />
        <fieldset className={b.months}>
          <legend>{t('bk.form.months')}</legend>
          <div className={b.monthGrid}>
            {MONTHS.map(mo => (
              <button key={mo} type="button" className={b.monthChip} aria-pressed={months.has(mo)} onClick={() => toggle(mo)}>
                {monthShortName(mo - 1)}
              </button>
            ))}
          </div>
          <p className={b.note}>{t('bk.form.hint')}</p>
        </fieldset>
        <div className={b.formActions}>
          {item && <button type="button" className="fos-btn-secondary" onClick={() => onDelete(item)}>{t('bk.form.delete')}</button>}
          <button type="submit" className="fos-btn-primary">{t('bk.form.save')}</button>
        </div>
      </form>
    </Sheet>
  )
}
