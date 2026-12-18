// src/pages/Investments/planificar/PathsFan.jsx — "¿Cuánto podrías tener?" en
// 3 caminos (benchmark 18-dic-2026, P7 / Fase 2.6). Reemplaza la cifra única y
// el "escenario malo": un camino malo, uno típico y uno bueno (percentiles 10,
// 50 y 90 de paths.js), la frase "de cada 100 caminos", un abanico simple
// (área del malo al bueno y las 3 líneas; sin velas) y la nota con los
// períodos de referencia. Cifras redondeadas ("unos") y "hipotético" junto a
// ellas. Describe; nunca dice qué comprar, vender ni cuánto aportar.
import { useMemo } from 'react'
import { useT } from '../../../i18n/useT.js'
import { fmtPct } from '../../../utils/index.js'
// Registra los textos de Inversiones (invest.paths.*).
import '../i18n/investStrings.js'
import HypoTag from '../legal/HypoTag.jsx'
import { TermText } from '../glossary/Term.jsx'
import { PATH_KINDS, pathMix, projectPaths, roundPath } from './paths.js'
import s from './paths.module.css'

const W = 320
const H = 132
const PAD = { l: 4, r: 4, t: 8, b: 18 }

// Puntos del abanico: año 0 (lo de hoy) y el final de cada año.
export function fanGeometry(res, initial) {
  const pts = [{ year: 0, p10: initial, p50: initial, p90: initial }, ...res.byYear]
  const max = Math.max(1, ...pts.map(p => p.p90))
  const x = (yr) => PAD.l + (yr / res.years) * (W - PAD.l - PAD.r)
  const y = (v) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b)
  const line = (k) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.year).toFixed(1)},${y(p[k]).toFixed(1)}`).join('')
  const band = `${line('p90')}${[...pts].reverse().map(p => `L${x(p.year).toFixed(1)},${y(p.p10).toFixed(1)}`).join('')}Z`
  return { band, low: line('p10'), typical: line('p50'), high: line('p90'), base: H - PAD.b }
}

// money: (usd) → texto con <Money>/m() aplicado por quien llama.
export default function PathsFan({ monthly, years, rate, initial = 0, rows = [], money }) {
  const { t } = useT()
  const mix = useMemo(() => pathMix(rows), [rows])
  const res = useMemo(() => projectPaths({ monthly, years, rate, initial, vol: mix.vol }), [monthly, years, rate, initial, mix.vol])
  if (!res) return null
  const g = fanGeometry(res, initial)
  const a = money(roundPath(res.low))
  const b = money(roundPath(res.typical))
  const c = money(roundPath(res.high))
  const pct0 = (f) => fmtPct(f, { decimals: 0 })
  const mixText = mix.fromPortfolio
    ? PATH_KINDS.filter(k => mix.mix[k] > 0.005).map(k => `${t(`invest.paths.kind.${k}`)} ${pct0(mix.mix[k])}`).join(', ')
    : null
  const rateTxt = fmtPct(rate / 100, { decimals: Number.isInteger(rate) ? 0 : 1 })
  return (
    <div className={s.wrap} data-testid="proj-paths">
      <h3 className={s.title}><TermText text={t('invest.paths.title')} ids={['projection']} /><HypoTag /></h3>
      <p className={s.sentence}>{t('invest.paths.sentence', { a, b, c })}</p>
      <svg className={s.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('invest.paths.chart', { y: res.years, a, b, c })} preserveAspectRatio="none">
        <path d={g.band} className={s.band} />
        <path d={g.high} className={s.edge} />
        <path d={g.low} className={s.edge} />
        <path d={g.typical} className={s.typical} />
        <line x1={PAD.l} x2={W - PAD.r} y1={g.base} y2={g.base} className={s.axis} />
      </svg>
      <div className={s.axisLabels} aria-hidden="true"><span>{t('invest.paths.today')}</span><span>{t('invest.paths.year', { y: res.years })}</span></div>
      <dl className={s.rows}>
        <div className={s.row} data-path="high"><dt><span className={s.swEdge} aria-hidden="true" />{t('invest.paths.high')}</dt><dd>{t('invest.paths.about', { v: c })}</dd></div>
        <div className={s.row} data-path="typical"><dt><span className={s.swTypical} aria-hidden="true" />{t('invest.paths.typical')}</dt><dd>{t('invest.paths.about', { v: b })}</dd></div>
        <div className={s.row} data-path="low"><dt><span className={s.swEdge} aria-hidden="true" />{t('invest.paths.low')}</dt><dd>{t('invest.paths.about', { v: a })}</dd></div>
      </dl>
      <p className={s.assume}>{t('invest.paths.assume', { r: rateTxt })}</p>
      <p className={s.assume}>{mixText ? t('invest.paths.mix', { mix: mixText }) : t('invest.paths.mixDefault')}</p>
      <p className={s.refs} role="note">{t('invest.paths.refs')}</p>
    </div>
  )
}
