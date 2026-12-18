// src/pages/Investments/portfolio/Positions.jsx — Portafolio › Posiciones (F1).
// Orden (rediseño del 26-nov-2026, propuesta 5): una banda compacta (valor,
// hoy, mayor peso; en Vista completa también riesgo al stop) con la
// moneda de las cifras al lado, "Tus posiciones", el total, la barra Agregar /
// Exportar / Moneda, la asignación por tipo y al pie las notas y avisos.
// Cada fila es un botón que abre la ficha del activo en "Mi posición": ahí
// están el detalle, el stop editable, Registrar operación, Editar y Eliminar
// (antes un desplegable en la fila). "Depositado frente a ganancia" queda solo
// en Resumen. Las filas suman el total (tipo de cambio de compra,
// utils/investPositions.js). Dirección siempre con flecha + signo + texto. En
// la vista esencial (utils/investView.js) no se muestran el riesgo al stop ni el
// capital de referencia: siguen en Vista completa.
// Rediseño del 17-dic-2026 (etapa 1): la tarjeta morada común (InvestHero)
// con "Valor de tus posiciones (sin efectivo)", la cifra, una oración (hoy y
// cuántas posiciones), la torta por tipo de activo (antes la barra del pie) y
// el aviso del límite en una línea chica; debajo "Agregar" (principal) y
// "Exportar"; luego las píldoras (PortfolioTab › frame) y la lista. La moneda
// de las cifras pasó a Ajustes › Inversiones.
// Mismo día, más tarde: dos chips sobre la torta, "Por tipo" y "Por sector"
// (recordado en el dispositivo). "Por sector" mira dentro de los fondos
// (utils/investSectors.js): torta con los 4 grupos más grandes y "Otros", una
// oración sobre la mayor exposición y la fecha del reparto de los fondos con
// "¿Cómo se calcula?". El aviso del límite queda en los dos modos.
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight, Equal, Download, Plus, RefreshCw, Upload, FileJson, ListPlus, PlusCircle } from 'lucide-react'
import Donut from '../../../components/charts/Donut.jsx'
import InvestHero, { HeroActions } from '../hub/InvestHero.jsx'
import Money from '../../../components/Money.jsx'
import SheetSelect from '../../../components/ui/SheetSelect.jsx'
import { allocation } from '../../../utils/investPositions.js'
import { driftHint, rebalanceBase } from '../../../utils/investRebalance.js'
import { capitalLine, priceSources, riskShare } from './view.js'
import { parseInput, toneOf } from './format.js'
import { ChooserSheet } from './sheets.jsx'
import Sources from './Sources.jsx'
import { shows } from '../../../utils/investView.js'
import { TermText } from '../glossary/Term.jsx'
import s from './portfolio.module.css'
import { unitKey } from '../units.js'
import NoteFold from '../../../components/ui/NoteFold.jsx'
import { sectorExposure, sectorSlices, topExposure } from '../../../utils/investSectors.js'
import { readAllocView3, saveAllocView3 } from './xray.js'
import CompanyView from './CompanyView.jsx'
import { useT } from '../../../i18n/useT.js'

// Torta por tipo de activo sobre la tarjeta morada (Donut, variant="hero").
const TYPE_TONE = { ETF: '0', Stock: '1', Crypto: '2', Otro: 'others' }
const SLICE_TONE = ['0', '1', '2', '3']

// Fondos que aportan a la mayor exposición: "VOO", "VOO y QQQ", "VOO, QQQ y otros fondos".
function fundList(funds, t) {
  if (funds.length === 1) return funds[0]
  if (funds.length === 2) return t('pf.sector.two', { a: funds[0], b: funds[1] })
  return t('pf.sector.more', { a: funds[0], b: funds[1] })
}

// Chips Por tipo / Por sector / Por empresa: botones con aria-pressed dentro
// de un grupo. "Por empresa" (Fase 2.6) trae su texto del diccionario de la sección.
export function ViewChips({ view, onChange, t }) {
  const { t: ti } = useT()
  const chips = [['type', t('pf.alloc.byType')], ['sector', t('pf.alloc.bySector')], ['company', ti('invest.xray.chip')]]
  return (
    <div className={s.viewChips} role="group" aria-label={t('pf.alloc.view')}>
      {chips.map(([k, label]) => (
        <button key={k} type="button" className={s.viewChip} aria-pressed={view === k} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  )
}

// Torta por sector + oración + fecha del reparto de los fondos.
export function SectorChart({ rows, fundamentals, fmt, t }) {
  const exp = useMemo(() => sectorExposure(rows, { fundamentals }), [rows, fundamentals])
  const top = topExposure(exp)
  if (!top) return null
  const slices = sectorSlices(exp.groups).map((g, i) => ({ key: g.key, label: t(`pf.sector.${g.key}`), value: g.share, tone: g.key === 'rest' ? 'others' : SLICE_TONE[i] || 'others' }))
  const pct = (f) => fmt.pct(f, { decimals: 0 })
  const vars = { sector: t(`pf.sector.${top.key}`), p: pct(top.share) }
  const sentence = top.funds.length ? t('pf.sector.topVia', { ...vars, funds: fundList(top.funds, t) }) : t('pf.sector.top', vars)
  return (
    <>
      <Donut slices={slices} pct={pct} label={t('pf.sector.title')} variant="hero" size={104} thickness={16} />
      <p className={s.sectorSentence}>{sentence}</p>
      {exp.asOf && <p className={s.sectorAsOf}>{t('pf.sector.asOf', { date: fmt.date(exp.asOf) })}</p>}
      <NoteFold label={t('pf.sector.howLabel')} className={s.heroFold}><p>{t('pf.sector.how')}</p></NoteFold>
    </>
  )
}

// Sin plantilla (pruebas que pintan la sub-pestaña sola): todo seguido.
export const plainFrame = ({ hero = null, buttons = null, children = null }) => <>{hero}{buttons}{children}</>

export function Dir({ n, size = 14 }) {
  const Ic = n > 0 ? ArrowUp : n < 0 ? ArrowDown : Equal
  return <Ic size={size} strokeWidth={2.2} aria-hidden="true" />
}

// Una fila = un botón que abre la ficha en "Mi posición" (un toque).
function PositionRow({ r, fmt, t, actions, limit }) {
  const id = `pf-row-${String(r.id ?? r.t).replace(/[^A-Za-z0-9_-]/g, '_')}`
  const excluded = r.status === 'nofx'
  return (
    <li className={s.item}>
      <button type="button" className={`${s.rowHead} ${s.rowOpen}`} aria-label={t('pf.pos.openA', { t: r.t })} aria-describedby={`${id}-m ${id}-r`} onClick={() => actions.openAsset(r.t, { tab: 'mine' })}>
        <span className={s.badge} aria-hidden="true">{r.t.replace(/-USD$/, '').slice(0, 4)}</span>
        <span className={s.rowMain} id={`${id}-m`}>
          <span className={s.rowTitle}>{r.t}{r.name ? <span className={`${s.rowSub} ${s.rowNameWide}`}> · {r.name}</span> : null}</span>
          {r.name && <span className={`${s.rowSub} ${s.rowNameNarrow}`}>{r.name}</span>}
          <span className={`${s.rowSub} ${s.rowLine}`}>
            {t(`pf.type.${r.type}`)} · {t(unitKey('pf.pos.units', r.sh), { n: fmt.units(r.sh) })}
            {r.weight != null && <> · {t('pf.pos.weight', { p: fmt.pct(r.weight, { decimals: 1 }) })}</>}
            {/* "Supera tu límite…" ya lo dice la banda de arriba: en la fila solo el
                ícono, con el texto para el lector de pantalla (barrido 2, 16-dic-2026). */}
            {r.overLimit && <> <span className={s.flag} title={t('pf.pos.overLimit', { limit })}><AlertTriangle size={12} strokeWidth={2.4} aria-hidden="true" /><span className="sr-only">{t('pf.pos.overLimit', { limit })}</span></span></>}
          </span>
        </span>
        <span className={s.rowRight} id={`${id}-r`}>
          <span className={s.rowValue}><Money>{excluded ? t('pf.noFx') : fmt.money(r.valueUsd)}</Money></span>
          {excluded ? <span className={s.rowMeta}>{t('pf.pos.notCounted')}</span>
            : r.status === 'cost' ? <span className={s.rowMeta}>{t('pf.pos.atCost')}</span>
            : (
              <span className={`${s.rowMeta} ${s.tone}`} data-tone={toneOf(r.plUsd)}>
                <Dir n={r.plUsd} size={12} /><Money>{fmt.money(r.plUsd, { signed: true })}</Money> ({fmt.pct(r.plPct, { signed: true })})
              </span>
            )}
        </span>
        <ChevronRight size={18} strokeWidth={2} aria-hidden="true" className={s.chev} />
      </button>
    </li>
  )
}

function CapitalLine({ pb, fmt, disp, t }) {
  const [editing, setEditing] = useState(false)
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const line = capitalLine(pb.capital, pb.positions.totals.cost)
  async function save(e) {
    e.preventDefault()
    const n = parseInput(v)
    if (!(n > 0)) { setErr(t('pf.cap.invalid')); return }
    const r = await pb.setCapital(disp.rate === 1 ? n : n / disp.rate)
    if (!r.ok) { setErr(t(r.error === 'demo' ? 'pf.err.demo' : 'pf.err.save_failed')); return }
    setEditing(false); setErr('')
  }
  if (editing) {
    return (
      <form className={s.inline} onSubmit={save} noValidate>
        <div className={s.field}>
          <label htmlFor="pf-cap" className={s.fieldLabel}>{t('pf.cap.label', { ccy: fmt.dccy })}</label>
          <input id="pf-cap" className={s.input} value={v} onChange={(e) => { setV(e.target.value); setErr('') }} inputMode="decimal" autoComplete="off"
            aria-invalid={err ? 'true' : undefined} aria-describedby={err ? 'pf-cap-err' : undefined} />
          {err && <p id="pf-cap-err" className={s.error} role="alert">{err}</p>}
        </div>
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>{t('pf.save')}</button>
        <button type="button" className={s.btn} onClick={() => { setEditing(false); setErr('') }}>{t('pf.cancel')}</button>
      </form>
    )
  }
  const startEdit = () => { setV(line ? String(Math.round((line.capital * disp.rate) * 100) / 100) : ''); setEditing(true) }
  return (
    <p className={s.note}>
      {line
        ? <>{t('pf.cap.ref')} <Money>{fmt.money(line.capital)}</Money> · {t('pf.cap.free')} <Money>{fmt.money(line.free)}</Money>{line.over ? ` ${t('pf.cap.over')}` : ''} </>
        : <>{t('pf.cap.none')} </>}
      <button type="button" className={s.link} onClick={startEdit}>{line ? t('pf.cap.change') : t('pf.cap.define')}</button>
    </p>
  )
}

export default function Positions({ pb, fmt, disp, demo, t, actions, targets, view = 'esencial', frame = plainFrame, figures = null }) {
  const [menu, setMenu] = useState(null) // 'add' | 'export'
  const [allocView, setAllocViewState] = useState(readAllocView3)
  const setAllocView = (v) => { setAllocViewState(v); saveAllocView3(v) }
  // "Por sector" usa el sector de los fundamentales (los mismos de Dividendos):
  // se piden solo al elegir esa vista; mientras tanto, el mapa fijo.
  const loadFundamentals = pb.loadFundamentals
  useEffect(() => { if (allocView === 'sector' && pb.phase === 'ready' && loadFundamentals) loadFundamentals() }, [allocView, pb.phase, loadFundamentals])
  const { rows, totals } = pb.positions
  const showStop = shows(view, 'stop')
  const share = riskShare(totals.risk, pb.capital, totals.value)
  const base = useMemo(() => rebalanceBase(rows), [rows])
  const drift = targets ? driftHint(base, targets) : null
  const alloc = allocation(rows)
  const src = priceSources(rows, pb.market.quotes, { demo: demo && pb.market.sample !== false })
  const foreign = rows.some(r => r.ccy && r.ccy !== 'USD')
  const top = totals.top
  // Sobre tu límite (I-08, 17-dic-2026): solo el dato ("VOO pesa 52,8 %, tu
  // límite es 25 %"). Ya no se dice con cuántas unidades "quedaría" dentro:
  // se leía como "vende N" y además usaba el total de hoy sin cambios.
  const busy = pb.phase === 'loading' || pb.market.phase === 'loading' || pb.market.phase === 'refreshing' || pb.phase === 'refreshing'

  if (pb.phase === 'loading') return frame({ children: <p className={s.note} role="status">{t('pf.loading')}</p> })
  if (pb.phase === 'error') {
    return frame({ children: (
      <div className={s.notice} role="alert">
        {t(pb.error === 'session_required' ? 'pf.err.session_required' : 'pf.loadError')}
        <div className={s.noticeActions}><button type="button" className={s.btn} onClick={pb.reload}><RefreshCw size={16} aria-hidden="true" />{t('pf.retry')}</button></div>
      </div>
    ) })
  }

  const addMenu = [
    { id: 'pos', icon: <Plus size={20} aria-hidden="true" />, label: t('pf.add.position'), sub: t('pf.add.positionSub'), onPick: () => actions.addPosition() },
    { id: 'op', icon: <ListPlus size={20} aria-hidden="true" />, label: t('pf.add.trade'), sub: t('pf.add.tradeSub'), onPick: () => actions.openTrade({ type: 'buy' }) },
    { id: 'csv', icon: <Upload size={20} aria-hidden="true" />, label: t('pf.add.csv'), sub: t('pf.add.csvSub'), onPick: actions.importCsv },
  ]
  addMenu.cancelLabel = t('pf.close')
  const exportMenu = [
    { id: 'pos', icon: <Download size={20} aria-hidden="true" />, label: t('pf.exp.positions'), sub: t('pf.exp.positionsSub'), onPick: actions.exportPositions, disabled: !rows.length },
    { id: 'ops', icon: <Download size={20} aria-hidden="true" />, label: t('pf.exp.ops'), sub: t('pf.exp.opsSub'), onPick: actions.exportOperations, disabled: !pb.ops.length },
    { id: 'json', icon: <FileJson size={20} aria-hidden="true" />, label: t('pf.exp.json'), sub: t('pf.exp.jsonSub'), onPick: actions.exportBackup },
    // Restaurar va junto a la copia que lo genera (15-dic-2026; antes estaba en Agregar).
    { id: 'restore', icon: <FileJson size={20} aria-hidden="true" />, label: t('pf.add.json'), sub: t('pf.add.jsonSub'), onPick: actions.restore },
  ]
  exportMenu.cancelLabel = t('pf.close')

  const refresh = (!demo || pb.market.sample === false) ? (
    <button type="button" className={s.iconBtn} onClick={pb.reload} disabled={busy} aria-label={t('pf.refresh')}>
      <RefreshCw size={18} aria-hidden="true" className={busy ? s.spin : undefined} />
    </button>
  ) : null
  const buttons = (
    <HeroActions label={t('pf.hero.actions')}
      primary={{ label: t('pf.add'), icon: PlusCircle, onClick: () => setMenu('add'), haspopup: 'dialog' }}
      secondary={[{ key: 'export', label: t('pf.export'), icon: Download, onClick: () => setMenu('export'), haspopup: 'dialog' }]}
      extra={refresh} />
  )
  const menus = (
    <>
      <ChooserSheet open={menu === 'add'} onClose={() => setMenu(null)} title={t('pf.add.title')} options={addMenu} />
      <ChooserSheet open={menu === 'export'} onClose={() => setMenu(null)} title={t('pf.exp.title')} options={exportMenu} />
    </>
  )

  // Vacío (I-26): sin la barra de acciones; las tres opciones de abajo ya son
  // "Agregar", y un segundo lima repetía lo mismo.
  if (!rows.length) {
    return frame({ buttons: null, children: (
      <>
        <section className={s.empty} aria-labelledby="pf-empty-title">
          <h2 id="pf-empty-title" className={s.emptyTitle}>{t('pf.empty.title')}</h2>
          <p className={s.note}>{t('pf.empty.body')}</p>
          <div className={s.choices}>
            <button type="button" className={s.choiceBtn} onClick={() => actions.addPosition()}><Plus size={20} aria-hidden="true" /><span>{t('pf.empty.add')}<small>{t('pf.empty.addSub')}</small></span></button>
            <button type="button" className={s.choiceBtn} onClick={actions.importCsv}><Upload size={20} aria-hidden="true" /><span>{t('pf.empty.csv')}<small>{t('pf.empty.csvSub')}</small></span></button>
            <button type="button" className={s.choiceBtn} onClick={() => actions.openTrade({ type: 'buy' })}><ListPlus size={20} aria-hidden="true" /><span>{t('pf.add.trade')}<small>{t('pf.add.tradeSub')}</small></span></button>
          </div>
        </section>
        {pb.ops.length > 0 && <p className={s.note}>{t('pf.empty.opsLeft', { n: pb.ops.length })}</p>}
        {menus}
        <Sources t={t} src={src} fx={false} />
      </>
    ) })
  }

  const n = rows.length
  // Límite por posición: solo si la persona eligió uno (sin valor por defecto, 17-dic-2026).
  const hasLimit = totals.limit != null && totals.limit > 0
  const over = hasLimit && top && top.weight * 100 > totals.limit
  // El total es el de toda la app (posiciones + efectivo en el bróker); la
  // lista de abajo suma solo las posiciones y lo dice ("Total en posiciones").
  const F = figures
  const totalUsd = F ? F.totalUsd : totals.value
  const splitLine = F && F.cashUsd > 0.005
    ? t('pf.hero.split', { p: fmt.money(F.positionsUsd), c: fmt.money(F.cashUsd) })
    : F && !F.withCash ? t('pf.hero.onlyPositions') : null
  const gainUsd = F && F.gainUsd != null ? F.gainUsd : totals.pl
  const gainPct = F ? F.gainPct : totals.plPct
  const slices = alloc.map(a => ({ key: a.type, label: t(`pf.alloc.${a.type}`), value: a.share, tone: TYPE_TONE[a.type] || 'others' }))
  const dayText = totals.dayPct != null
    ? t('pf.hero.day', { v: fmt.money(totals.day, { signed: true }), p: fmt.pct(totals.dayPct, { signed: true, decimals: 2 }) })
    : null
  const countText = t(n === 1 ? 'pf.pos.count.one' : 'pf.pos.count.many', { n })
  const hero = (
    <InvestHero id="pf-hero" label={t('pf.hero.label')}
      corner={<span>{t('pf.band.ccy', { ccy: fmt.dccy })}</span>}
      value={<Money>{fmt.money(totalUsd)}</Money>}
      sub={(fmt.dccy !== 'USD' || splitLine) ? (
        <>
          {fmt.dccy !== 'USD' && <>≈ <Money>{fmt.inCcy(totalUsd, 'USD')}</Money></>}
          {fmt.dccy !== 'USD' && splitLine && <br />}
          {splitLine && <Money><TermText text={splitLine} ids={['cash']} /></Money>}
        </>
      ) : null}
      sentence={<Money>{dayText ? `${dayText} · ${countText}` : countText}</Money>}
      chart={slices.length > 0 ? (
        <>
          <ViewChips view={allocView} onChange={setAllocView} t={t} />
          {allocView === 'sector'
            ? <SectorChart rows={rows} fundamentals={pb.funds?.data} fmt={fmt} t={t} />
            : allocView === 'company'
              ? <CompanyView rows={rows} pct={(f) => fmt.pct(f, { decimals: 0 })} date={(d) => fmt.date(d)} />
              : <Donut slices={slices} pct={(f) => fmt.pct(f, { decimals: 0 })} label={t('pf.alloc.title')} variant="hero" size={104} thickness={16} />}
        </>
      ) : null}
      note={top ? (
        <>
          {over && <AlertTriangle size={14} strokeWidth={2.4} aria-hidden="true" />}
          <span>
            {t(over ? 'pf.hero.topOver' : hasLimit ? 'pf.hero.top' : 'pf.hero.topNoLimit', { t: top.t, p: fmt.pct(top.weight, { decimals: 1 }), limit: totals.limit })}
            {showStop && <> · {t('pf.band.risk')}: <Money>{fmt.money(totals.risk > 0 ? -totals.risk : 0)}</Money>{share ? ` (${t(share.onCapital ? 'pf.band.riskOfCapital' : 'pf.band.riskOfValue', { p: fmt.pct(share.pct, { decimals: 1 }) })})` : ''}{totals.noStop > 0 ? `, ${t(totals.noStop === 1 ? 'pf.band.noStop.one' : 'pf.band.noStop.many', { n: totals.noStop })}` : ''}</>}
          </span>
        </>
      ) : null} />
  )
  return frame({ hero, buttons, children: (
    <>
      <section className={s.section} aria-labelledby="pf-pos-title">
        <div className={s.sectionHead}>
          <h2 id="pf-pos-title" className={s.sectionTitle}>{t('pf.pos.title')}</h2>
          <span className={s.sectionHint}>{t(n === 1 ? 'pf.pos.count.one' : 'pf.pos.count.many', { n })}</span>
        </div>
        <ul className={s.list}>
          {rows.map((r, i) => (
            // INV-N15: dos lotes del mismo ticker; la key es el id.
            <PositionRow key={r.id ?? `${r.t}-${i}`} r={r} fmt={fmt} t={t} actions={actions} limit={totals.limit} />
          ))}
        </ul>
        <div className={s.totalRow}>
          <strong>{t('pf.total')}</strong>
          <strong><Money>{fmt.money(totals.value)}</Money></strong>
          <span>{t('pf.band.pl')}</span>
          {/* "Ganancia total": la misma cifra que Resumen (desde que invertiste). */}
          <span className={s.tone} data-tone={toneOf(gainUsd)}><Dir n={gainUsd} size={12} /> <Money>{fmt.money(gainUsd, { signed: true })}</Money>{gainPct != null && <> ({fmt.pct(gainPct, { signed: true })})</>}</span>
          {/* La pérdida al stop va solo en la banda (barrido de texto 16-dic-2026). */}
        </div>
        {/* Solo con filas en otra moneda: con todo en USD no hay tipo de cambio que explicar. */}
        {foreign && <p className={s.note}>{t('pf.pos.sumNote')}</p>}
      </section>

      <div className={s.notes}>
        {drift && (
          <div className={s.notice} data-tone="warn">
            <span>{t(drift.count === 1 ? 'pf.drift.one' : 'pf.drift.many', { n: drift.count, t: drift.top.t, pts: fmt.pts(drift.top.pts) })}</span>
            <div className={s.noticeActions}><button type="button" className={s.btn} onClick={actions.goTargets}>{t('pf.drift.cta')}</button></div>
          </div>
        )}
        {totals.excluded > 0 && <p className={s.note}>{t(totals.excluded === 1 ? 'pf.note.noFx.one' : 'pf.note.noFx.many', { n: totals.excluded, ccy: totals.excludedCcys.join(', ') })}</p>}
        {Math.abs(totals.fxEffect) >= 0.5 && <p className={s.note}>{t('pf.note.fxEffect', { amount: fmt.money(totals.fxEffect, { signed: true }) })}</p>}
        {totals.fxUnknown > 0 && <p className={s.note}>{t(totals.fxUnknown === 1 ? 'pf.note.fxUnknown.one' : 'pf.note.fxUnknown.many', { n: totals.fxUnknown })}</p>}
        {totals.unpriced > 0 && <p className={s.note}>{t(totals.unpriced === 1 ? 'pf.note.unpriced.one' : 'pf.note.unpriced.many', { n: totals.unpriced })}</p>}
        {pb.market.phase === 'error' && <p className={s.note} role="status">{t('pf.note.marketError')}</p>}
        {showStop && <CapitalLine pb={pb} fmt={fmt} disp={disp} t={t} />}
        {fmt.dccy !== 'USD' && (
          <p className={s.note}>
            {disp.missing ? t('pf.note.dispMissing', { ccy: actions.dispCcy }) : t('pf.note.disp', { ccy: fmt.dccy, rate: fmt.units(Math.round(disp.rate * 100) / 100) })}
            {disp.fallback ? ` ${t('pf.note.dispFallback')}` : ''}
          </p>
        )}
        {pb.rates.ars && (fmt.dccy === 'ARS' || rows.some(r => r.ccy === 'ARS')) && (
          <div className={s.inline}>
            <p className={s.note} style={{ flex: '1 1 200px' }}>
              {t(pb.rates.ars.kind === 'MEP' ? 'pf.ars.mep' : 'pf.ars.oficial')}{pb.rates.ars.fallback ? ` ${t('pf.ars.fallback')}` : ''}
            </p>
            <div className={s.field} style={{ minWidth: 140 }}>
              <label htmlFor="pf-ars" className={s.fieldLabel}>{t('pf.ars.label')}</label>
              <SheetSelect id="pf-ars" className={s.select} value={pb.arsKind} onChange={(e) => pb.setArsKind(e.target.value)}>
                <option value="MEP">{t('pf.ars.optMep')}</option>
                <option value="Oficial">{t('pf.ars.optOficial')}</option>
              </SheetSelect>
            </div>
          </div>
        )}
        {foreign && <p className={s.note}>{t('pf.note.foreign', { ccy: fmt.dccy })}</p>}
        {showStop && <NoteFold label={t('pf.pos.footLabel')}><p className={s.note}>{t('pf.pos.foot')}</p></NoteFold>}
        <Sources t={t} src={src} fx={foreign || fmt.dccy !== 'USD'} ars={!!pb.rates.ars} />
      </div>
      {menus}
    </>
  ) })
}
