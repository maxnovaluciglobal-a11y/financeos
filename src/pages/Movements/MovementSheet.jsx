// src/pages/Movements/MovementSheet.jsx — detalle de un gasto o un ingreso (UI-M3, B3a)
// Tocar una fila abre esta hoja: cifra, nombre, datos y las dos acciones
// (editar, eliminar). Así la fila queda limpia, sin lápiz ni ✕ a la vista.
// kind='income': los mismos campos que la edición de la página de Ingresos
// (fuente, monto, fecha, categoría); el borrado usa el mismo Deshacer.

import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Pencil, Trash2, Wand2 } from 'lucide-react'
import Sheet from '../../components/ui/Sheet.jsx'
import Amount from '../../components/Amount.jsx'
import CategoryIcon from '../../components/CategoryIcon.jsx'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useT } from '../../i18n/useT.js'
import { catName, expSubcatLabel, methodLabel, dateLocale, recurrenceLabel } from '../../utils/index.js'
import s from './movements.module.css'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import { suggestMatch, recordText } from '../../utils/categoryRules.js'
import { isUncategorized, markReviewed } from '../../utils/review.js'
// "Aplicar siempre a «Uber»": la hoja de la regla se carga al tocar.
import { withCategoryStrings } from '../../i18n/categories/index.js'
const RuleSheet = lazy(() => import('../../components/categories/RuleSheet.jsx'))
// Fase 2 (benchmark 18-dic-2026): moneda del movimiento con la tasa usada
// (2.2) y "Cuota 3 de 6" de una compra en cuotas (2.3). Editar o borrar una
// cuota cambia también las que faltan; las ya pasadas quedan.
import { useApp } from '../../context/AppContext.jsx'
import Money, { useMoney } from '../../components/Money.jsx'
import { currencyChoices, fxFields, fxOptions, isForeign, resolveFx, toMain, validRate, withoutFx } from '../../utils/fx.js'
import { isInstallment, planRows, futureSiblings, siblingUpdates } from '../../utils/installments.js'
import { evalAmount, usesDecimalComma } from '../../utils/converter.js'
import { currencyDecimals, fmtMoney, fmtMoneyFor, localDateStr, localeForCurrency } from '../../utils/index.js'
import { currencyOptionLabel } from '../shared/constants.js'
import { curShort, fxRateLine } from '../../components/fx/fxText.js'
import { withFxStrings } from '../../i18n/fxcuotas/index.js'
import fxs from '../../components/fx/fx.module.css'

const readLocal = (k) => { try { return localStorage.getItem(k) } catch { return null } }

function fullDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return iso || ''
  try { return new Intl.DateTimeFormat(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d)) }
  catch { return iso }
}

function MovementSheet({ expense, open = true, startEditing = false, kind = 'expense', sym, categories, subcats = {}, onClose, onSave, onDelete }) {
  // El movimiento se conserva mientras la hoja baja: al cerrar, el padre lo vacía.
  const kept = useRef(expense)
  if (expense) kept.current = expense
  const e = kept.current
  const income = kind === 'income'
  const { t, lang } = useT()
  const [editing, setEditing] = useState(false)
  const [f, setF] = useState({})
  const firstField = useRef(null)
  const editBtn = useRef(null)
  const [ruleOpen, setRuleOpen] = useState(false)
  const app = useApp() || {}
  const { m } = useMoney()
  const mainCode = app.settings?.currency || 'CLP'
  const today = localDateStr()

  useEffect(() => { setEditing(false) }, [e?.id])
  // Deslizar la fila → "Editar" abre directo el formulario.
  useEffect(() => { if (startEditing && expense) startEdit() }, [startEditing, expense?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- startEdit lee el movimiento actual
  useEffect(() => { if (editing) setTimeout(() => firstField.current?.focus(), 30) }, [editing])

  function startEdit() {
    const fxOn = isForeign(e)
    setF({
      description: (income ? e.source : e.description) || '', amount: fxOn ? e.origAmount : e.amount, date: e.date, category: e.category, subcategory: e.subcategory || '',
      cur: fxOn ? e.origCurrency : mainCode, rate: fxOn ? String(e.fxRate) : '', src: fxOn ? e.fxSource : null, at: fxOn ? e.fxAt : null,
    })
    setEditing(true)
  }
  // Otra moneda al editar: la tasa sale de «tu tasa» (caché, sin red) o se escribe.
  function changeCur(c) {
    if (c === mainCode) { setF(p => ({ ...p, cur: c, rate: '', src: null, at: null })); return }
    const same = isForeign(e) && e.origCurrency === c
    const r = same ? { rate: e.fxRate, source: e.fxSource, at: e.fxAt } : resolveFx(app.settings || {}, c, fxOptions(c, mainCode, readLocal))
    setF(p => ({ ...p, cur: c, rate: r ? String(r.rate) : '', src: r?.source || null, at: r?.at || null }))
  }
  if (!e) return null
  const ruleMatch = onSave ? suggestMatch(recordText(e)) : ''
  const inst = !income && isInstallment(e)
  const rows = inst ? planRows(app.expenses, e) : []
  const editCur = f.cur || mainCode
  const editForeign = editing && editCur !== mainCode
  const rateNum = editForeign ? evalAmount(String(f.rate || ''), { decimalComma: usesDecimalComma(localeForCurrency(mainCode, lang)) }) : null
  const valid = f.description?.trim() && Number(f.amount) > 0 && (!editForeign || validRate(rateNum))
  const mainAmount = editForeign && validRate(rateNum) ? toMain(f.amount, rateNum, currencyDecimals(mainCode)) : Number(f.amount)
  const save = async () => {
    if (!valid) return
    const base = { amount: mainAmount, date: f.date || e.date, category: f.category || e.category }
    let out = income
      ? { ...e, ...base, source: f.description.trim() }
      : { ...e, ...base, description: f.description.trim(), subcategory: f.subcategory ?? '' }
    // 2.2: en otra moneda se guardan el original y la tasa; en la principal, nada.
    if (editForeign) {
      const same = isForeign(e) && e.origCurrency === editCur && Number(e.fxRate) === Number(rateNum)
      out = { ...out, ...fxFields({ origAmount: Number(f.amount), currency: editCur, fx: same || f.src ? { rate: rateNum, source: same ? e.fxSource : f.src, at: same ? e.fxAt : f.at } : { rate: rateNum, source: 'manual', at: Date.now() } }) }
    } else out = withoutFx(out)
    // Elegir otra categoría es revisarlo: sale de "Por revisar" (utils/review.js).
    const final = base.category !== e.category ? markReviewed(out, { category: base.category }) : out
    await onSave?.(final)
    // 2.3: las cuotas que faltan toman los mismos cambios (las pasadas no).
    if (inst && app.updateExpense) for (const r of siblingUpdates(app.expenses, e, final, today)) await app.updateExpense(r)
    setEditing(false)
    onClose()
  }
  // Borrar una cuota borra también las que faltan, con un solo "Deshacer".
  const remove = () => {
    if (inst && app.deleteWithUndo) {
      app.deleteWithUndo('expenses', e, t('cuotas.deleted'), t('common.undo'), futureSiblings(app.expenses, e, today).map(item => ({ store: 'expenses', item })))
    } else onDelete?.(e)
    onClose()
  }
  const planTotal = rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)

  return (
    <Sheet open={open} onClose={onClose} ariaLabel={t(income ? 'movl.isheet.title' : 'movl.sheet.title')} initialFocusRef={editBtn}>
      {!editing ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CategoryIcon category={e.category} size={32} />
            <span style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)', color: 'var(--tm)' }}>{catName(e.category, lang)}</span>
          </div>
          <div className={income ? `${s.sheetAmt} ${s.rowAmtIn}` : s.sheetAmt}>
            <Amount value={(income ? 1 : -1) * Math.abs(Number(e.amount) || 0)} sym={sym} plus={income} hero />
          </div>
          <h2 className={s.sheetName}>{(income ? e.source : e.description) || catName(e.category, lang)}</h2>
          <dl className={s.facts}>
            <div><dt>{t('movl.sheet.date')}</dt><dd>{fullDate(e.date)}</dd></div>
            <div><dt>{t('movl.sheet.category')}</dt><dd>{catName(e.category, lang)}{e.subcategory ? ` › ${expSubcatLabel(e.subcategory, lang)}` : ''}</dd></div>
            {e.method && <div><dt>{t('movl.sheet.method')}</dt><dd>{methodLabel(e.method, lang)}</dd></div>}
            {inst && (
              <div><dt>{t('cuotas.detail.plan')}</dt><dd>
                {t('cuotas.detail.value', { n: e.inst.n, of: e.inst.of, total: m(fmtMoney(planTotal, sym)) })}
                <br /><span className={fxs.optMeta}>{t(e.inst.free ? 'cuotas.detail.free' : 'cuotas.detail.interest')}</span>
              </dd></div>
            )}
            {isForeign(e) && (
              <div><dt>{t('fx.detail.orig')}</dt><dd>
                <span className="num"><Money>{fmtMoneyFor(e.origAmount, e.origCurrency, lang)}</Money></span>
                <br /><span className={fxs.optMeta}>{fxRateLine(e, { t, lang, mainCode })}</span>
              </dd></div>
            )}
            {income && e.recurrence && e.recurrence !== 'Único' && <div><dt>{t('movl.isheet.recurrence')}</dt><dd>{recurrenceLabel(e.recurrence, lang)}</dd></div>}
            {!income && e.type && <div><dt>{t('movl.sheet.type')}</dt><dd>{e.type === 'Deseo' ? t('mov.form.typeWant') : t('mov.form.typeNeed')}</dd></div>}
            {e.recurringId && <div><dt>{t('movl.sheet.origin')}</dt><dd>{t(income ? 'movl.isheet.recurring' : 'movl.sheet.recurring')}</dd></div>}
            {e.inv && <div><dt>{t('movl.sheet.origin')}</dt><dd><InlineIcon kind="investment" size={13} />{t('movl.sheet.investment')}</dd></div>}
            {e.project && <div><dt>{t('mov.form.project')}</dt><dd>{e.project}</dd></div>}
            {e.notes && <div><dt>{t('movl.sheet.notes')}</dt><dd>{e.notes}</dd></div>}
          </dl>
          <div className={s.actions}>
            {onSave && (
              <button ref={editBtn} type="button" className="fos-btn-secondary" onClick={startEdit}>
                <Pencil size={16} strokeWidth={1.7} aria-hidden="true" />{t('movl.sheet.edit')}
              </button>
            )}
            {onDelete && (
              <button type="button" className="fos-btn-secondary" style={{ color: 'var(--red)' }} onClick={remove}>
                <Trash2 size={16} strokeWidth={1.7} aria-hidden="true" />{t('movl.sheet.delete')}
              </button>
            )}
          </div>
          {inst && onDelete && <p className={fxs.hint}>{t('cuotas.delete.hint')}</p>}
          {ruleMatch && !isUncategorized(e) && (
            <button type="button" className="fos-link" onClick={() => setRuleOpen(true)} aria-haspopup="dialog"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 8, fontSize: 'var(--t-subhead)' }}>
              <Wand2 size={16} strokeWidth={1.7} aria-hidden="true" />{t('crules.applyAlways', { match: ruleMatch })}
            </button>
          )}
          {ruleOpen && (
            <Suspense fallback={null}>
              <RuleSheet onClose={() => setRuleOpen(false)} initial={{ match: ruleMatch, category: e.category, kind: income ? 'income' : 'expense' }} />
            </Suspense>
          )}
        </>
      ) : (
        <form onSubmit={(ev) => { ev.preventDefault(); save() }}>
          <h2 className={s.sheetName}>{t(income ? 'movl.isheet.editTitle' : 'movl.sheet.editTitle')}</h2>
          <div className={s.editGrid}>
            <label>{t(income ? 'income.form.source' : 'mov.form.desc')}
              <input ref={firstField} type="text" value={f.description} placeholder={t('mov.edit.descPh')}
                onChange={(ev) => setF((p) => ({ ...p, description: ev.target.value }))} />
            </label>
            <label>{inst ? t('cuotas.edit.amount', { sym: editForeign ? curShort(editCur, lang) : sym }) : editForeign ? t('fx.edit.amount', { cur: curShort(editCur, lang) }) : t('mov.form.amount', { sym })}
              <input type="number" inputMode="decimal" min="0" step="any" value={f.amount}
                onChange={(ev) => setF((p) => ({ ...p, amount: ev.target.value }))} />
            </label>
            <label>{t('fx.edit.currency')}
              <SheetSelect value={editCur} onChange={(ev) => changeCur(ev.target.value)}>
                {currencyChoices(mainCode).map((c) => <option key={c} value={c}>{currencyOptionLabel(c, lang)}</option>)}
              </SheetSelect>
            </label>
            {editForeign && (
              <label>{t('fx.edit.rate', { main: curShort(mainCode, lang), cur: curShort(editCur, lang) })}
                <input type="text" inputMode="decimal" autoComplete="off" value={f.rate}
                  onChange={(ev) => setF((p) => ({ ...p, rate: ev.target.value, src: 'manual', at: Date.now() }))} />
              </label>
            )}
            <label>{t('mov.form.date')}
              <input type="date" value={f.date} onChange={(ev) => setF((p) => ({ ...p, date: ev.target.value }))} />
            </label>
            <label>{t('mov.form.category')}
              <SheetSelect value={f.category} onChange={(ev) => setF((p) => ({ ...p, category: ev.target.value, subcategory: '' }))}>
                {categories.map((c) => <option key={c} value={c}>{catName(c, lang)}</option>)}
              </SheetSelect>
            </label>
            {!income && (
              <label>{t('mov.form.subcat')}
                <SheetSelect value={f.subcategory} onChange={(ev) => setF((p) => ({ ...p, subcategory: ev.target.value }))}>
                  <option value="">{t('mov.edit.subcatNone')}</option>
                  {(subcats[f.category] || []).map((sc) => <option key={sc} value={sc}>{expSubcatLabel(sc, lang)}</option>)}
                </SheetSelect>
              </label>
            )}
          </div>
          {editForeign && validRate(rateNum) && Number(f.amount) > 0 && (
            <p className={fxs.hint} aria-live="polite">{t('fx.edit.converted', { amount: m(fmtMoney(mainAmount, sym)) })}</p>
          )}
          {inst && <p className={fxs.hint}>{t('cuotas.edit.hint')}</p>}
          <div className={s.actions} style={editForeign || inst ? { marginTop: 12 } : undefined}>
            <button type="button" className="fos-btn-secondary" onClick={() => setEditing(false)}>{t('common.cancel')}</button>
            <button type="submit" className="fos-btn-primary" disabled={!valid}>{t('mov.edit.save')}</button>
          </div>
        </form>
      )}
    </Sheet>
  )
}

export default withFxStrings(withCategoryStrings(MovementSheet, null), null)
