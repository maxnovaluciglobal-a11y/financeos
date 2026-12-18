// src/pages/Investments/oportunidades/TramosTable.jsx — Planificar › Tus tramos:
// de nuevo una tabla (17-dic-2026, pedido de Walter: las filas con cuatro
// puntos de la mañana costaban más de leer que la tabla de antes).
//
// Una fila por activo y cinco columnas: 20 d · 50 d · 100 d · 200 d y, con un
// monto, "Hoy". Cada celda de media dice ● (neutro, no un visto bueno; I-15) cuando el precio está en o bajo
// esa media (el mismo criterio de signals.js), el % por encima cuando no
// ("+6 %") y "—" sin media; ámbar si la regla de RSI lo frena. Cada celda
// lleva su texto para lector de pantalla (nunca solo color ni solo un signo).
// "Hoy" es la parte del monto de ese activo con el precio en o bajo su media
// (planCapital: today), o "espera" si ningún tramo se marca.
// Toda la fila abre su detalle (el botón del símbolo se estira sobre la
// fila): la frase de la fila, el % exacto contra cada media y el monto de
// cada tramo, el RSI con una línea que lo explica, el precio y la caída
// desde el máximo, y "Abrir la ficha". Lo que sigues va como segundo grupo de
// la misma tabla, solo con la distancia. Debajo, una línea de leyenda y, con
// monto, "Totales por media". Cabe en 320–390 px sin barra horizontal:
// encabezados cortos, cifras tabulares y el nombre chico bajo el símbolo.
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
import Term from '../glossary/Term.jsx'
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

// Monto corto: sin "US$" (lo dice la leyenda) y sin ",00".
export function shortAmount(v) {
  const n = Number(v)
  const whole = cents(n) % 100 === 0
  return n.toLocaleString(moneyLocale(), { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })
}

// Porcentaje en la convención del idioma (opp.pct): "10 %" en es/pt/de,
// "10%" en inglés. Recibe la salida de fmt.pct o una cifra sin signo de %.
export const pctIn = (t, str) => t('opp.pct', { p: String(str).replace(/[\u202F\u00A0 ]?%$/, '') })

/**
 * Estado de cada media para las celdas y el detalle:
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

/**
 * Lo que dice una celda de media. → { mark, sr }: mark es lo que se ve
 * ("●", "+6 %", "—") y sr, el texto para lector de pantalla.
 * El % por encima va sin decimales desde 1 % y con uno bajo 1 % ("+0,4 %").
 */
export function cellOf(it, t, fmt) {
  if (it.st === 'hit' || it.st === 'rsi') return { mark: '●', sr: t(`opp.dot.${it.st}`) }
  if (it.st === 'none' || it.dist == null) return { mark: '—', sr: t('opp.dot.none') }
  const abs = Math.abs(it.dist)
  const decimals = abs < 0.0095 ? 1 : 0
  return {
    mark: pctIn(t, fmt.pct(abs, { signed: true, decimals })),
    sr: t('opp.tbl.sr.above', { p: pctIn(t, fmt.pct(abs, { decimals })) }),
  }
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

// Celda "Hoy": la parte de este activo con el precio en o bajo su media.
function TodayCell({ kind, plan, t }) {
  if (kind === 'watch') return <td className={s.ttToday}><span className="sr-only">{t('opp.tbl.noAmount')}</span></td>
  if (kind === 'rest') return <td className={s.ttToday} data-st="none"><span aria-hidden="true">—</span><span className="sr-only">{t('opp.tbl.noAmount')}</span></td>
  if (!plan?.tramos) return <td className={s.ttToday} data-st="none"><span aria-hidden="true">—</span><span className="sr-only">{t('opp.tbl.noHistory')}</span></td>
  if (plan.today > 0) return <td className={s.ttToday} data-st="hit"><Money>{shortAmount(plan.today)}</Money></td>
  // Neutro (I-06): "—" a la vista y "sin tramo marcado hoy" para el lector de
  // pantalla; nunca "espera" (se leía como "no compres todavía").
  return <td className={s.ttToday} data-st="wait"><span aria-hidden="true">—</span><span className="sr-only">{t('opp.tbl.wait')}</span></td>
}

function AssetRows({ it, kind, reading, loading, plan = null, hasAmount, open, onToggle, detailId, onOpen, t, fmt, w }) {
  const { m } = useMoney()
  const items = avgStates(reading, plan?.tramos || null)
  const sent = rowSentence(reading, items, loading)
  const pctW = (x) => pctIn(t, Math.round(x * 100))
  const zone = reading ? rsiZone(reading.rsi) : 'na'
  const span = SMAS.length + 1 + (hasAmount ? 1 : 0)
  return (
    <>
      <tr className={s.ttRow} data-open={open || undefined}>
        <th scope="row" className={s.ttAsset}>
          <button type="button" className={s.ttBtn} aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
            <span className={s.ttTk}>
              <span className={s.tk} data-long={it.t.length > 5 || undefined}>{it.t}</span>
              <ChevronDown size={14} strokeWidth={2} aria-hidden="true" className={`${s.chev} ${s.ttChev}`} />
            </span>
            {it.name && it.name !== it.t && <span className={s.ttName}>{it.name}</span>}
          </button>
        </th>
        {reading ? items.map(x => {
          const c = cellOf(x, t, fmt)
          return <td key={x.n} data-st={x.st}><span aria-hidden="true">{c.mark}</span><span className="sr-only">{t('opp.tbl.col', { n: x.n })}: {c.sr}</span></td>
        }) : (
          <td colSpan={SMAS.length} className={s.ttMsg}>{t(loading ? 'opp.tbl.loading' : 'opp.tbl.noHistory')}</td>
        )}
        {hasAmount && <TodayCell kind={kind} plan={plan} t={t} />}
      </tr>
      <tr id={detailId} className={s.ttDetailRow} hidden={!open}>
        <td colSpan={span}>
          <div className={s.trDetail}>
            <p className={s.trSent} data-k={sent.key}>{t(sent.key, sent.v)}</p>
            {reading && (
              <dl className={s.trAvgs}>
                {items.map((x, i) => (
                  <div key={x.n} className={s.trAvg} data-st={x.st}>
                    <dt>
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
            )}
            {plan?.tramos && <p className={s.trLine}>{t('opp.tbl.sr.row', { a: m(fmt.money(plan.today)), b: m(fmt.money(plan.wait)) })}</p>}
            {reading && <p className={s.trLine}>{t(`opp.row.rsiZone.${zone}`, { v: reading.rsi == null ? '' : Math.round(reading.rsi) })}</p>}
            <Facts it={it} r={reading} t={t} fmt={fmt} />
            {onOpen && <button type="button" className={s.trOpen} onClick={() => onOpen(it.t)}>{t('opp.open', { t: it.t })}</button>}
          </div>
        </td>
      </tr>
    </>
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
  const hasAmount = !!plan
  const cols = plan ? columnTotals(plan) : null
  const pctW = (x) => pctIn(t, Math.round(x * 100))
  const anyRsi = rows.some(r => (r.tramos || []).some(tr => tr.rsiBlocked && tr.state !== 'today'))
  const row = (it, extra) => (
    <AssetRows key={it.t} it={it} open={open.has(it.t)} onToggle={() => toggle(it.t)} detailId={`${uid}-${it.t}`}
      onOpen={onOpen} t={t} fmt={fmt} w={w} hasAmount={hasAmount} {...extra} />
  )
  const span = SMAS.length + 1 + (hasAmount ? 1 : 0)
  return (
    <div className={s.tramos} data-tramos="">
      <table className={s.tt} data-amt={hasAmount || undefined}>
        <caption className="sr-only">{t(plan ? 'opp.tbl.caption' : 'opp.tbl.captionDist')}</caption>
        <thead>
          <tr>
            <th scope="col" className={s.ttAsset}>{t('opp.tbl.colAsset')}</th>
            {SMAS.map(n => (
              <th key={n} scope="col"><Term id="ma" label={t('opp.tbl.col', { n })}>{t('opp.tbl.colN', { n })}</Term></th>
            ))}
            {hasAmount && <th scope="col" className={s.ttToday}><span aria-hidden="true">{t('opp.tbl.colToday')}</span><span className="sr-only">{t('opp.tbl.colTodayFull')}</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => row({ ...(info[r.t] || {}), t: r.t }, { kind: 'plan', reading: r.reading, loading: loading(r.t), plan: r }))}
          {mineRest.map(it => row(it, { kind: 'rest', reading: readings[it.t] || null, loading: loading(it.t) }))}
        </tbody>
        {watchRest.length > 0 && (
          <tbody data-watch="">
            <tr><th scope="colgroup" colSpan={span} className={s.ttGrp}>{t('opp.tbl.watch')}</th></tr>
            {watchRest.map(it => row(it, { kind: 'watch', reading: readings[it.t] || null, loading: loading(it.t) }))}
          </tbody>
        )}
      </table>
      <p className={s.legend}>
        {t('opp.tbl.legend')}
        {anyRsi && <> · <span data-st="rsi">{t('opp.tbl.legendRsi')}</span></>}
        {hasAmount && <> · {t('opp.tbl.legendToday')}</>}
      </p>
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
