// src/pages/Goals/hero/GoalHero.jsx — cada meta a pantalla completa: su fondo,
// el avance como cifra principal y Apartar. Editar, borrar y el ajuste del
// fondo de emergencia siguen en la tarjeta de detalle (botón ⋯).
import { useEffect, useId, useRef, useState } from 'react'
import { Ellipsis, Image as ImageIcon, Plus } from 'lucide-react'
import Sheet from '../../../components/ui/Sheet.jsx'
import Money from '../../../components/Money.jsx'
import SignalIcon from '../../../components/icons/SignalIcon.jsx'
import { ISO_SVG } from '../../../components/logoPaths.js'
import { fmtPct, monthYearLabel } from '../../../utils/index.js'
import { monthlyNeeded } from '../goalFlow.js'
import { GOAL_COLORS, goalBg, goalPct, PATH, END, pointAt, traveled } from './goalScene.js'
import s from './goalHero.module.css'

const LENS_H = 97
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// El horizonte es uno solo para todas las metas: la casa en la colina y la lupa
// que se acerca (decisión de Walter, 29-dic-2026). Decorativo: el avance ya lo
// dicen el porcentaje y la barra.
function Horizon({ goal }) {
  const id = useId()
  const p = goalPct(goal)
  const [x, y] = pointAt(p)
  return (
    <svg className={s.horizon} viewBox="0 0 390 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs><linearGradient id={id} x1="0" y1="0" x2=".25" y2="1">
        <stop offset="0" className={s.sky0} /><stop offset=".34" className={s.sky1} /><stop offset=".58" className={s.sky2} />
      </linearGradient></defs>
      <rect width="390" height="600" fill={`url(#${id})`} />
      <path className={s.p400} d="M-10 600V322q120-40 230-14t180-22V600z" />
      <path className={s.p500} d="M-10 600V344q110-24 210-14 70-46 200-34V600z" />
      <path className={s.way} d={PATH} />
      <path className={s.done} d={PATH} pathLength="100" strokeDasharray={`${traveled(p)} 200`} />
      <circle className={s.end} cx={END[0]} cy={END[1]} r="7" />
      <g className={s.lens} style={{ transform: `translate(${(x - 42).toFixed(1)}px, ${(y - 42).toFixed(1)}px)` }}>
        <svg width={LENS_H * ISO_SVG.ratio} height={LENS_H} viewBox={ISO_SVG.viewBox}>{ISO_SVG.paths.map((d, i) => <path key={i} d={d} />)}</svg>
      </g>
      <path className={s.p50} d="M262 306v-32l27-22 27 22v32z" />
      <path className={s.roof} d="M254 278l35-29 35 29" />
      <rect className={s.lime} x="272" y="282" width="12" height="12" rx="2" />
      <path className={s.p500} d="M294 306v-22h12v22z" />
      <path className={s.p700} d="M-10 600V368q130-24 230-50 80-20 180-14V600z" />
    </svg>
  )
}

function Slide({ goal, status, activeMonth, t, fmt, onAdd, onDetails, onBackground }) {
  const p = goalPct(goal)
  const done = goal.saved >= goal.target
  const monthly = monthlyNeeded({ ...goal, activeMonth })
  const bg = goalBg(goal)
  return (
    <li id={`goal-card-${goal.id}`} tabIndex={-1} className={s.slide} data-bg={bg}>
      {bg === 'horizon' && <Horizon goal={goal} />}
      <div className={s.panel}>
        <div className={s.head}>
          <div className={s.titles}>
            <h2 className={s.name}>{goal.name}</h2>
            <p className={s.meta}>
              <span>{goal.targetDate ? monthYearLabel(goal.targetDate.slice(0, 7)) : t('goals.r9.summary.noDate')}</span>
              {status && status !== 'none' && <span className={s.state}><SignalIcon kind={status === 'behind' ? 'alert' : 'ok'} size={13} />{t(`goals.status.${status}`)}</span>}
            </p>
          </div>
          <button type="button" className={s.icon} onClick={() => onBackground(goal)} aria-haspopup="dialog" aria-label={t('gh.bg.open', { name: goal.name })}><ImageIcon size={20} strokeWidth={1.7} aria-hidden="true" /></button>
          <button type="button" className={s.icon} onClick={() => onDetails(goal)} aria-haspopup="dialog" aria-label={t('goals.p2.bucketMore', { name: goal.name })}><Ellipsis size={20} strokeWidth={1.7} aria-hidden="true" /></button>
        </div>
        <div className={s.figures}>
          <span className={`num ${s.pct}`}>{fmtPct(p, { decimals: 0 })}</span>
          <span className={`num ${s.amounts}`}><strong><Money>{fmt(goal.saved)}</Money></strong><span>{t('goals.card.of', { v: fmt(goal.target) })}</span></span>
        </div>
        <div className={s.bar} role="progressbar" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={goal.name}>
          <i style={{ transform: `scaleX(${p})` }} />
        </div>
        <p className={s.line}>
          {done ? t('gh.line.done') : monthly != null ? t('gh.line.monthly', { v: fmt(monthly) }) : t('gh.line.left', { v: fmt(Math.max(0, goal.target - goal.saved)) })}
        </p>
        {!done && <button type="button" className={s.add} onClick={() => onAdd(goal)} aria-haspopup="dialog"><Plus size={18} strokeWidth={2} aria-hidden="true" />{t('gh.add')}<span className="sr-only">: {goal.name}</span></button>}
      </div>
    </li>
  )
}

// `header`: el título de la pantalla; en el teléfono va sobre el fondo.
export function GoalStage({ header, goals, statuses, activeMonth, t, fmt, onAdd, onDetails, onBackground }) {
  const track = useRef(null)
  const [current, setCurrent] = useState(0)
  const slideX = (i) => { const c = track.current?.children; return c?.[i] ? c[i].offsetLeft - c[0].offsetLeft : 0 }
  const go = (i) => track.current?.scrollTo({ left: slideX(i), behavior: reduced() ? 'auto' : 'smooth' })
  // Una meta nueva queda a la vista apenas se crea (se agrega al final).
  const count = useRef(goals.length)
  useEffect(() => {
    const grew = goals.length > count.current && count.current > 0
    count.current = goals.length
    if (grew) go(goals.length - 1)
  })
  if (goals.length === 0) return header
  const at = Math.min(current, goals.length - 1)
  function onScroll() {
    const x = track.current.scrollLeft
    let best = 0
    for (let i = 1; i < goals.length; i++) if (Math.abs(slideX(i) - x) < Math.abs(slideX(best) - x)) best = i
    if (best !== current) setCurrent(best)
  }
  return (
    <div className={s.stage}>
      {header}
      <section className={s.deck} aria-label={t('gh.list')} data-tour="goals-list">
        <ul ref={track} className={s.track} onScroll={onScroll} tabIndex={goals.length > 1 ? 0 : undefined} aria-label={t('gh.list')}>
          {goals.map(g => <Slide key={g.id} goal={g} status={statuses[g.id]} activeMonth={activeMonth} t={t} fmt={fmt} onAdd={onAdd} onDetails={onDetails} onBackground={onBackground} />)}
        </ul>
        {goals.length > 1 && (
          <div className={s.dots}>
            {goals.map((g, i) => <button key={g.id} type="button" onClick={() => go(i)} aria-label={t('gh.go', { name: g.name })} aria-current={i === at ? 'true' : undefined}><i /></button>)}
          </div>
        )}
      </section>
    </div>
  )
}

export function BackgroundSheet({ goal, onClose, onPick, t }) {
  const bg = goalBg(goal)
  return (
    <Sheet open={!!goal} onClose={onClose} ariaLabel={goal ? t('gh.bg.title', { name: goal.name }) : ''} maxWidth={420}>
      {goal && (
        <>
          <h2 className={s.sheetTitle}>{t('gh.bg.title', { name: goal.name })}</h2>
          <button type="button" className={s.option} aria-pressed={bg === 'horizon'} onClick={() => onPick(goal, '')}>
            <span className={s.thumb} data-bg="horizon"><Horizon goal={goal} /></span>
            <span><strong>{t('gh.bg.horizon')}</strong><small>{t('gh.bg.horizonSub')}</small></span>
          </button>
          <h3 className={s.sheetSub}>{t('gh.bg.color')}</h3>
          <div className={s.swatches}>
            {GOAL_COLORS.map(c => (
              <button key={c} type="button" aria-pressed={bg === c} onClick={() => onPick(goal, c)}><i data-bg={c} />{t(`gh.bg.${c}`)}</button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
