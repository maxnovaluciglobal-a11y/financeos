// src/components/recap/RecapHome.jsx — lo de 2.5 que se ve en el Inicio
// (benchmark 18-dic-2026, LatAm P7). Lo monta el Inicio con lazy(): no pesa en
// la carga inicial (scripts/bundleBudget.js).
//
//  · «Tu semana»: el día del resumen (lunes por defecto) y los dos siguientes,
//    una vez por semana; «Listo» la descarta hasta la próxima. Se apaga en
//    Ajustes › Notificaciones › Resumen semanal.
//  · «Tu año en moyiq»: del 1-dic al 31-ene, una sola vez (se cierra con la X o
//    al abrir la historia). Después sigue en Más y en Reportes.
// Ninguna de las dos es una hoja automática: son tarjetas en el flujo del
// Inicio, así que no pasan por core/autoSheet.js.
import { Suspense, lazy, useMemo, useState } from 'react'
import { X, Sparkles } from 'lucide-react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import Money from '../Money.jsx'
import { fmtMoney, fmtPct, fmtDayMonth, currencySymbol, catName } from '../../utils/index.js'
import { recapPrefs, recapCardDue, weeklyRecap, RECAP_DISMISS_KEY } from '../../utils/weeklyRecap.js'
import { yearRecapYear, yearRecap, YEAR_CARD_KEY } from '../../utils/yearRecap.js'
import { moduleOn } from '../../utils/modules.js'
import { RecapStringsGate } from './strings.js'
import s from './recap.module.css'

const YearStory = lazy(() => import('./YearStory.jsx'))
const MAX_FIXED = 3

const readLS = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const writeLS = (k, v) => { try { localStorage.setItem(k, v) } catch { /* sin almacenamiento: se oculta en esta sesión */ } }

export default function RecapHome() {
  return (
    <Suspense fallback={null}>
      <RecapStringsGate><Inner /></RecapStringsGate>
    </Suspense>
  )
}

function Inner() {
  const ctx = useApp() || {}
  const { settings = {} } = ctx
  const [now] = useState(() => new Date())
  const [weekDismissed, setWeekDismissed] = useState(() => readLS(RECAP_DISMISS_KEY))
  const year = yearRecapYear(now)
  const [yearSeen, setYearSeen] = useState(() => year != null && readLS(YEAR_CARD_KEY + year) === '1')
  const [storyOpen, setStoryOpen] = useState(false)
  const prefs = recapPrefs(settings)

  const week = useMemo(() => {
    if (ctx.loading || !recapCardDue({ prefs, now, dismissed: weekDismissed })) return null
    return weeklyRecap({ incomes: ctx.incomes, expenses: ctx.expenses, setAsides: ctx.setAsides, recurring: ctx.recurring, budgets: ctx.budgets, settings, now })
  }, [ctx.loading, ctx.incomes, ctx.expenses, ctx.setAsides, ctx.recurring, ctx.budgets, settings, now, weekDismissed]) // eslint-disable-line react-hooks/exhaustive-deps -- prefs sale de settings

  const yearHasData = useMemo(() => {
    if (ctx.loading || year == null || yearSeen) return false
    return yearRecap({ incomes: ctx.incomes, expenses: ctx.expenses, goals: ctx.goals, year }).hasData
  }, [ctx.loading, ctx.incomes, ctx.expenses, ctx.goals, year, yearSeen])

  const markYear = () => { writeLS(YEAR_CARD_KEY + year, '1'); setYearSeen(true) }

  return (
    <>
      {week && week.hasData && (
        <WeeklyCard week={week} settings={settings}
          onDismiss={() => { writeLS(RECAP_DISMISS_KEY, week.recapDay); setWeekDismissed(week.recapDay) }} />
      )}
      {yearHasData && (
        <YearInvite year={year} onOpen={() => { markYear(); setStoryOpen(true) }} onDismiss={markYear} />
      )}
      {storyOpen && (
        <Suspense fallback={null}>
          <YearStory open={storyOpen} year={year} investOn={moduleOn(settings, 'investments')} onClose={() => setStoryOpen(false)} />
        </Suspense>
      )}
    </>
  )
}

function WeeklyCard({ week, settings, onDismiss }) {
  const { t, lang } = useT()
  const sym = currencySymbol(settings.currency, settings.language)
  const money = (n) => fmtMoney(n, sym)
  const pct = (n) => fmtPct(n, { decimals: 0 })
  const change = week.change
  const deltaText = change == null ? t('recap.week.noPrev')
    : Math.abs(change) < 0.005 ? t('recap.week.same')
    : t(change > 0 ? 'recap.week.more' : 'recap.week.less', { pct: pct(Math.abs(change)) })
  const fixedShown = week.fixed.slice(0, MAX_FIXED)
  const fixedMore = week.fixed.length - fixedShown.length

  return (
    <section className={s.card} aria-labelledby="recap-week-title">
      <div className={s.head}>
        <div>
          <h2 id="recap-week-title" className={s.title}>{t('recap.week.title')}</h2>
          <p className={s.range}>{fmtDayMonth(week.start)} – {fmtDayMonth(week.end)}</p>
        </div>
        <button type="button" className={s.close} onClick={onDismiss} aria-label={t('recap.week.dismissAria')}>
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      {week.spent > 0 ? (
        <>
          <p className={s.spentLbl}>{t('recap.week.spent')}</p>
          <p className={s.spent}><Money>{money(week.spent)}</Money></p>
          <p className={s.delta}>{deltaText}</p>
        </>
      ) : <p className={s.empty}>{t('recap.week.empty')}</p>}

      {week.top.length > 0 && (
        <div className={s.section}>
          <h3 className={s.secTitle}>{t('recap.week.top')}</h3>
          <ul className={s.list}>
            {week.top.map(c => (
              <li key={c.cat} className={s.item}>
                <span className={s.itemName}>{catName(c.cat, lang)}</span>
                <span className={s.itemVal}><Money>{money(c.amount)}</Money> · {pct(c.share)}</span>
                <span className={s.bar} aria-hidden="true"><span className={s.fill} style={{ display: 'block', transform: `scaleX(${Math.max(0.02, Math.min(1, c.share))})` }} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {week.left && (
        <div className={s.section}>
          <ul className={s.list}>
            <li className={s.item}>
              <span className={s.itemName}>{t('recap.week.left')}</span>
              <span className={s.itemVal}><Money>{money(week.left.total)}</Money></span>
              <span className={s.itemSub}>
                {week.left.perDay > 0
                  ? <PerDay t={t} amount={money(week.left.perDay)} days={week.left.days} />
                  : t('recap.week.leftNone')}
              </span>
            </li>
          </ul>
        </div>
      )}

      <div className={s.section}>
        <h3 className={s.secTitle}>{t('recap.week.fixed')}</h3>
        {fixedShown.length === 0 ? <p className={s.itemSub} style={{ margin: 0 }}>{t('recap.week.fixedNone')}</p> : (
          <ul className={s.list}>
            {fixedShown.map(f => (
              <li key={`${f.name}|${f.date}`} className={s.item}>
                <span className={s.itemName}>{f.name}</span>
                <span className={s.itemVal}><Money>{money(f.amount)}</Money></span>
                <span className={s.itemSub}>{fmtDayMonth(f.date)}</span>
              </li>
            ))}
            {fixedMore > 0 && <li className={s.itemSub}>{t('recap.week.fixedMore', { n: fixedMore })}</li>}
          </ul>
        )}
      </div>

      <p className={s.note}>{t(`recap.note.${week.note.key}`, week.note.key === 'days' ? { n: week.note.vars.n } : undefined)}</p>

      <div className={s.actions}>
        <button type="button" className={s.btn} onClick={onDismiss}>{t('recap.week.dismiss')}</button>
      </div>
    </section>
  )
}

// «≈ $X por día · N días»: la cifra pasa por <Money> (Ocultar montos).
function PerDay({ t, amount, days }) {
  const key = days === 1 ? 'recap.week.perDay.one' : 'recap.week.perDay'
  const [before, after = ''] = t(key, { amount: '\u0000', days }).split('\u0000')
  return <>{before}<Money>{amount}</Money>{after}</>
}

function YearInvite({ year, onOpen, onDismiss }) {
  const { t } = useT()
  return (
    <section className={s.card} aria-labelledby="recap-year-title">
      <div className={s.head}>
        <h2 id="recap-year-title" className={s.title}>{t('recap.year.title', { year })}</h2>
        <button type="button" className={s.close} onClick={onDismiss} aria-label={t('recap.year.dismissAria')}>
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <p className={s.yearBody}>{t('recap.year.cardBody')}</p>
      <div className={s.actions}>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onOpen} aria-haspopup="dialog">
          <Sparkles size={16} strokeWidth={1.8} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />{t('recap.year.open')}
        </button>
      </div>
    </section>
  )
}
