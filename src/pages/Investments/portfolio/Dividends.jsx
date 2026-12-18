// src/pages/Investments/portfolio/Dividends.jsx — Portafolio › Dividendos (F1).
// Lo que pagarían las posiciones en los próximos 12 meses con el rendimiento
// por dividendo que informa la fuente. Frecuencia y meses REALES
// (utils/investDividends.js): de la fuente o de los pagos que la persona
// registró; sin ninguno de los dos, el monto queda "sin calendario" y no se
// reparte en meses inventados (error de Invest corregido).
// Fase 3 (uiFlags.investV3, prop `v3`): Dividendos es el único lugar de los
// dividendos. Arriba lo cobrado (total, pagos, por activo y los últimos, con
// "Registrar un dividendo"), que antes vivía en Movimientos; debajo la
// proyección. Movimientos deja la lista de operaciones y un enlace aquí.
// Rediseño del 17-dic-2026 (etapa 1): con la fase 3 abre con la tarjeta
// morada común (InvestHero): lo cobrado en grande, "≈ US$9 por mes en los
// próximos 12 meses" y el gráfico de 12 meses (antes la tarjeta "Proyección a
// 12 meses", al fondo); debajo "Registrar un dividendo" y luego las tablas.
import { useEffect, useMemo } from 'react'
import { ListPlus, RefreshCw } from 'lucide-react'
import Money, { useMoney } from '../../../components/Money.jsx'
import { projectDividends } from '../../../utils/investDividends.js'
import { sortOpsDesc } from '../../../utils/investLedger.js'
import { fundamentalSources, monthsSummary, movementTotals } from './view.js'
import Sources from './Sources.jsx'
import HypoTag from '../legal/HypoTag.jsx'
import { plainFrame } from './Positions.jsx'
import InvestHero, { HeroActions } from '../hub/InvestHero.jsx'
import { moneyLocale } from '../../../utils/index.js'
import { TermText } from '../glossary/Term.jsx'
import s from './portfolio.module.css'
import { unitKey } from '../units.js'

// Etiquetas del gráfico de 12 meses (arreglo del 26-nov-2026: se cortaban,
// "$8…"). Monto corto ($352K, $8,1M) y solo en las barras altas que no
// tienen vecina con etiqueta, así cada una puede ocupar el ancho de dos
// columnas sin pisarse. Los montos exactos siguen en la lista de abajo y en
// la descripción del gráfico para lectores de pantalla.
export function compactMoney(full) {
  const m = /^([^\d]*)([\d.,\s\u00a0\u202f]*\d)(.*)$/.exec(String(full || ''))
  if (!m) return full
  const [, pre, body, post] = m
  const groups = body.split(/[.,\s\u00a0\u202f]/)
  const dec = groups.length > 1 && groups[groups.length - 1].length === 2 ? groups.pop() : ''
  const n = Number(`${groups.join('')}${dec ? `.${dec}` : ''}`)
  if (!Number.isFinite(n)) return full
  const loc = moneyLocale()
  const short = (v, suf) => `${pre}${v.toLocaleString(loc, { maximumFractionDigits: v < 10 ? 1 : 0 })}${suf}${post}`
  if (n >= 1e9) return short(n / 1e9, 'B')
  if (n >= 1e6) return short(n / 1e6, 'M')
  if (n >= 1e3) return short(n / 1e3, 'K')
  return `${pre}${Math.round(n).toLocaleString(loc)}${post}`
}
export function pickBarLabels(values, minShare = 0.35) {
  const max = Math.max(0, ...values)
  const out = new Set()
  if (!(max > 0)) return out
  const order = values.map((v, i) => i).filter(i => values[i] >= max * minShare).sort((a, b) => values[b] - values[a] || a - b)
  for (const i of order) if (!out.has(i - 1) && !out.has(i + 1)) out.add(i)
  return out
}

// Últimos pagos que se muestran en "Cobrados" (la lista completa sigue en
// Movimientos, filtrable por tipo).
export const RECENT_DIVIDENDS = 5
export function recentDividends(ops, n = RECENT_DIVIDENDS) {
  return sortOpsDesc((ops || []).filter(o => o.type === 'dividend')).slice(0, n)
}

// Lo cobrado: total y pagos en la moneda elegida, por activo y los últimos.
function Collected({ pb, fmt, t, actions, inHero = false }) {
  const mt = useMemo(() => movementTotals(pb.ops, pb.ccyOf, pb.toUsd), [pb.ops, pb.ccyOf, pb.toUsd])
  const recent = useMemo(() => recentDividends(pb.ops), [pb.ops])
  const record = inHero ? null : (
    <div className={s.actionsRow}>
      <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => actions.openTrade({ type: 'dividend' })}>
        <ListPlus size={18} aria-hidden="true" />{t('pf.div.got.record')}
      </button>
    </div>
  )
  let body
  if (pb.opsState === 'loading') body = <p className={s.note} role="status">{t('pf.loading')}</p>
  else if (pb.opsState === 'missing') body = <p className={s.note}>{t('pf.mov.missing')}</p>
  else if (pb.opsState === 'error') body = <p className={s.note} role="alert">{t('pf.mov.loadError')}</p>
  // Todos en una moneda sin tipo de cambio: sí hay cobrados, solo que no se pueden sumar.
  else if (!mt.dividendPays && mt.dividendsExcluded > 0) body = <><p className={s.note}>{t('pf.div.got.allNoFx')}</p>{record}</>
  else if (!mt.dividendPays) body = <><p className={s.note}>{t('pf.div.got.empty')}</p>{record}</>
  else {
    body = (
      <>
        {!inHero && <div className={s.cells}>
          <div className={s.cell}>
            <span className={s.cellLabel}>{t('pf.div.got.total')}</span>
            <span className={s.cellValue}><Money>{fmt.money(mt.dividends)}</Money></span>
            <span className={s.cellSub}>{t(mt.dividendPays === 1 ? 'pf.div.got.pays.one' : 'pf.div.got.pays.many', { n: mt.dividendPays })}</span>
          </div>
          <div className={s.cell}>
            <span className={s.cellLabel}>{t('pf.div.got.assets')}</span>
            <span className={s.cellValue}>{mt.divRows.length}</span>
          </div>
        </div>}
        {record}
        <div className={s.tableScroll}>
          <table className={s.table}>
            <caption>{t('pf.div.got.byAsset')}</caption>
            <thead><tr><th scope="col">{t('pf.col.asset')}</th><th scope="col">{t('pf.col.pays')}</th><th scope="col">{t('pf.col.total', { ccy: fmt.dccy })}</th></tr></thead>
            <tbody>{mt.divRows.map(r => <tr key={r.t}><th scope="row">{r.t}</th><td>{r.n}</td><td><Money>{fmt.money(r.usd)}</Money></td></tr>)}</tbody>
          </table>
        </div>
        <h3 className={s.sectionTitle}>{t('pf.div.got.recent')}</h3>
        <ul className={s.list}>
          {recent.map(o => {
            const ccy = o.currency || (o.ticker ? pb.ccyOf(o.ticker) : 'USD') || 'USD'
            return (
              <li key={o.uid} className={s.item}>
                <div className={s.divRow}>
                  <div className={s.rowMain}>
                    <span className={s.rowTitle}>{o.ticker || '—'}</span>
                    <span className={s.rowSub}>{fmt.date(o.date)}{o.reinvested ? ` · ${t('pf.op.drip')}` : ''}</span>
                  </div>
                  <div className={s.rowRight}>
                    <span className={s.rowValue}><Money>{fmt.inCcy(Number(o.amount) || 0, ccy, { signed: false })}</Money></span>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
        {mt.dividendsExcluded > 0 && <p className={s.note}>{t('pf.div.got.noFx')}</p>}
        <p className={s.note}>{t('pf.div.got.note')}</p>
      </>
    )
  }
  return (
    <section className={s.section} aria-labelledby="pf-div-got">
      <h2 id="pf-div-got" className={s.sectionTitle}><TermText text={t('pf.div.got.title')} ids={['dividend']} /></h2>
      {body}
    </section>
  )
}

export default function Dividends({ pb, fmt, demo, t, actions, v3 = false, frame = plainFrame }) {
  if (v3) return <DividendsV3 pb={pb} fmt={fmt} demo={demo} t={t} actions={actions} frame={frame} />
  return frame({ children: <Projection pb={pb} fmt={fmt} demo={demo} t={t} actions={actions} v3={false} /> })
}

// Las 12 barras del año que viene (en la tarjeta morada o en una sección).
function MonthBars({ proj, fmt, t, hero = false }) {
  const { m } = useMoney()
  const max = Math.max(0, ...proj.months.map(x => x.usd))
  const summary = monthsSummary(proj.months, fmt.monthLong, (usd) => m(fmt.money(usd)))
  const labeled = pickBarLabels(proj.months.map(x => x.usd))
  return (
    <div className={`${s.bars} ${hero ? s.barsHero : ''}`} role="img" aria-label={t('pf.div.monthsAria', { list: summary })}>
      {proj.months.map((x, i) => (
        <div key={x.ym} className={s.bar}>
          <span className={s.barAmt} aria-hidden="true" data-edge={i === 0 ? 'start' : i === proj.months.length - 1 ? 'end' : undefined}>{x.usd > 0 && labeled.has(i) ? m(compactMoney(fmt.money(x.usd))) : ''}</span>
          <span className={s.barFill} data-empty={x.usd > 0 ? undefined : 'true'} style={{ height: x.usd > 0 ? Math.max(6, Math.round((x.usd / max) * (hero ? 64 : 90))) : 3 }} aria-hidden="true" />
          <span className={s.barLabel} aria-hidden="true">{fmt.monthShort(x.ym)}</span>
        </div>
      ))}
    </div>
  )
}

// Fase 3: lo cobrado en la tarjeta, la proyección como contexto y gráfico.
function DividendsV3({ pb, fmt, demo, t, actions, frame }) {
  const { loadFundamentals } = pb
  useEffect(() => { if (pb.phase === 'ready') loadFundamentals() }, [pb.phase, loadFundamentals])
  const mt = useMemo(() => movementTotals(pb.ops, pb.ccyOf, pb.toUsd), [pb.ops, pb.ccyOf, pb.toUsd])
  const f = pb.funds
  const proj = useMemo(() => projectDividends({ rows: pb.positions.rows, fundamentals: f.data, ops: pb.ops, toUsd: pb.toUsd }), [pb.positions.rows, f.data, pb.ops, pb.toUsd])
  if (pb.phase === 'loading') return frame({ children: <p className={s.note} role="status">{t('pf.loading')}</p> })
  const projReady = pb.holdings.length > 0 && f.phase === 'ready' && proj.rows.length > 0
  const pays = mt.dividendPays ? t(mt.dividendPays === 1 ? 'pf.div.got.pays.one' : 'pf.div.got.pays.many', { n: mt.dividendPays }) : t('pf.hero.div.none')
  const ahead = projReady
    ? t('pf.hero.div.ahead', { v: fmt.money(proj.monthlyAvgUsd) })
    : pb.holdings.length > 0 && (f.phase === 'loading' || f.phase === 'idle') ? t('pf.hero.div.aheadLoading') : null
  const hero = (
    <InvestHero id="pf-div" label={t('pf.hero.div.label')}
      value={<Money>{fmt.money(mt.dividends)}</Money>}
      sentence={<Money>{ahead ? `${pays} · ${ahead}` : pays}</Money>}
      chart={projReady && proj.scheduledUsd > 0 ? <MonthBars proj={proj} fmt={fmt} t={t} hero /> : null} />
  )
  const buttons = (
    <HeroActions label={t('pf.hero.actions')}
      primary={{ label: t('pf.div.got.record'), icon: ListPlus, onClick: () => actions.openTrade({ type: 'dividend' }) }} />
  )
  return frame({ hero, buttons, children: (
    <>
      <Collected pb={pb} fmt={fmt} t={t} actions={actions} inHero />
      <h2 className={s.sectionTitle}>{t('pf.div.proj.title')}<HypoTag /></h2>
      <Projection pb={pb} fmt={fmt} demo={demo} t={t} actions={actions} v3 nested inHero />
    </>
  ) })
}

function Projection({ pb, fmt, demo, t, actions, v3, nested = false, inHero = false }) {
  const { m } = useMoney()
  const H = nested ? 'h3' : 'h2'
  const { loadFundamentals } = pb
  useEffect(() => { if (pb.phase === 'ready') loadFundamentals() }, [pb.phase, loadFundamentals])
  const f = pb.funds
  const proj = useMemo(() => projectDividends({ rows: pb.positions.rows, fundamentals: f.data, ops: pb.ops, toUsd: pb.toUsd }), [pb.positions.rows, f.data, pb.ops, pb.toUsd])
  const srcNames = demo && (f.sample || f.sample == null) ? [] : fundamentalSources(f.data)

  if (pb.phase === 'loading') return <p className={s.note} role="status">{t('pf.loading')}</p>
  if (!pb.holdings.length) {
    return (
      <section className={s.empty} aria-labelledby="pf-div-empty">
        <H id="pf-div-empty" className={s.emptyTitle}>{t('pf.div.emptyTitle')}</H>
        <div className={s.actionsRow}><button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => actions.addPosition()}>{t('pf.add.position')}</button></div>
      </section>
    )
  }
  if (f.phase === 'loading' || f.phase === 'idle') {
    return <p className={s.note} role="status">{t('pf.div.loading', { n: proj.positions })}</p>
  }
  const retry = <button type="button" className={s.btn} onClick={() => loadFundamentals({ force: true })}><RefreshCw size={16} aria-hidden="true" />{t('pf.retry')}</button>
  if (f.phase === 'error') {
    return <div className={s.notice} role="alert"><strong>{t('pf.div.errorTitle')}</strong><span>{t('pf.div.errorBody')}</span><div className={s.noticeActions}>{retry}</div></div>
  }
  if (!proj.rows.length) {
    return (
      <div className={s.notice} role="status">
        <strong>{t('pf.div.noneTitle')}</strong>
        <span>{t('pf.div.noneBody', { n: proj.positions })}</span>
        {proj.noReply > 0 && <span>{t('pf.div.noReply', { n: proj.noReply })}</span>}
        {proj.noReply > 0 && <div className={s.noticeActions}>{retry}</div>}
      </div>
    )
  }

  const freqLabel = (r) => {
    const base = t(`pf.freq.${r.freq}`)
    if (r.source === 'history') return `${base} · ${t('pf.freq.fromHistory')}`
    if (r.source === 'api') return `${base} · ${t('pf.freq.fromSource')}`
    return base
  }
  return (
    <>
      <p className={s.note}>{t('pf.div.sub')}</p>
      <section className={inHero ? s.cells : s.band} aria-label={t('pf.div.bandLabel')}>
        <div className={s.stat}>
          <span className={s.statLabel}>{t('pf.div.annual')}</span>
          <span className={s.statValue}><Money>{fmt.money(proj.totalUsd)}</Money></span>
          {fmt.dccy !== 'USD' && <span className={s.statSub}>≈ <Money>{fmt.inCcy(proj.totalUsd, 'USD')}</Money></span>}
        </div>
        <div className={s.stat}>
          <span className={s.statLabel}>{t('pf.div.monthly')}</span>
          <span className={s.statValue}><Money>{fmt.money(proj.monthlyAvgUsd)}</Money></span>
          <span className={s.statSub}>{t('pf.div.monthlySub')}</span>
        </div>
        <div className={s.stat}>
          <span className={s.statLabel}>{t('pf.div.yield')}</span>
          <span className={s.statValue}>{fmt.pct(proj.yieldPct, { decimals: 2 })}</span>
          <span className={s.statSub}>{t('pf.div.yieldSub')}</span>
        </div>
        <div className={s.stat}>
          <span className={s.statLabel}>{t('pf.div.paying')}</span>
          <span className={s.statValue}>{t('pf.div.payingOf', { n: proj.paying, total: proj.positions })}</span>
          {proj.noReply > 0 && <span className={s.statSub}>{t('pf.div.noReplyShort', { n: proj.noReply })}</span>}
        </div>
      </section>
      {proj.excluded > 0 && <p className={s.note}>{t(proj.excluded === 1 ? 'pf.div.excluded.one' : 'pf.div.excluded.many', { n: proj.excluded })}</p>}

      <section className={s.section} aria-labelledby="pf-div-months">
        <H id="pf-div-months" className={s.sectionTitle}>{t('pf.div.months')}</H>
        {proj.scheduledUsd > 0
          ? (inHero ? null : <MonthBars proj={proj} fmt={fmt} t={t} />)
          : <p className={s.note}>{t('pf.div.noCalendar')}</p>}
        {proj.unscheduledUsd > 0 && (
          <p className={s.note}>{t(v3 ? 'pf.div.unscheduledHere' : 'pf.div.unscheduled', { amount: m(fmt.money(proj.unscheduledUsd)), list: proj.rows.filter(r => !r.months?.length).map(r => r.t).join(', ') })}</p>
        )}
        <p className={s.note}>{t('pf.div.note')}</p>
      </section>

      <section className={s.section} aria-labelledby="pf-div-rows">
        <H id="pf-div-rows" className={s.sectionTitle}>{t('pf.div.byPosition')}</H>
        <ul className={s.list}>
          {proj.rows.map(r => (
            <li key={r.t} className={s.item}>
              <div className={s.divRow}>
                <div className={s.rowMain}>
                  <span className={s.rowTitle}>{r.t}</span>
                  <span className={s.rowSub}>{t(unitKey('pf.pos.units', r.sh), { n: fmt.units(r.sh) })} · {t('pf.div.perShare')} <Money>{fmt.native(r.perShareYear, r.ccy)}</Money></span>
                  <span className={s.rowSub}>{freqLabel(r)}{r.months?.length ? ` · ${r.months.map(mm => fmt.monthShort(`2000-${String(mm).padStart(2, '0')}`)).join(', ')}` : ''}</span>
                </div>
                <div className={s.rowRight}>
                  <span className={s.rowValue}><Money>{fmt.money(r.annualUsd)}</Money></span>
                  <span className={s.rowMeta}>{t('pf.div.rowYield', { p: fmt.pct(r.yieldPct, { decimals: 2 }) })}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <Sources t={t} src={{}} fundamentals={srcNames} fx={fmt.dccy !== 'USD' || proj.rows.some(r => r.ccy !== 'USD')} />
    </>
  )
}
