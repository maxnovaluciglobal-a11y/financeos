// src/pages/Investments/oportunidades/TramosTable.jsx — Planificar › Tus tramos:
// una fila por activo (etapa 2 de Inversiones, 17-dic-2026; antes, la matriz
// activos × tramos del 24-nov-2026, que costaba leer sin saber de bolsa).
//
// Cada fila: símbolo (y nombre chico), una frase simple ("En buen precio en 3
// de 4 medias, según tu regla" o "Lejos de tus medias…") y cuatro puntos
// rotulados 20 · 50 · 100 · 200 días: lleno cuando el precio está en o bajo
// esa media (el mismo criterio de signals.js), vacío si está sobre ella,
// ámbar si la regla de RSI lo frena y punteado sin media. Los puntos llevan su
// texto para lector de pantalla (nunca solo color). Con un toque la fila se
// abre: el % exacto contra cada media, el monto de cada tramo si hay reparto,
// el RSI con una línea que lo explica, el precio y la caída desde el máximo,
// y "Abrir la ficha". Lo que sigues va aparte, solo con la distancia; con
// monto, los totales por media se abren al pie. Todo lo que mostraba la
// matriz sigue a un toque.
//
// Componente sin pedidos: los números salen de planCapital (capital.js) y
// las distancias de readSignal (signals.js), sin cuentas nuevas. Encuadre
// educativo: es la regla de la persona, nunca "compra".
import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import Money, { useMoney } from '../../../components/Money.jsx'
import { LADDERS } from '../../../utils/investPlan.js'
import { currencyOf } from '../../../utils/investValuation.js'
import { rsiZone } from '../../../utils/investIndicators.js'
import { moneyLocale } from '../../../utils/index.js'
import { SMAS } from './signals.js'
import { DEFAULT_LADDER } from './capital.js'
import s from './oportunidades.module.css'

const cents = (v) => Math.round(Number(v) * 100)

/** Total y "cumple hoy" por media (tramo), en centavos exactos. */
export function columnTotals(plan) {
  const total = SMAS.map(() => 0), today = SMAS.map(() => 0)
  for (const r of plan?.rows || []) {
    if (!r.tramos) continue
    r.tramos.forEach((tr, i) => {
      if (tr.amount == null) return
      total[i] += cents(tr.amount)
      if (tr.state === 'today') today[i] += cents(tr.amount)
    })
  }
  return { total: total.map(c => c / 100), today: today.map(c => c / 100) }
}

// Monto corto: sin "US$" (lo dice el texto de arriba) y sin ",00".
export function shortAmount(v) {
  const n = Number(v)
  const whole = cents(n) % 100 === 0
  return n.toLocaleString(moneyLocale(), { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })
}

// Porcentaje en la convención del idioma (opp.pct): "10 %" en es/pt/de,
// "10%" en inglés. Recibe la salida de fmt.pct o una cifra sin signo de %.
export const pctIn = (t, str) => t('opp.pct', { p: String(str).replace(/[\u202F\u00A0 ]?%$/, '') })

/**
 * Estado de cada media para los puntos y el detalle:
 *  'hit'  — precio en o bajo la media (con monto: el tramo cumple hoy)
 *  'rsi'  — en o bajo la media, pero la regla de RSI no lo marca
 *  'wait' — precio sobre la media
 *  'none' — sin media (pocos cierres)
 * → [{ n, st, dist, tr }] (tr: el tramo de planCapital, o null sin monto)
 */
export function avgStates(reading, tramos = null) {
  return SMAS.map((n, i) => {
    const tr = tramos ? tramos[i] : null
    const sm = reading?.smas?.[i]
    if (tr) {
      const st = tr.state === 'none' ? 'none' : tr.state === 'today' ? 'hit' : tr.rsiBlocked ? 'rsi' : 'wait'
      return { n, st, dist: tr.dist, tr }
    }
    if (!sm || sm.value == null) return { n, st: 'none', dist: null, tr: null }
    return { n, st: sm.hit ? 'hit' : 'wait', dist: sm.dist, tr: null }
  })
}

/** La frase de la fila (clave + variables), sin lectura → cargando o sin historia. */
export function rowSentence(reading, items, loading) {
  if (!reading) return { key: loading ? 'opp.tbl.loading' : 'opp.tbl.noHistory' }
  const withAvg = reading.smas.filter(x => x.value != null)
  const n = withAvg.length
  const k = withAvg.filter(x => x.hit).length
  if (k > 0) {
    const rsi = items.find(x => x.st === 'rsi')
    if (rsi && !items.some(x => x.st === 'hit')) {
      return rsi.tr?.rsiMissing ? { key: 'opp.row.rsiNone', v: { k, n } } : { key: 'opp.row.rsi', v: { k, n, v: Math.round(reading.rsi) } }
    }
    return { key: 'opp.row.hit', v: { k, n } }
  }
  const near = withAvg.filter(x => x.near).sort((a, b) => Math.abs(a.dist) - Math.abs(b.dist))[0]
  if (near) return { key: 'opp.row.near', v: { m: near.n } }
  return { key: 'opp.row.far', v: { n } }
}

function Dots({ items, t }) {
  return (
    <>
      <span className={s.dots} aria-hidden="true">
        {items.map(it => (
          <span key={it.n} className={s.dotCol}><i className={s.dot} data-st={it.st} /><span className={s.dotN}>{it.n}</span></span>
        ))}
        <span className={s.dotDays}>{t('opp.row.days')}</span>
      </span>
      <span className="sr-only">{items.map(it => t('opp.row.dot', { n: it.n, st: t(`opp.dot.${it.st}`) })).join('; ')}.</span>
    </>
  )
}

// Texto del estado de una media en el detalle (con monto, el del tramo).
function avgText(it, reading, t, fmt) {
  const abs = it.dist == null ? '' : pctIn(t, fmt.pct(Math.abs(it.dist), { decimals: 1 }))
  if (it.tr) {
    if (it.st === 'none') return t('opp.res.st.none')
    if (it.st === 'hit') return `${t('opp.res.st.today')} (${pctIn(t, fmt.pct(it.dist, { signed: true, decimals: 1 }))})`
    if (it.st === 'rsi') return it.tr.rsiMissing ? t('opp.res.st.rsiNone') : t('opp.res.st.rsi', { v: Math.round(reading.rsi) })
    return t('opp.res.st.wait', { p: abs })
  }
  if (it.st === 'none') return t('opp.tbl.sr.none')
  if (Math.abs(it.dist) < 0.0005) return t('opp.tbl.sr.at')
  return it.st === 'hit' ? t('opp.tbl.sr.below', { p: abs }) : t('opp.tbl.sr.above', { p: abs })
}

// Precio y caída desde el máximo de 1 año.
function Facts({ it, r, t, fmt }) {
  if (!r) return null
  const ccy = currencyOf(it.t, it.ccy)
  const dd = r.drawdown == null ? null : r.drawdown > -0.0005 ? t('opp.tbl.ddZero') : t('opp.tbl.dd', { p: pctIn(t, fmt.pct(Math.abs(r.drawdown), { decimals: 1 })) })
  return (
    <p className={s.trLine}>
      {t('opp.tbl.price')} <Money>{ccy ? fmt.native(r.price, ccy) : Number(r.price).toLocaleString(moneyLocale(), { maximumFractionDigits: 2 })}</Money>
      {dd && <> · {dd}</>}
    </p>
  )
}

function AssetRow({ it, reading, loading, plan = null, noAmount = false, open, onToggle, detailId, onOpen, t, fmt, w }) {
  const { m } = useMoney()
  const items = avgStates(reading, plan?.tramos || null)
  const sent = rowSentence(reading, items, loading)
  const pctW = (x) => pctIn(t, Math.round(x * 100))
  const zone = reading ? rsiZone(reading.rsi) : 'na'
  return (
    <li className={s.trItem}>
      <button type="button" className={s.trRow} aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        <span className={s.trMain}>
          <span className={s.trHead}>
            <span className={s.tk} data-long={it.t.length > 6 || undefined}>{it.t}</span>
            {it.name && it.name !== it.t && <span className={s.trName}>{it.name}</span>}
          </span>
          <span className={s.trSent} data-k={sent.key}>{t(sent.key, sent.v)}</span>
          {reading && <Dots items={items} t={t} />}
        </span>
        <span className={s.trSide}>
          {plan && <span className={s.amt}><Money>{fmt.money(plan.amount)}</Money></span>}
          {noAmount && <span className={s.trSub}>{t('opp.tbl.noAmount')}</span>}
          <ChevronDown size={18} strokeWidth={2} aria-hidden="true" className={s.chev} />
        </span>
      </button>
      <div id={detailId} className={s.trDetail} hidden={!open}>
        {reading ? (
          <dl className={s.trAvgs}>
            {items.map((x, i) => (
              <div key={x.n} className={s.trAvg} data-st={x.st}>
                <dt>
                  <i className={s.dot} data-st={x.st} aria-hidden="true" />
                  {t('opp.tbl.col', { n: x.n })}
                  {x.tr && <small> · {t('opp.tbl.wWide', { p: pctW(w[i]) })}</small>}
                </dt>
                <dd>
                  {x.tr && x.tr.amount != null && <span className={s.amt}><Money>{fmt.money(x.tr.amount)}</Money></span>}
                  <span>{avgText(x, reading, t, fmt)}</span>
                </dd>
              </div>
            ))}
          </dl>
        ) : <p className={s.trLine}>{t(loading ? 'opp.tbl.loading' : 'opp.tbl.noHistory')}</p>}
        {plan?.tramos && <p className={s.trLine}>{t('opp.tbl.sr.row', { a: m(fmt.money(plan.today)), b: m(fmt.money(plan.wait)) })}</p>}
        {reading && <p className={s.trLine}>{t(`opp.row.rsiZone.${zone}`, { v: reading.rsi == null ? '' : Math.round(reading.rsi) })}</p>}
        <Facts it={it} r={reading} t={t} fmt={fmt} />
        {onOpen && <button type="button" className={s.trOpen} onClick={() => onOpen(it.t)}>{t('opp.open', { t: it.t })}</button>}
      </div>
    </li>
  )
}

/**
 * plan: planCapital(...) con ok:true, o null (sin monto: solo distancias).
 * mine / watch: [{ t, name? }] en orden; readings: { t: readSignal | null }.
 */
export default function TramosTable({ plan, mine, watch, readings, t, fmt, lad = DEFAULT_LADDER, onOpen }) {
  const { m } = useMoney()
  const uid = useId()
  const w = LADDERS[lad] || LADDERS[DEFAULT_LADDER]
  const [open, setOpen] = useState(() => new Set())
  const [totOpen, setTotOpen] = useState(false)
  const toggle = (tk) => setOpen(prev => {
    const next = new Set(prev)
    if (next.has(tk)) next.delete(tk)
    else next.add(tk)
    return next
  })
  const loading = (tk) => !(tk in readings)
  const rows = plan?.rows || []
  const inPlan = new Set(rows.map(r => r.t))
  const info = Object.fromEntries([...mine, ...watch].map(i => [i.t, i]))
  const mineRest = mine.filter(i => !inPlan.has(i.t))
  const watchRest = watch.filter(i => !inPlan.has(i.t))
  const cols = plan ? columnTotals(plan) : null
  const pctW = (x) => pctIn(t, Math.round(x * 100))
  const row = (it, extra) => (
    <AssetRow key={it.t} it={it} open={open.has(it.t)} onToggle={() => toggle(it.t)} detailId={`${uid}-${it.t}`}
      onOpen={onOpen} t={t} fmt={fmt} w={w} {...extra} />
  )
  return (
    <div className={s.tramos} data-tramos="">
      <p id={`${uid}-cap`} className={s.trCap}>{t(plan ? 'opp.tbl.caption' : 'opp.tbl.captionDist')}</p>
      <ul className={s.trList} aria-labelledby={`${uid}-cap`}>
        {rows.map(r => row({ ...(info[r.t] || {}), t: r.t }, { reading: r.reading, loading: loading(r.t), plan: r }))}
        {mineRest.map(it => row(it, { reading: readings[it.t] || null, loading: loading(it.t), noAmount: !!plan }))}
      </ul>
      {watchRest.length > 0 && (
        <>
          <p id={`${uid}-watch`} className={s.trGrp}>{t('opp.tbl.watch')}</p>
          <ul className={s.trList} aria-labelledby={`${uid}-watch`}>
            {watchRest.map(it => row(it, { reading: readings[it.t] || null, loading: loading(it.t) }))}
          </ul>
        </>
      )}
      {plan && (
        <div className={s.trTot}>
          <button type="button" className={s.trTotBtn} aria-expanded={totOpen} aria-controls={`${uid}-tot`} onClick={() => setTotOpen(o => !o)}>
            <span>{t('opp.tot.toggle')}</span>
            <span className={s.amt}><Money>{fmt.money(plan.total)}</Money></span>
            <ChevronDown size={18} strokeWidth={2} aria-hidden="true" className={s.chev} />
          </button>
          <dl id={`${uid}-tot`} className={s.trAvgs} hidden={!totOpen}>
            {SMAS.map((n, i) => (
              <div key={n} className={s.trAvg}>
                <dt>{t('opp.tbl.col', { n })}<small> · {t('opp.tbl.wWide', { p: pctW(w[i]) })}</small></dt>
                <dd>
                  <span>{t('opp.tbl.total')} <Money>{shortAmount(cols.total[i])}</Money></span>
                  <span data-on={cols.today[i] > 0 || undefined}>{t('opp.tbl.today')} <Money>{shortAmount(cols.today[i])}</Money></span>
                </dd>
              </div>
            ))}
            <div className={s.trAvg}>
              <dt>{t('opp.tbl.total')}</dt>
              <dd>
                <span><Money>{fmt.money(plan.total)}</Money></span>
                <span data-on={plan.today > 0 || undefined}>{t('opp.tbl.today')} <Money>{fmt.money(plan.today)}</Money></span>
              </dd>
            </div>
          </dl>
        </div>
      )}
      {plan && plan.noData > 0 && <p className={s.tblNote}>{t('opp.tbl.noDataNote', { v: m(fmt.money(plan.noData)) })}</p>}
    </div>
  )
}
