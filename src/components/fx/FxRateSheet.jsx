// src/components/fx/FxRateSheet.jsx — «Tu tasa» (benchmark LatAm P3, Fase 2,
// 2.2): qué tasa usar para pasar una moneda a la principal. Las consultadas
// (BCV, paralelo, oficial, blue, MEP, la de referencia) con su fecha, o la
// propia escrita a mano (funciona sin conexión). Se carga con lazy().
import { useEffect, useRef, useState } from 'react'
import Sheet from '../ui/Sheet.jsx'
import { useT } from '../../i18n/useT.js'
import { SOURCE_LABEL } from '../../utils/refRate.js'
import { fmtRateNumber, validRate } from '../../utils/fx.js'
import { evalAmount, usesDecimalComma } from '../../utils/converter.js'
import { currencySymbol, dateLocale, localeForCurrency } from '../../utils/index.js'
import { withFxStrings } from '../../i18n/fxcuotas/index.js'
import s from './fx.module.css'

// `cur` y `main` son las etiquetas cortas (US$, Bs., COP); `mainCode` el código
// de la moneda principal (para el formato de la tasa).
function FxRateSheet({ open, onClose, cur, main, mainCode, options = [], loading = false, current = null, onUse }) {
  const { t, lang } = useT()
  const locale = localeForCurrency(mainCode || main, lang)
  const [sel, setSel] = useState('manual')
  const [text, setText] = useState('')
  const firstRef = useRef(null)
  useEffect(() => {
    if (!open) return
    const src = current?.source && (current.source === 'manual' || options.some(o => o.source === current.source)) ? current.source : (options[0]?.source || 'manual')
    setSel(src)
    setText(current?.source === 'manual' && validRate(current.rate) ? (usesDecimalComma(locale) ? String(current.rate).replace('.', ',') : String(current.rate)) : '')
    // Al abrir: la elegida o la primera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const rateText = (r) => `${currencySymbol(mainCode || main, lang)}\u00a0${fmtRateNumber(r, locale)}`
  const day = (at) => (at ? new Date(at).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }) : t('refcur.noDate'))
  const manualRate = evalAmount(text, { decimalComma: usesDecimalComma(locale) })
  const can = sel === 'manual' ? validRate(manualRate) : options.some(o => o.source === sel)
  function use() {
    if (!can) return
    if (sel === 'manual') onUse?.({ source: 'manual', rate: Number(manualRate), at: Date.now() })
    else onUse?.(options.find(o => o.source === sel))
    onClose?.()
  }
  const name = `fx-rate-${cur}`
  return (
    <Sheet open={open} onClose={onClose} ariaLabel={t('fx.sheet.title', { cur })} maxWidth={420} initialFocusRef={firstRef} initialDetent="medium">
      <h2 className={s.title}>{t('fx.sheet.title', { cur })}</h2>
      <p className={s.sub}>{t('fx.sheet.sub', { cur, main })}</p>
      {loading && options.length === 0 && <p className={s.note} role="status">{t('fx.sheet.loading')}</p>}
      {!loading && options.length === 0 && <p className={s.note}>{t('fx.sheet.noLive')}</p>}
      <ul className={s.list} role="radiogroup" aria-label={t('fx.sheet.title', { cur })}>
        {options.map((o, i) => (
          <li key={o.source}>
            <label className={s.opt} aria-label={`${t(SOURCE_LABEL[o.source] || SOURCE_LABEL.manual)}: 1 ${cur} = ${rateText(o.rate)}, ${day(o.at)}`}>
              <input ref={i === 0 ? firstRef : undefined} type="radio" name={name} checked={sel === o.source} onChange={() => setSel(o.source)} />
              <span className={s.optText}>
                <span>{t(SOURCE_LABEL[o.source] || SOURCE_LABEL.manual)}</span>
                <span className={`num ${s.optMeta}`}>1 {cur} = {rateText(o.rate)} · {day(o.at)}</span>
              </span>
            </label>
          </li>
        ))}
        <li>
          <label className={s.opt}>
            <input ref={options.length === 0 ? firstRef : undefined} type="radio" name={name} checked={sel === 'manual'} onChange={() => setSel('manual')} />
            <span>{t('fx.sheet.manual')}</span>
          </label>
        </li>
      </ul>
      {sel === 'manual' && (
        <label className={s.manual}>
          {t('fx.sheet.manualLabel', { main, cur })}
          <input type="text" inputMode="decimal" autoComplete="off" value={text} placeholder="0" onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); use() } }} />
        </label>
      )}
      <button type="button" className="fos-btn-primary" aria-disabled={!can} onClick={use} style={{ minHeight: 48 }}>{t('fx.sheet.use')}</button>
    </Sheet>
  )
}

export default withFxStrings(FxRateSheet, null)
