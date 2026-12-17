// Hoja de alerta de precio (F4): crear o editar una alerta, desde Siguiendo
// (la campana de cada fila de Mi lista, "Nueva alerta") y desde la ficha del
// activo. Desde Mi lista (onToggle, onDelete, onPick) además se pausa, se
// elimina y se pasa a otra alerta del mismo activo o a una nueva. Muestra el precio de ahora,
// lo que falta, niveles sugeridos con tus datos (Invest alSugerencias) y las
// otras alertas del mismo activo. Guarda con onSave(prev, input), que llega
// a core/investAlerts.js (o al estado del demo). Sin símbolo escrito, ofrece
// en chips los activos que tienes o sigues (pick): un toque lo elige.
import { useEffect, useId, useRef, useState } from 'react'
import Sheet from '../../../components/ui/Sheet.jsx'
import { ALERT_CONDITIONS, conditionMet, normSymbol, suggestLevels, validateAlert, SYMBOL_RE } from '../../../utils/investAlerts.js'
import { fmtDecimal } from '../../../utils/index.js'
import { fmtPx } from '../asset/format.js'
import { currencyOf } from '../../../utils/investValuation.js'
import { useFollowT } from './dict.js'
import { alertErrorKey, focusLater, pctOrDash } from './shared.js'
import s from '../portfolio/portfolio.module.css'
import f from './follow.module.css'

// Precio en la moneda del activo. Sin moneda conocida (sufijo que no conocemos
// y sin cotización) va la cifra sola: nunca "US$" para un nivel en BRL o GBp.
export const pxOrPlain = (n, ccy) => (ccy ? fmtPx(n, ccy) : n == null || !Number.isFinite(Number(n)) ? '—' : fmtDecimal(n, Math.abs(Number(n)) > 0 && Math.abs(Number(n)) < 1 ? 4 : 2))
const condLabel = (t, a, ccy) => (a.condition === 'pct_move'
  ? t('fl.al.cond.pct_move', { pct: pctOrDash(a.threshold / 100) })
  : t(`fl.al.cond.${a.condition}`, { lvl: pxOrPlain(a.threshold, ccy) }))
export { condLabel }

export default function AlertSheet({ open, onClose, prev = null, symbol = '', lockSymbol = false, quoteOf, avgCost = null, alerts = [], onSave, onSaved, pushState = null, onToggle = null, onDelete = null, onPick = null, pick = [] }) {
  const { t } = useFollowT()
  const id = useId()
  const titleRef = useRef(null)
  const [form, setForm] = useState({ symbol: '', condition: 'above', threshold: '' })
  const [fields, setFields] = useState({})
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState({ sym: null, phase: 'idle', data: null })

  useEffect(() => {
    if (!open) return
    setForm(prev
      ? { symbol: prev.symbol, condition: prev.condition, threshold: String(prev.threshold) }
      : { symbol: normSymbol(symbol), condition: 'above', threshold: '' })
    setFields({}); setMsg(null); setBusy(false)
  }, [open, prev, symbol])

  // Precio del activo escrito (con una pausa corta mientras se escribe).
  const sym = normSymbol(form.symbol)
  useEffect(() => {
    if (!open || !quoteOf) return undefined
    if (!SYMBOL_RE.test(sym)) { setQ({ sym: null, phase: 'idle', data: null }); return undefined }
    let alive = true
    setQ(cur => (cur.sym === sym ? cur : { sym, phase: 'loading', data: null }))
    const id2 = setTimeout(async () => {
      const data = await quoteOf(sym)
      if (alive) setQ({ sym, phase: data ? 'ready' : 'none', data: data || null })
    }, 350)
    return () => { alive = false; clearTimeout(id2) }
  }, [open, sym, quoteOf])

  const quote = q.sym === sym ? q.data : null
  // Moneda de la cotización o, sin ella, la del sufijo del símbolo (.SA, .L…);
  // null si no se sabe: nunca se supone USD.
  const ccy = currencyOf(sym, quote?.currency)
  // La moneda solo se nombra en la etiqueta cuando la confirma la cotización:
  // mientras carga o sin precio, dice "en la moneda del activo".
  const ccyKnown = q.sym === sym && q.phase === 'ready' && !!quote?.currency
  const price = Number(quote?.price) > 0 ? Number(quote.price) : null
  const pct = form.condition === 'pct_move'
  const sugg = suggestLevels({ condition: form.condition, price, avgCost, low52: quote?.low52, high52: quote?.high52 })
  const v = validateAlert(form)
  const already = v.ok && quote && conditionMet(v.value.condition, v.value.threshold, quote)
  const others = alerts.filter(a => a.symbol === sym && a.id !== prev?.id)

  let hint
  if (!SYMBOL_RE.test(sym)) hint = t('fl.sheet.hint.none')
  else if (q.phase === 'loading' || q.sym !== sym) hint = t('fl.sheet.hint.loading', { t: sym })
  else if (!price) hint = t('fl.sheet.hint.noPrice', { t: sym })
  else if (pct) hint = t('fl.sheet.hint.pct', { t: sym, pct: pctOrDash(quote.changePct, { signed: true }) })
  else hint = t(`fl.sheet.hint.${form.condition}`, { t: sym, px: pxOrPlain(price, ccy) })
  // Demo sin respuesta de la API: el precio de referencia es de ejemplo. En el
  // ejemplo eso es lo esperado: "Datos de ejemplo.", sin sonar a error (I-39).
  if (price && quote?.sample) hint = `${hint} ${t('fl.sampleShort')}`

  const set = (k) => (e) => setForm(x => ({ ...x, [k]: e.target.value }))
  // Chips de tus activos: solo al crear, con el campo vacío.
  const chips = !prev && !lockSymbol && !form.symbol.trim() ? [...new Set((pick || []).map(normSymbol).filter(x => SYMBOL_RE.test(x)))].slice(0, 12) : []
  const choose = (tk) => { setForm(x => ({ ...x, symbol: tk })); focusLater(`${id}-lvl`) }
  async function submit(e) {
    e.preventDefault()
    if (!v.ok) { setFields(v.fields); setMsg(null); return }
    setFields({}); setMsg(null); setBusy(true)
    const r = await onSave(prev, v.value)
    setBusy(false)
    if (!r?.ok) {
      if (r?.fields) { setFields(r.fields); return }
      const [k, vars] = alertErrorKey(r?.error)
      setMsg(t(k, vars))
      return
    }
    onSaved?.(r, prev, v.value)
  }
  const title = prev ? t('fl.sheet.edit') : t('fl.sheet.new')
  const err = (k) => (fields[k] ? t(`fl.err.${fields[k]}`) : null)
  const desc = (k, extra) => [extra, fields[k] && `${id}-${k}-err`].filter(Boolean).join(' ') || undefined

  return (
    <Sheet open={open} onClose={onClose} ariaLabel={title} initialFocusRef={titleRef}>
      <form className={s.form} onSubmit={submit} noValidate>
        <h2 ref={titleRef} tabIndex={-1} className={s.formTitle}>{title}</h2>
        <p className={s.hint}>{t('fl.sheet.note')}</p>

        <div className={s.field}>
          <label htmlFor={`${id}-sym`} className={s.fieldLabel}>{t('fl.sheet.asset')}</label>
          <input id={`${id}-sym`} className={s.input} value={form.symbol} onChange={set('symbol')} readOnly={lockSymbol}
            autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={15} inputMode="text"
            aria-invalid={fields.symbol ? 'true' : undefined} aria-describedby={desc('symbol', `${id}-sym-hint`)} />
          <p id={`${id}-sym-hint`} className={s.hint}>{t('fl.sheet.assetHint')}</p>
          {chips.length > 0 && (
            <div className={s.actionsRow} role="group" aria-label={t('fl.sheet.pick')}>
              {chips.map(tk => <button key={tk} type="button" className={f.chip} onClick={() => choose(tk)} aria-label={t('fl.sheet.pickOne', { t: tk })}>{tk}</button>)}
            </div>
          )}
          {err('symbol') && <p id={`${id}-symbol-err`} className={s.error}>{err('symbol')}</p>}
        </div>

        <fieldset className={s.field} style={{ border: 0, margin: 0, padding: 0 }} aria-describedby={fields.condition ? `${id}-condition-err` : undefined}>
          <legend className={s.fieldLabel}>{t('fl.sheet.cond')}</legend>
          <div className={s.choices}>
            {ALERT_CONDITIONS.map(c => (
              <label key={c} className={s.check}>
                <input type="radio" name={`${id}-cond`} value={c} checked={form.condition === c} onChange={set('condition')} />
                {t(`fl.sheet.cond.${c}`)}
              </label>
            ))}
          </div>
          {err('condition') && <p id={`${id}-condition-err`} className={s.error}>{err('condition')}</p>}
        </fieldset>

        <div className={s.field}>
          <label htmlFor={`${id}-lvl`} className={s.fieldLabel}>{pct ? t('fl.sheet.levelPct') : ccyKnown ? t('fl.sheet.level', { ccy }) : t('fl.sheet.levelNoCcy')}</label>
          <input id={`${id}-lvl`} className={s.input} value={form.threshold} onChange={set('threshold')} inputMode="decimal" autoComplete="off"
            aria-invalid={fields.threshold ? 'true' : undefined} aria-describedby={desc('threshold', `${id}-lvl-hint`)} />
          <p id={`${id}-lvl-hint`} className={s.hint} role="status">{hint}{already && <> {t('fl.sheet.hint.already')}</>}</p>
          {err('threshold') && <p id={`${id}-threshold-err`} className={s.error}>{err('threshold')}</p>}
        </div>

        {sugg.length > 0 && (
          <div className={s.field}>
            <span id={`${id}-sugg`} className={s.fieldLabel}>{t('fl.sheet.sugg')}</span>
            <div className={s.actionsRow} role="group" aria-labelledby={`${id}-sugg`}>
              {sugg.map(x => (
                <button key={`${x.kind}-${x.value}`} type="button" className={s.btn} onClick={() => setForm(y => ({ ...y, threshold: String(x.value) }))}>
                  {t(`fl.sugg.${x.kind}`, { v: x.kind === 'pct' ? fmtDecimal(x.value, 0) : pxOrPlain(x.value, ccy) })}
                </button>
              ))}
            </div>
          </div>
        )}

        {others.length > 0 && (
          <div className={s.field}>
            <span className={s.fieldLabel}>{t('fl.sheet.existing', { t: sym })}</span>
            <ul className={s.preview}>
              {others.map(a => (
                <li key={a.id} style={{ alignItems: 'center' }}>
                  <span>{condLabel(t, a, ccy)}{!a.active && <> · {t('fl.al.paused')}</>}</span>
                  {onPick && <button type="button" className={s.btn} onClick={() => onPick(a)} aria-label={`${t('fl.al.edit')} · ${condLabel(t, a, ccy)}`}>{t('fl.al.edit')}</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {prev && onPick && SYMBOL_RE.test(sym) && (
          <div className={s.actionsRow}>
            <button type="button" className={s.btn} onClick={() => onPick(null)}>{t('fl.sheet.another', { t: sym })}</button>
          </div>
        )}
        {prev && (onToggle || onDelete) && (
          <div className={s.actionsRow}>
            {onToggle && <button type="button" className={s.btn} onClick={() => onToggle(prev)}>{prev.active ? t('fl.al.pause') : t('fl.al.resume')}</button>}
            {onDelete && <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => onDelete(prev)}>{t('fl.al.delete')}</button>}
          </div>
        )}

        {pushState === 'off' && !prev && <p className={s.hint}>{t('fl.sheet.pushHint')}</p>}
        {msg && <p className={s.error} role="alert">{msg}</p>}
        <div className={s.actionsRow} style={{ justifyContent: 'flex-end' }}>
          <button type="button" className={s.btn} onClick={onClose}>{t('fl.sheet.cancel')}</button>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={busy} aria-busy={busy || undefined}>
            {busy ? t('fl.sheet.saving') : t('fl.sheet.save')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
