// Mi lista (F4): los activos que sigues (tabla watchlist, RLS por cuenta) con
// precio y cambio del día, y debajo de cada uno su alerta de precio (desde el
// 26-nov-2026 las alertas ya no son otra sub-pestaña). Arriba, una fila con
// "+ Seguir" (con la búsqueda real, FollowSearch), "Nueva alerta" y "Comparar".
// La campana abre la hoja de alerta de ese activo con el símbolo puesto; tocar
// la fila (o su alerta) abre la ficha. Desde el 15-dic-2026 cada fila es
// compacta (≈ 64 px en un teléfono de 390 px): símbolo y nombre en una línea,
// el estado de tu regla en punto + palabra y la alerta en otra; dejar de seguir
// vive en "Editar lista" y la letra larga del pie, en "Cómo funciona".
// 17-dic-2026 (revisión a 375 px, aprobada por Walter): el nombre va debajo
// del símbolo; el estado de tu regla dice su media ("A 1,5 % de su media de
// 200 días"); cada alerta va en palabras y sin recortar debajo de la fila, con
// el botón "1 alerta"; "Seguir", "Alerta" y "Comparar" en una sola fila.
// 18-dic-2026 (I-38): esa fila va arriba de todo (antes del título), sin
// tarjeta morada: "Seguir" es la acción principal de la pantalla.
// En Vista completa, además tendencia, RSI, MACD, volumen y rango de 52
// semanas, con un año de cierres diarios (Invest renderWatch, :4379) y el
// filtro por tendencia.
import { useEffect, useId, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, BellPlus, ChevronDown, Equal, Plus, X } from 'lucide-react'
import Money from '../../../components/Money.jsx'
import { TREND_FILTERS, byTrend, followRow, trendCounts } from '../../../utils/investFollow.js'
import { alertsBySymbol } from '../../../utils/investAlerts.js'
import { fmtDecimal, fmtPct } from '../../../utils/index.js'
import { fmtPx } from '../asset/format.js'
import { dirOf, focusLater, pctOrDash } from './shared.js'
import { AlertLine, AlertsBar, BellBtn, ImportOld, OrphanAlerts, RowAlerts } from './AlertParts.jsx'
import { assetName } from './assetInfo.js'
import FollowSearch from './FollowSearch.jsx'
import { ruleByTicker } from '../reglas/rules.js'
import { readRule } from '../reglas/rulePrefs.js'
import { useReglasT } from '../reglas/dict.js'
import { StatePill, factText } from '../reglas/TusReglasHoy.jsx'
import ListEarnings from './ListEarnings.jsx'
import s from '../portfolio/portfolio.module.css'
import f from './follow.module.css'

const ICON = { up: ArrowUp, down: ArrowDown, flat: Equal }
// Columnas técnicas de la Vista completa, con su explicación en la leyenda.
const LEGEND = ['trend', 'rsi', 'macd', 'vol', 'range']
export function Day({ v }) {
  if (v == null) return <span className={s.rowSub}>—</span>
  const dir = dirOf(v)
  const Ic = ICON[dir]
  return <span className={`${s.rowMeta} ${s.tone}`} data-tone={dir}><Ic size={13} strokeWidth={2.4} aria-hidden="true" />{pctOrDash(v, { signed: true })}</span>
}

function Cell({ t, scored, missing, children }) {
  if (missing) return <span className={s.rowSub}>{t('fl.cell.na')}</span>
  if (!scored) return <span className={s.rowSub}>{t('fl.cell.calc')}</span>
  return children
}

export function rsiText(t, r) {
  if (r.rsi == null) return t('fl.cell.na')
  const n = fmtDecimal(r.rsi, 0)
  return r.rsiZone === 'high' ? t('fl.rsi.high', { n }) : r.rsiZone === 'low' ? t('fl.rsi.low', { n }) : t('fl.rsi.mid', { n })
}
export function macdText(t, r) {
  if (!r.macd) return t('fl.cell.na')
  const sgn = t(r.macd.sign === 'pos' ? 'fl.macd.pos' : 'fl.macd.neg')
  return r.macd.fading ? t('fl.macd.fading', { s: sgn }) : sgn
}

// Estados de tu regla que se muestran en la fila (punto + texto con su media).
const RULE_DOT = ['meets', 'near', 'far']
// Distancia a la media: 1 decimal bajo el 10 %, sin decimales desde ahí ("12 %").
const distPct = (v) => fmtPct(v, { decimals: Math.abs(v) >= 0.095 ? 0 : 1 })

// Estado de tu regla en palabras, con la media que usa tu escalera
// (classifyAsset: fact.n es la media, fact.dist la distancia). null si no hay
// lectura ('none', 'loading') o falta el dato.
export function ruleStatusText(t, r) {
  if (!r || !RULE_DOT.includes(r.state) || !r.fact?.n) return null
  const f = r.fact
  if (f.kind === 'meets') return t('fl.rs.meets', { n: f.n })
  if (f.kind === 'rsi') return f.rsi == null ? t('fl.rs.rsiNone', { n: f.n }) : t('fl.rs.rsi', { n: f.n, rsi: fmtDecimal(f.rsi, 0) })
  if (f.kind === 'dist' && f.dist != null) return t(r.state === 'near' ? 'fl.rs.near' : 'fl.rs.far', { n: f.n, p: distPct(f.dist) })
  return null
}

export default function ListPane({ t, d, full, demo = false, v3 = false, push, now = Date.now(), held = [], focusAlerts = false, onFocused, openNew = false, onNewOpened, onOpen, onAlert, onNewAlert, onCompare, onSay, onErr }) {
  const id = useId()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [trend, setTrend] = useState('all')
  const bySym = useMemo(() => alertsBySymbol(d.alerts.list), [d.alerts.list])
  const rows = useMemo(() => d.watch.list.map(tk => followRow(tk, d.quotes[tk] || null, full ? d.hist[tk] || null : null)), [d.watch.list, d.quotes, d.hist, full])
  const counts = trendCounts(rows)
  // Estado de tu regla por activo (mismas palabras que Tus reglas hoy).
  const { t: rt, ready: rulesReady } = useReglasT()
  const rule = useMemo(() => readRule(), [])
  const ruleOf = useMemo(() => ruleByTicker(d.watch.list, d.hist, rule), [d.watch.list, d.hist, rule])
  // Para el lector de pantalla: el botón de la fila lleva aria-label propio
  // (el mismo texto que se ve; "Sin lectura" también se dice).
  const ruleAria = (tk) => {
    const r = ruleOf[tk]
    if (!r || r.state === 'loading') return ''
    const txt = ruleStatusText(t, r)
    if (txt) return `. ${txt}`
    return rulesReady && r.state === 'none' ? `. ${rt('rul.st.none')}` : ''
  }
  // Vista completa (tabla): la etiqueta con su dato, como en Tus reglas hoy.
  const pill = (tk) => {
    const r = ruleOf[tk]
    if (!rulesReady || !r) return null
    const label = rt(`rul.st.${r.state}`)
    return (
      <span className={f.rule}>
        <StatePill state={r.state} label={label} />
        {r.state !== 'loading' && r.state !== 'none' && <span className={s.rowSub}>{factText(r, rt)}</span>}
      </span>
    )
  }
  // Fila: punto de color + el estado con su media (color y texto, nunca solo color).
  const dot = (tk) => {
    const r = ruleOf[tk]
    const txt = ruleStatusText(t, r)
    if (!txt) return null
    return <span className={f.rs} data-state={r.state} aria-hidden="true"><span className={f.dot} />{txt}</span>
  }
  const shown = full ? byTrend(rows, trend) : rows
  const empty = d.watch.phase !== 'loading' && d.watch.phase !== 'error' && !rows.length
  // Sin activos, el campo para seguir uno queda abierto.
  const formOpen = adding || empty
  const alertsOff = d.alerts.phase === 'error' && d.alerts.error === 'table_missing'
  const sumId = `${id}-al`
  // Llegada desde el aviso de una alerta (o Ajustes): las alertas a la vista.
  useEffect(() => {
    if (!focusAlerts) return
    focusLater(sumId)
    // Se consume: volver a Mi lista después no vuelve a saltar a las alertas.
    onFocused?.()
    try { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => document.getElementById(sumId)?.scrollIntoView?.({ block: 'center' })) } catch { /* sin DOM */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- onFocused cambia en cada render
  }, [focusAlerts, sumId])
  // Llegada desde Resumen ("Alerta"): la hoja "Nueva alerta" abierta, una vez,
  // cuando ya se sabe si las alertas se pueden crear.
  useEffect(() => {
    if (!openNew || d.alerts.phase === 'loading') return
    onNewOpened?.()
    if (!alertsOff) onNewAlert('')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- onNewOpened y onNewAlert cambian en cada render
  }, [openNew, d.alerts.phase, alertsOff])
  // Sin filas no hay nada que editar.
  useEffect(() => { if (!rows.length && editing) setEditing(false) }, [rows.length, editing])
  function toggleAdd() {
    setAdding(v => !v)
    if (!adding) focusLater(`${id}-add`)
  }

  // Seguir lo elegido en la búsqueda. Devuelve false si no se pudo.
  async function add(tk) {
    setBusy(true)
    const r = await d.follow(tk)
    setBusy(false)
    if (!r.ok) { onErr(r.error); return false }
    setAdding(false)
    onSay(t(r.data?.existed ? 'fl.list.exists' : 'fl.list.added', { t: tk }))
    return true
  }
  async function remove(tk) {
    const idx = d.watch.list.indexOf(tk)
    const si = shown.findIndex(r => r.t === tk)
    const next = shown[si + 1]?.t || shown[si - 1]?.t || null
    const r = await d.unfollow(tk)
    if (!r.ok) { onErr(r.error); return }
    // La fila desaparece con el botón que tenía el foco: pasa a la vecina o al título.
    focusLater(next ? rmId(next) : `${id}-h`)
    onSay(t('fl.list.removed', { t: tk }), { label: t('fl.undo'), onAction: () => d.refollow(tk, idx) })
  }

  const bell = (tk) => <BellBtn t={t} tk={tk} n={(bySym.get(tk) || []).length} onClick={() => onAlert(tk)} />
  const line = (tk) => <AlertLine t={t} list={bySym.get(tk)} quote={d.quotes[tk] || null} now={now} />
  const rmId = (tk) => `${id}-rm-${tk}`
  const removeBtn = (tk) => (
    <button type="button" id={rmId(tk)} className={s.iconBtn} onClick={() => remove(tk)} aria-label={t('fl.row.remove', { t: tk })}>
      <X size={18} strokeWidth={2} aria-hidden="true" />
    </button>
  )
  const price = (r) => (r.price != null ? <Money>{fmtPx(r.price, r.ccy || 'USD')}</Money> : <span className={s.rowSub}>{t('fl.row.noPrice')}</span>)

  return (
    <section className={s.section} aria-labelledby={`${id}-h`}>
      {/* I-38 (18-dic-2026, Walter): Mi lista no lleva tarjeta morada (excepción
          documentada en hub/InvestHero.jsx); "Seguir", la acción principal (lima),
          va arriba de todo, como el botón lima de las otras pestañas. Una sola
          fila de 320 a 390 px: la principal y dos secundarias compactas. */}
      <div className={f.actions} role="group" aria-label={t('fl.bar.label')}>
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${f.act}`} onClick={toggleAdd} aria-expanded={formOpen} aria-controls={`${id}-form`} disabled={empty}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />{t('fl.bar.follow')}
        </button>
        <button type="button" className={`${s.btn} ${f.act}`} onClick={() => onNewAlert('')} disabled={alertsOff || d.alerts.phase === 'loading'} aria-label={t('fl.al.new')}>
          <BellPlus size={16} strokeWidth={2} aria-hidden="true" />{t('fl.bar.alert')}
        </button>
        <button type="button" className={`${s.btn} ${f.act}`} onClick={() => onCompare(d.watch.list)}>{t('fl.bar.compare')}</button>
      </div>

      <div className={`${s.sectionHead} ${f.head}`}>
        <h2 id={`${id}-h`} className={s.sectionTitle} tabIndex={-1}>{t('fl.list.title')}</h2>
        {rows.length > 0 && (
          <button type="button" className={`${s.link} ${f.editBtn}`} onClick={() => setEditing(v => !v)}>
            {editing ? t('fl.list.editDone') : t('fl.list.edit')}
          </button>
        )}
      </div>
      {formOpen && d.watch.phase !== 'error' && (
        <div id={`${id}-form`}>
          <FollowSearch t={t} inputId={`${id}-add`} held={held} watch={d.watch.list} demo={demo} busy={busy}
            onFollow={add} onClose={empty ? null : () => { setAdding(false); focusLater(`${id}-h`) }} />
        </div>
      )}

      {d.watch.phase === 'loading' && <p className={s.note} role="status">{t('fl.loading')}</p>}
      {d.watch.phase === 'error' && (
        <div className={s.notice} data-tone="warn" role="alert">
          <span>{d.watch.error === 'session_required' ? t('fl.list.session') : t('fl.list.err')}</span>
          {d.watch.error !== 'session_required' && <div className={s.noticeActions}><button type="button" className={s.btn} onClick={d.reload}>{t('fl.retry')}</button></div>}
        </div>
      )}
      {d.watch.phase !== 'loading' && d.watch.phase !== 'error' && !rows.length && (
        <div className={s.empty}>
          <h3 className={s.emptyTitle}>{t('fl.list.empty.title')}</h3>
          <p className={s.note}>{t('fl.list.empty.body')}</p>
        </div>
      )}
      {rows.length > 0 && d.quotesFailed && <p className={s.note} role="status" data-tone="warn">{t('fl.list.noQuotes')}</p>}

      {rows.length > 0 && full && (
        <div className={s.actionsRow} role="group" aria-label={t('fl.filter.label')}>
          {TREND_FILTERS.map(k => (
            <button key={k} type="button" className={f.chip} aria-pressed={trend === k} onClick={() => setTrend(k)}>
              {t(`fl.trend.${k}`)} ({counts[k]})
            </button>
          ))}
        </div>
      )}

      {rows.length > 0 && !full && (
        <ul className={s.list}>
          {shown.map(r => {
            const al = bySym.get(r.t) || []
            const name = assetName(r.t, r.name)
            return (
              <li key={r.t} className={`${s.item} ${f.listRow}`}>
                <button type="button" className={f.row} onClick={() => onOpen(r.t)} aria-label={`${t('fl.row.open', { t: r.t })}${name ? ` (${name})` : ''}${ruleAria(r.t)}`}>
                  <span className={f.rowMain}>
                    <span className={f.tk}>{r.t}</span>
                    {name && <span className={f.name}>{name}</span>}
                    {dot(r.t)}
                  </span>
                  <span className={f.rowRight}>
                    <span className={s.rowValue}>{price(r)}</span>
                    <Day v={r.changePct} />
                  </span>
                </button>
                {/* Sin alertas: la campana crea una. Con alertas, el botón "1 alerta" va con ellas abajo. */}
                <span className={f.rowActs}>{!al.length && bell(r.t)}{editing && removeBtn(r.t)}</span>
                <RowAlerts t={t} tk={r.t} list={al} quote={d.quotes[r.t] || null} now={now} onClick={() => onAlert(r.t)} />
              </li>
            )
          })}
        </ul>
      )}

      {rows.length > 0 && full && (shown.length ? (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the table can scroll sideways on a phone; the region takes focus so keyboard users can scroll it (axe scrollable-region-focusable)
        <div className={s.tableScroll} tabIndex={0} role="region" aria-label={t('fl.list.title')}>
          <table className={`${s.table} ${f.wide}`}>
            <thead>
              <tr>
                <th scope="col">{t('fl.col.asset')}</th>
                <th scope="col">{t('fl.col.price')}</th>
                <th scope="col">{t('fl.col.day')}</th>
                <th scope="col">{t('fl.col.rule')}</th>
                {LEGEND.map(k => <th key={k} scope="col">{t(`fl.col.${k}`)}</th>)}
                <th scope="col"><span className={s.srOnly}>{t('fl.col.actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map(r => {
                const missing = d.hist[r.t] === null
                return (
                  <tr key={r.t}>
                    <th scope="row">
                      <button type="button" className={`${s.link} ${f.cellOpen}`} onClick={() => onOpen(r.t)} aria-label={t('fl.row.open', { t: r.t })}>
                        <span>{r.t}</span>{line(r.t)}
                      </button>
                    </th>
                    <td>{price(r)}</td>
                    <td><Day v={r.changePct} /></td>
                    <td>{pill(r.t)}</td>
                    <td><Cell t={t} scored={r.scored} missing={missing}>{r.trend ? t(`fl.trend.${r.trend}`) : t('fl.cell.na')}</Cell></td>
                    <td><Cell t={t} scored={r.scored} missing={missing}>{rsiText(t, r)}</Cell></td>
                    <td><Cell t={t} scored={r.scored} missing={missing}>{macdText(t, r)}</Cell></td>
                    <td><Cell t={t} scored={r.scored} missing={missing}>{r.vol == null ? t('fl.cell.na') : pctOrDash(r.vol, { signed: true, decimals: 0 })}</Cell></td>
                    <td>
                      {r.range ? (
                        <span className={f.range}>
                          <span className={f.rangeBar} aria-hidden="true"><span className={f.rangeDot} style={{ left: `${(r.range.pos * 100).toFixed(1)}%` }} /></span>
                          {t('fl.range.pos', { pct: pctOrDash(r.range.pos, { decimals: 0 }) })}
                          <span className={s.srOnly}> ({t('fl.range.title', { lo: fmtPx(r.range.lo, r.ccy || 'USD'), hi: fmtPx(r.range.hi, r.ccy || 'USD') })})</span>
                        </span>
                      ) : <Cell t={t} scored={r.scored} missing={missing}>{t('fl.cell.na')}</Cell>}
                    </td>
                    <td><span className={f.rowActs}>{bell(r.t)}{editing && removeBtn(r.t)}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className={s.note}>{t('fl.filter.none')}</p>)}

      {rows.length > 0 && full && (
        // Qué significa cada columna, visible (en el teléfono no hay "title").
        <dl className={f.legend} aria-label={t('fl.legend.label')}>
          {LEGEND.map(k => (
            <div key={k} className={f.legendItem}><dt className={f.legendTerm}>{t(`fl.col.${k}`)}</dt><dd>{t(`fl.col.${k}Hint`)}</dd></div>
          ))}
        </dl>
      )}

      {v3 && rows.length > 0 && <ListEarnings t={t} demo={demo} watch={d.watch.list} held={held} onOpen={onOpen} />}

      <AlertsBar t={t} d={d} push={push || { state: demo ? 'demo' : 'off', enable: () => {} }} now={now} sumId={sumId} />
      <OrphanAlerts t={t} d={d} watch={d.watch.list} now={now} onOpen={onOpen} onBell={onAlert} />

      {/* La pista de toque vive solo en "Cómo funciona" (barrido de texto 16-dic-2026). */}
      <details className={f.details}>
        <summary className={f.summary}>{t('fl.list.how')}<ChevronDown size={16} strokeWidth={2} aria-hidden="true" className={f.chev} /></summary>
        <div className={f.detailsBody}>
          {full && <p className={s.note}>{t('fl.list.introFull')}</p>}
          <p className={s.note}>{t('fl.list.foot2')}</p>
          {rulesReady && <p className={s.note}>{t(v3 ? 'fl.rule.noteV3' : 'fl.rule.note', { lad: rt(`rul.lad.${rule.ladder}`) })} {rt('rul.edu')}</p>}
          {d.alerts.list.length > 0 && <p className={s.note}>{t('fl.al.how')} {t('fl.al.foot')}</p>}
          <p className={s.note}>{t('fl.source')}</p>
          {!demo && !alertsOff && d.alerts.phase === 'ready' && <ImportOld t={t} d={d} onErr={onErr} />}
        </div>
      </details>
    </section>
  )
}
