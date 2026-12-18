// src/pages/Investments/portfolio/CompanyView.jsx — Portafolio › Posiciones,
// tarjeta morada, chip "Por empresa" (benchmark 18-dic-2026, P5 / Fase 2.6).
// Las 10 empresas con más peso contando lo que hay dentro de tus fondos
// ("Apple 23 % · 19 % directo + 4 % vía VOO"), una oración de concentración si
// una empresa pasa el 10 %, lo que queda fuera de la lista (resto de los
// fondos, otros fondos, cripto, bonos) y, en pantalla, de qué gestora y de qué
// fecha es cada lista. Describe; nunca dice qué comprar o vender.
import { useMemo } from 'react'
import NoteFold from '../../../components/ui/NoteFold.jsx'
import { useT } from '../../../i18n/useT.js'
// Registra los textos de Inversiones (invest.xray.*).
import '../i18n/investStrings.js'
import { FUND_HOLDINGS, companyExposure, companyName, companyParts, topConcentration } from './xray.js'
import s from './portfolio.module.css'

const GROUP_KEYS = ['fundRest', 'otherFunds', 'crypto', 'fixedIncome', 'other']
const GROUP_LABEL = { fundRest: 'rest', otherFunds: 'otherFunds', crypto: 'crypto', fixedIncome: 'fixedIncome', other: 'other' }

// pct: (fracción) → "23 %"; date: ('AAAA-MM-DD') → fecha corta.
export default function CompanyView({ rows, pct, date, n = 10 }) {
  const { t } = useT()
  const exp = useMemo(() => companyExposure(rows), [rows])
  if (!(exp.total > 0)) return null
  const list = exp.companies.slice(0, n)
  const top = topConcentration(exp)
  const groups = GROUP_KEYS.filter(k => exp.groups[k] / exp.total >= 0.005)
  const sources = exp.lookedThrough.map(f => t('invest.xray.source', { fund: f, issuer: FUND_HOLDINGS[f].issuer, date: date(FUND_HOLDINGS[f].asOf) }))
  return (
    <div className={s.xray} data-testid="xray">
      <h3 className={s.xrayTitle}>{t('invest.xray.title')}</h3>
      {list.length === 0 ? <p className={s.sectorAsOf}>{t('invest.xray.none')}</p> : (
        <ol className={s.xrayList}>
          {list.map(c => {
            const parts = companyParts(c, exp.total)
            // Dos partes o más: "19 % directo + 4 % vía VOO"; una sola dentro de
            // un fondo: "todo vía VOO" (sin repetir el %); solo directo: nada.
            const split = parts.length > 1
              ? parts.map(p => (p.fund ? t('invest.xray.via', { p: pct(p.share), fund: p.fund }) : t('invest.xray.direct', { p: pct(p.share) }))).join(' + ')
              : parts[0]?.fund ? t('invest.xray.viaOnly', { fund: parts[0].fund }) : null
            return (
              <li key={c.key} className={s.xrayRow} data-company={c.key}>
                <span className={s.xrayName}>{companyName(c.key, exp.names)}</span>
                <span className={s.xrayPct}>{pct(c.share)}</span>
                {split && <span className={s.xraySplit}>{split}</span>}
              </li>
            )
          })}
        </ol>
      )}
      {top && <p className={s.sectorSentence}>{t('invest.xray.conc', { name: companyName(top.key, exp.names), p: pct(top.share) })}</p>}
      {groups.length > 0 && (
        <ul className={s.xrayGroups}>
          {groups.map(k => <li key={k} data-group={k}><span>{t(`invest.xray.${GROUP_LABEL[k]}`)}</span><span className={s.xrayPct}>{pct(exp.groups[k] / exp.total)}</span></li>)}
        </ul>
      )}
      {sources.length > 0 && <p className={s.sectorAsOf}>{t('invest.xray.sources', { list: sources.join(', ') })}</p>}
      <NoteFold label={t('invest.xray.howLabel')} className={s.heroFold}><p>{t('invest.xray.how')}</p></NoteFold>
    </div>
  )
}
