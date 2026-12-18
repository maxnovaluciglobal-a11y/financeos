// src/components/recap/YearStory.jsx — «Tu año en moyiq» a pantalla completa
// (2.5, benchmark LatAm P7). Su propio chunk: lo cargan con lazy() la tarjeta
// del Inicio (RecapHome.jsx), Más y Reportes (YearStoryEntry.jsx).
//
// 5 a 7 tarjetas calculadas en el dispositivo (utils/yearRecap.js). Se avanza
// tocando la mitad derecha (o «Siguiente», o la flecha), se vuelve con la
// izquierda; Esc y el botón atrás de Android la cierran (useDialogA11y). Las
// cifras pasan por <Money> (Ocultar montos). «Compartir», en la última
// tarjeta, arma una imagen SIN montos por defecto: solo porcentajes; con
// «Incluir montos» lleva las cifras, salvo con «Ocultar montos» encendido.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, ChevronLeft, ChevronRight, Share2 } from 'lucide-react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { useDialogA11y } from '../../hooks/useDialogA11y.js'
import Money, { useMoney } from '../Money.jsx'
import { fmtMoney, fmtPct, currencySymbol, catName, dateLocale } from '../../utils/index.js'
import { yearRecap, storyCards, shareLines, monthName } from '../../utils/yearRecap.js'
import { logRejection } from '../../utils/errorLog.js'
import { RecapStringsGate } from './strings.js'
import s from './yearStory.module.css'

export default function YearStory(props) {
  if (!props.open) return null
  return <RecapStringsGate><Story {...props} /></RecapStringsGate>
}

function Story({ open, year, investOn, onClose }) {
  const ctx = useApp() || {}
  const { settings = {} } = ctx
  const { t, lang } = useT()
  const { hidden } = useMoney()
  const ref = useRef(null)
  useDialogA11y(open, onClose, ref)
  const [i, setI] = useState(0)
  const [withAmounts, setWithAmounts] = useState(false)
  const [busy, setBusy] = useState(false)

  const r = useMemo(() => yearRecap({ incomes: ctx.incomes, expenses: ctx.expenses, goals: ctx.goals, year, investOn }),
    [ctx.incomes, ctx.expenses, ctx.goals, year, investOn])
  const cards = r.hasData ? storyCards(r) : ['empty']
  const last = cards.length - 1
  const idx = Math.min(i, last)
  const go = (d) => setI(n => Math.max(0, Math.min(last, n + d)))

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // se re-suscribe en cada render: `last` puede cambiar

  const sym = currencySymbol(settings.currency, settings.language)
  const money = (n) => fmtMoney(n, sym)
  const pct = (n) => fmtPct(n, { decimals: 0 })
  const month = (ym) => monthName(ym, dateLocale())
  const cat = (c) => catName(c, lang)

  async function share() {
    if (busy) return
    setBusy(true)
    try {
      const { drawShareImage, shareImage } = await import('./shareImage.js')
      const lines = shareLines(r, { t, pct, money, cat, month, amounts: withAmounts && !hidden })
      const blob = await drawShareImage({ title: t('recap.share.title', { year }), lines, footer: t('recap.share.footer') })
      const res = await shareImage(blob, `moyiq-${year}.png`, t('recap.share.title', { year }))
      if (res === 'saved') ctx.showToast?.(t('recap.share.saved'))
    } catch (e) {
      logRejection('recap:share')(e)
      ctx.showToast?.(t('recap.share.error'), 'error')
    } finally { setBusy(false) }
  }

  const id = cards[idx]
  const node = (
    <div ref={ref} className={s.overlay} role="dialog" aria-modal="true" aria-label={t('recap.story.aria', { year })} tabIndex={-1}>
      <div className={s.top}>
        <div className={s.progress} aria-hidden="true">
          {cards.map((c, n) => <span key={c} className={`${s.seg} ${n <= idx ? s.segOn : ''}`} />)}
        </div>
        <div className={s.topRow}>
          <span className={s.count} aria-live="polite">{t('recap.story.progress', { n: idx + 1, total: cards.length })}</span>
          <button type="button" className={s.iconBtn} onClick={onClose} aria-label={t('recap.story.close')}>
            <X size={22} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={s.stage}>
        {/* Zonas de toque: izquierda vuelve, derecha avanza (decorativas para
            el lector de pantalla, que usa los botones de abajo). */}
        <button type="button" className={`${s.zone} ${s.zoneL}`} onClick={() => go(-1)} tabIndex={-1} aria-hidden="true" />
        <button type="button" className={`${s.zone} ${s.zoneR}`} onClick={() => go(1)} tabIndex={-1} aria-hidden="true" />
        <div className={s.card} key={id}>
          <Card id={id} r={r} t={t} year={year} money={money} pct={pct} month={month} cat={cat} />
        </div>
      </div>

      {id === 'next' && (
        <div className={s.share}>
          <div className={s.shareRow}>
            <div className={s.shareText}>
              <span id="recap-amounts" className={s.shareLbl}>{t('recap.share.amounts')}</span>
              <span className={s.shareSub}>{t(hidden ? 'recap.share.amountsHidden' : 'recap.share.amountsSub')}</span>
            </div>
            <button type="button" role="switch" aria-checked={withAmounts && !hidden} aria-labelledby="recap-amounts"
              aria-disabled={hidden || undefined} className={s.switch} onClick={hidden ? undefined : () => setWithAmounts(v => !v)}>
              <span className={`${s.track} ${withAmounts && !hidden ? s.trackOn : ''}`} aria-hidden="true"><span className={s.knob} /></span>
            </button>
          </div>
          <button type="button" className={s.shareBtn} onClick={share} disabled={busy}>
            <Share2 size={18} strokeWidth={1.8} aria-hidden="true" />{t('recap.share.cta')}
          </button>
        </div>
      )}

      <div className={s.nav}>
        <button type="button" className={s.navBtn} onClick={() => go(-1)} disabled={idx === 0}>
          <ChevronLeft size={20} strokeWidth={1.8} aria-hidden="true" />{t('recap.story.prev')}
        </button>
        {idx < last
          ? <button type="button" className={`${s.navBtn} ${s.navNext}`} onClick={() => go(1)}>{t('recap.story.next')}<ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" /></button>
          : <button type="button" className={`${s.navBtn} ${s.navNext}`} onClick={onClose}>{t('recap.story.close')}</button>}
      </div>
    </div>
  )
  // En #root, como Sheet: fuera del transform de la pantalla, sobre la barra de pestañas.
  const host = typeof document !== 'undefined' ? document.getElementById('root') : null
  return host ? createPortal(node, host) : node
}

function Card({ id, r, t, year, money, pct, month, cat }) {
  switch (id) {
    case 'totals':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.year.title', { year })}</p>
          <p className={s.label}>{t('recap.totals.income')}</p>
          <p className={s.big}><Money>{money(r.income)}</Money></p>
          <p className={s.label}>{t('recap.totals.spent')}</p>
          <p className={s.big}><Money>{money(r.spent)}</Money></p>
          <p className={s.body}>{r.saveRate == null ? t('recap.totals.noIncome') : r.saveRate > 0 ? t('recap.totals.saved', { pct: pct(r.saveRate) }) : t('recap.totals.overspent')}</p>
          <p className={s.foot}>{t(r.monthsWithData === 1 ? 'recap.months.one' : 'recap.months.many', { n: r.monthsWithData })}</p>
        </>
      )
    case 'category':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.cat.eyebrow')}</p>
          <p className={s.huge}>{cat(r.topCat.cat)}</p>
          <p className={s.body}>{t('recap.cat.share', { pct: pct(r.topCat.share) })}</p>
          <p className={s.foot}><Money>{money(r.topCat.amount)}</Money></p>
        </>
      )
    case 'bestMonth':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.best.eyebrow')}</p>
          <p className={`${s.huge} ${s.cap}`}>{month(r.bestMonth.ym)}</p>
          <p className={s.body}>{t('recap.best.body', { pct: pct(r.bestMonth.saveRate) })}</p>
          <p className={s.foot}><Money>{money(r.bestMonth.saved)}</Money></p>
        </>
      )
    case 'goals':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.goals.eyebrow')}</p>
          <p className={s.huge}>{t('recap.goals.done', { done: r.goals.done, total: r.goals.total })}</p>
          <p className={s.body}>{t('recap.goals.progress', { pct: pct(r.goals.progress) })}</p>
          <p className={s.foot}><SplitMoney t={t} k="recap.goals.saved" amount={money(r.goals.saved)} /></p>
        </>
      )
    case 'streak':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.streak.eyebrow')}</p>
          <p className={s.huge}>{t(r.streak.weeks === 1 ? 'recap.streak.value.one' : 'recap.streak.value.many', { n: r.streak.weeks })}</p>
          <p className={s.body}>{t('recap.streak.body')}</p>
          <p className={s.foot}>{t('recap.streak.days', { n: r.streak.days })}</p>
        </>
      )
    case 'invest':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.invest.eyebrow')}</p>
          <p className={s.big}><Money>{money(r.invest.amount)}</Money></p>
          {r.invest.share != null && <p className={s.body}>{t('recap.invest.share', { pct: pct(r.invest.share) })}</p>}
          <p className={s.foot}>{t('recap.invest.body')}</p>
        </>
      )
    case 'next':
      return (
        <>
          <p className={s.eyebrow}>{t('recap.next.eyebrow', { year: Number(year) + 1 })}</p>
          <p className={s.statement}>{t(`recap.next.${r.next.key}`, r.next.vars ? { pct: pct(r.next.vars.pct) } : undefined)}</p>
        </>
      )
    default:
      return (
        <>
          <p className={s.eyebrow}>{t('recap.year.title', { year })}</p>
          <p className={s.statement}>{t('recap.empty', { year })}</p>
        </>
      )
  }
}

// Frase con un monto adentro: el monto pasa por <Money>.
function SplitMoney({ t, k, amount }) {
  const [before, after = ''] = t(k, { amount: '\u0000' }).split('\u0000')
  return <>{before}<Money>{amount}</Money>{after}</>
}
