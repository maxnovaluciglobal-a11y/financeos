// src/pages/Investments/hoy/GainSources.jsx — "¿De dónde viene tu ganancia?"
// en la tarjeta "Cómo se reparte" de Resumen (benchmark 18-dic-2026, P2, y
// decisión 9 de Walter). Plegado; al abrir: precio, dividendos y efecto del
// dólar en la moneda de la persona, y el total (la suma exacta de las partes,
// utils/investGainSplit.js). Sin la historia del tipo de cambio, precio y
// dividendos en US$ con una nota. Siempre la línea "no es un cálculo de
// impuestos". Describe el resultado; nunca dice qué hacer.
import Money from '../../../components/Money.jsx'
import NoteFold from '../../../components/ui/NoteFold.jsx'
import { useT } from '../../../i18n/useT.js'
import { fmtAmount, fmtMoney } from '../../../utils/index.js'
import { splitRows } from '../../../utils/investGainSplit.js'
import Term from '../glossary/Term.jsx'
import s from './hoy.module.css'

const EPS = 0.005
const signed = (v, fmt) => `${v > EPS ? '+' : v < -EPS ? '−' : ''}${fmt(Math.abs(v))}`
const rateTxt = (r) => fmtAmount(r, r >= 100 ? 0 : 2)

// split: gainSplit(...). sym: símbolo de la moneda local. money: el de US$ de Resumen.
export default function GainSources({ split, sym, money }) {
  const { t } = useT()
  if (!split) return null
  const local = split.mode === 'local'
  const fmt = local ? (v) => fmtMoney(v, sym) : (v) => money(v)
  const rows = splitRows(split)
  const loss = split.total < -EPS
  return (
    <NoteFold label={t(loss ? 'invest.gainSrc.titleLoss' : 'invest.gainSrc.title')} testId="hoy-gain-src" className={s.gainFold}>
      <p className={s.muted}>{t('invest.gainSrc.lead', { ccy: local ? split.ccy : 'US$' })}</p>
      <dl className={s.gainRows}>
        {rows.map(([k, v]) => (
          <div key={k} className={s.gainRow}>
            <dt>{k === 'dividends' ? <Term id="dividend">{t(`invest.gainSrc.${k}`)}</Term> : t(`invest.gainSrc.${k}`)}</dt>
            <dd><Money>{signed(v, fmt)}</Money></dd>
          </div>
        ))}
        <div className={`${s.gainRow} ${s.gainTotal}`}>
          <dt>{t('invest.gainSrc.total')}</dt>
          <dd><Money>{signed(split.total, fmt)}</Money></dd>
        </div>
      </dl>
      {local && split.from > 0 && (
        <p className={s.muted}>{t(split.n === 1 ? 'invest.gainSrc.fxOne' : 'invest.gainSrc.fxMany', { ccy: split.ccy, from: rateTxt(split.from), to: rateTxt(split.to) })}</p>
      )}
      {split.reason === 'noFx' && <p className={s.muted}>{t('invest.gainSrc.noFx')}</p>}
      <p className={s.muted}>{t('invest.gainSrc.tax')}</p>
    </NoteFold>
  )
}
