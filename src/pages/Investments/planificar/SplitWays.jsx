// src/pages/Investments/planificar/SplitWays.jsx — "3 formas de repartir"
// (Planificar › Repartir, decisión de Walter del 18-dic-2026).
// Apenas hay un monto: tres tarjetas con los montos por activo ya calculados
// SOLO sobre tus posiciones de hoy (utils/investSplitWays.js). Ninguna viene
// elegida; tocar una aplica ese reparto a "Cómo lo repartes" (la tabla
// completa y, con "Escalonar por medias", los tramos con la columna "Hoy").
// El texto dice "Así quedaría": no es una sugerencia ni una recomendación.
// Sin objetivos, en lugar de la tercera tarjeta va "Define tus objetivos".
// Sin posiciones, un estado vacío claro. El reparto a mano sigue debajo.
import Money from '../../../components/Money.jsx'
import { sameAlloc } from '../../../utils/investSplitWays.js'
import HypoTag from '../legal/HypoTag.jsx'
import s from './planificar.module.css'

export default function SplitWays({ t, fmt, m, data, amount, alloc, onPick, onGoTargets, onAddPosition = null }) {
  if (data.empty) {
    return (
      <section className={s.card} aria-labelledby="plan-ways-title">
        <h2 id="plan-ways-title" className={s.title}>{t('plan.ways.title')}</h2>
        <p className={s.note}>{t('plan.ways.empty')}</p>
        {onAddPosition && <button type="button" className={s.link} onClick={onAddPosition}>{t('plan.ways.addPosition')}</button>}
      </section>
    )
  }
  if (!(amount > 0)) return null
  return (
    <section className={s.card} aria-labelledby="plan-ways-title">
      <div>
        <h2 id="plan-ways-title" className={s.title}>{t('plan.ways.title')}<HypoTag /></h2>
        <p className={s.note}>{t('plan.ways.lead', { v: m(fmt.money(amount)) })}</p>
      </div>
      <div className={s.ways} role="group" aria-labelledby="plan-ways-title">
        {data.ways.filter(w => w.rows).map(w => {
          const on = sameAlloc(alloc, w.alloc)
          return (
            <button key={w.key} type="button" className={s.way} aria-pressed={on} data-way={w.key} onClick={() => onPick(w)}>
              <span className={s.wayHead}>
                <span className={s.wayTitle}>{t(`plan.ways.${w.key}`)}</span>
                <span className={s.wayHint}>{t(`plan.ways.${w.key}Hint`)}</span>
              </span>
              <span className={s.wayRows}>
                {w.rows.map(r => (
                  <span key={r.t} className={s.wayRow}>
                    <span className={s.wayTicker}>{r.t}</span>
                    <span className={s.wayAmt}><Money>{fmt.money(r.amount)}</Money></span>
                  </span>
                ))}
              </span>
              <span className={s.wayFoot}>{on ? t('plan.ways.using') : t('plan.ways.use')}</span>
            </button>
          )
        })}
      </div>
      {data.targetsMissing && onGoTargets && (
        <div className={s.row}>
          <span className={s.note}>{t('plan.ways.targetsNote')}</span>
          <button type="button" className={s.link} onClick={onGoTargets}>{t('plan.ways.defineTargets')}</button>
        </div>
      )}
      {data.costOnly.length > 0 && <p className={s.note}>{t('plan.ways.costOnly', { list: data.costOnly.join(', ') })}</p>}
    </section>
  )
}
