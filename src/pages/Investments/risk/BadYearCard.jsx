// src/pages/Investments/risk/BadYearCard.jsx — "¿Cuánto podría caer en un mal
// año?" en dinero y en palabras (benchmark 18-dic-2026, P6 / Fase 1.7).
//  · compact (Resumen): la oración con la cifra y el enlace a Planificar › Riesgo.
//  · completo (Planificar › Riesgo, primero): la oración, la concentración en
//    palabras ("El 51 % de tu dinero invertido depende de tecnología", con el
//    reparto por sector de Portafolio), la cuenta por tipo de activo y la nota
//    con los años de referencia. La regla y la calculadora con stop siguen
//    debajo, sin cambios.
// La cifra es hipotética (HypoTag junto a ella) y no lleva color de alarma.
// Describe; nunca dice qué comprar o vender.
import { ChevronRight } from 'lucide-react'
import Money from '../../../components/Money.jsx'
import { useT } from '../../../i18n/useT.js'
import { fmtPct } from '../../../utils/index.js'
// Registra los textos de Inversiones (invest.badYear.*).
import '../i18n/investStrings.js'
import HypoTag from '../legal/HypoTag.jsx'
import Term, { TermText } from '../glossary/Term.jsx'
import { badYear, concentration, roughAmount } from './badYear.js'
import s from './badYear.module.css'

const MINUS = '−'
const pct0 = (f) => fmtPct(f, { decimals: 0 })

/** Sector en minúscula dentro de la oración (salvo en alemán, donde los sustantivos van con mayúscula). */
export const inSentence = (name, lang) => (lang === 'de' ? name : String(name || '').toLocaleLowerCase(lang || 'es'))

// money: (usd) → "US$1.234" (sin signo). sectorName: (key) → nombre del sector o null.
export default function BadYearCard({ rows, cashUsd = 0, money, compact = false, onSee = null, fundamentals = null, sectorName = null, id = 'invest-bad-year' }) {
  const { t, lang } = useT()
  const r = badYear(rows, { cashUsd })
  if (!r) return null
  // Sin signo: la oración ya dice «bajar» (el desglose de abajo sí lleva −).
  const v = money(roughAmount(r.drop))
  const pct = pct0(r.pct)
  const sentence = t('invest.badYear.sentence', { v, pct })
  const conc = !compact && sectorName ? concentration(rows, { fundamentals: fundamentals || {} }) : null
  const concText = conc
    ? conc.crypto
      ? t('invest.badYear.concCrypto', { p: pct0(conc.share) })
      : t(conc.via ? 'invest.badYear.concVia' : 'invest.badYear.conc', { p: pct0(conc.share), sector: inSentence(sectorName(conc.key), lang) })
    : null
  return (
    <section className={s.card} aria-labelledby={`${id}-title`} data-testid="bad-year" data-compact={compact || undefined}>
      <h2 id={`${id}-title`} className={s.title} tabIndex={-1}>{t('invest.badYear.title')}</h2>
      <p className={s.sentence}><Money><TermText text={sentence} ids={['badYear']} /></Money><HypoTag /></p>
      {concText && <p className={s.conc}>{concText}</p>}
      {compact && onSee && (
        <button type="button" className={s.link} onClick={onSee}>{t('invest.badYear.see')}<ChevronRight size={14} aria-hidden="true" /></button>
      )}
      {!compact && (
        <>
          <p className={s.lead}>{t('invest.badYear.lead')}</p>
          <dl className={s.rows}>
            {r.parts.map(p => (
              <div key={p.kind} className={s.row} data-kind={p.kind}>
                <dt>{`${t(`invest.badYear.kind.${p.kind}`)} · ${MINUS}${pct0(p.rate)}`}</dt>
                <dd><Money>{`${MINUS}${money(roughAmount(p.drop))}`}</Money></dd>
              </div>
            ))}
            {r.cash > 0.5 && (
              <div className={s.row} data-kind="cash">
                <dt><Term id="cash">{t('invest.badYear.cash')}</Term></dt>
                <dd><Money>{money(0)}</Money></dd>
              </div>
            )}
            <div className={`${s.row} ${s.total}`}>
              <dt>{t('invest.badYear.total')}</dt>
              <dd><Money>{v}</Money></dd>
            </div>
          </dl>
          {r.missing > 0 && <p className={s.note}>{t(r.missing === 1 ? 'invest.badYear.missingOne' : 'invest.badYear.missingMany', { n: r.missing })}</p>}
          <p className={s.note} role="note">{t('invest.badYear.refs')}</p>
        </>
      )}
    </section>
  )
}

// Encabezado de las herramientas con stop que siguen debajo (Planificar › Riesgo).
export function StopToolsHeading() {
  const { t } = useT()
  return <h2 className={s.tools}>{t('invest.badYear.tools')}</h2>
}
