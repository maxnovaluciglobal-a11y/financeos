// src/pages/Dashboard/RecentMovements.jsx — "Últimos movimientos" (bloque 4
// del Inicio, revisión integral del 17-dic-2026). Lista corta y una sola
// acción: "Ver todos" abre Movimientos.
import { useMemo } from 'react'
import { useT } from '../../i18n/useT.js'
import Amount from '../../components/Amount.jsx'
import CategoryIcon from '../../components/CategoryIcon.jsx'
import { catName, fmtDayMonth, localDateStr } from '../../utils/index.js'
import { recentMovements } from './recentMovements.js'
import s from './Home.module.css'

export default function RecentMovements({ incomes, expenses, sym, setPage }) {
  const { t, lang } = useT()
  const today = localDateStr()
  const rows = useMemo(() => recentMovements({ incomes, expenses, today }), [incomes, expenses, today])
  return (
    <section className={`${s.card} rise`} aria-labelledby="home-recent-title">
      <div className={s.cardHead}>
        <h2 id="home-recent-title" className={s.cardTitle}>{t('home.recent.title')}</h2>
        {setPage && rows.length > 0 && (
          <button type="button" className={s.cardLink} onClick={() => setPage('movements')}>{t('home.recent.viewAll')} →</button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className={s.empty}>{t('home.recent.empty')}</p>
      ) : (
        <ul className={s.rows}>
          {rows.map(({ key, kind, rec }) => (
            <li key={key} className={`${s.row} ${s.recentRow}`}>
              <CategoryIcon category={rec.category} />
              <span className={s.recentText}>
                <span className={s.recentName}>{rec.description || catName(rec.category, lang)}</span>
                <span className={`num ${s.recentMeta}`}>{fmtDayMonth(rec.date)}</span>
              </span>
              <Amount className={kind === 'income' ? s.recentInc : s.recentAmt} value={kind === 'income' ? rec.amount : -rec.amount} sym={sym} plus={kind === 'income'} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
