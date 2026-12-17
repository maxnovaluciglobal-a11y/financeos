// Descubrir (F4): listas fijas, iguales para todos (no son recomendaciones
// ni dependen del perfil), con datos reales de la API de Inversiones: precio,
// cambio del día y del último año. En Vista completa, además tendencia y RSI,
// filtros, tus propios símbolos y exportar lo que se ve a CSV (Invest
// renderScreenerSection, :4514).
// 17-dic-2026: la tabla pasó a filas (símbolo y nombre a la izquierda, precio
// y Hoy a la derecha, Último año debajo, "Seguir" visible): la tabla se
// cortaba a 375 px y el botón de seguir quedaba fuera de la pantalla.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, Download, Plus } from 'lucide-react'
import Money from '../../../components/Money.jsx'
import { investApi } from '../../../core/investApi.js'
import { runLimited } from '../../../utils/investHoy.js'
import {
  DEFAULT_FILTERS, DISCOVER_LISTS, DISCOVER_MAX, TREND_FILTERS, applyFilters, discoverCsv, discoverTickers, followRow, parseTickers,
} from '../../../utils/investFollow.js'
import { demoMarketApi, isSample } from '../../../demo/demoMarketApi.js'
import { fmtPx } from '../asset/format.js'
import { downloadText } from '../portfolio/format.js'
import { Day, rsiText } from './ListPane.jsx'
import s from '../portfolio/portfolio.module.css'
import f from './follow.module.css'

// Precios en un pedido (lotes de 10) y un año de cierres de cada uno, de a 3.
export function useDiscover(demo) {
  const [st, setSt] = useState({ key: null, tickers: [], quotes: {}, hist: {}, phase: 'idle' })
  const run = useRef(0)
  const load = useCallback(async (key, tickers) => {
    const n = ++run.current
    setSt({ key, tickers, quotes: {}, hist: {}, phase: 'loading' })
    const api = demo ? demoMarketApi : investApi
    const quotes = await api.quotes(tickers)
    if (n !== run.current) return
    setSt(x => ({ ...x, quotes }))
    await runLimited(tickers.map(t => async () => {
      const rows = await api.history(t, '1y', '1d')
      if (n === run.current) setSt(x => ({ ...x, hist: { ...x.hist, [t]: rows || null } }))
    }), 3, () => n === run.current)
    if (n === run.current) setSt(x => ({ ...x, phase: 'ready' }))
  }, [demo])
  // Demo: algo cayó al ejemplo (la API no respondió).
  const sample = Object.values(st.quotes).some(q => q?.sample) || Object.values(st.hist).some(isSample)
  return { ...st, sample, load }
}

// Lista de filas (17-dic-2026): cabe de 320 a 390 px sin scroll de costado.
// La fila abre la ficha; "Seguir" es un botón aparte de 44 px. `hist` dice qué
// historias ya llegaron (sin ella, "calculando…" en Último año, tendencia y RSI).
export function DiscoverList({ t, rows, hist, watch, full, onOpen, onFollow }) {
  return (
    <ul className={s.list} aria-label={t('fl.disc.title')}>
      {rows.map(r => {
        const on = watch.includes(r.t)
        const pending = !(r.t in hist)
        const calc = <span className={s.rowSub}>{t('fl.cell.calc')}</span>
        return (
          <li key={r.t} className={`${s.item} ${f.discItem}`}>
            {/* Sin aria-label: el lector dice símbolo, nombre, precio y Hoy (lo que se ve). */}
            {/* eslint-disable-next-line jsx-a11y/control-has-associated-label -- the name is the visible text inside (ticker, name, price, day change) */}
            <button type="button" className={f.discOpen} onClick={() => onOpen(r.t)}>
              <span className={f.rowMain}>
                <span className={f.line}>
                  <span className={f.tk}>{r.t}</span>
                  {r.name && r.name !== r.t && <span className={f.name}>{r.name}</span>}
                </span>
              </span>
              <span className={f.rowRight}>
                <span className={s.rowValue}>{r.price != null ? <Money>{fmtPx(r.price, r.ccy || 'USD')}</Money> : '—'}</span>
                <span className={f.discDay}><span className={f.discLbl}>{t('fl.col.day')}</span><Day v={r.changePct} /></span>
              </span>
            </button>
            <div className={f.discFoot}>
              <p className={f.discMeta}>
                <span className={f.discStat}><span className={f.discLbl}>{t('fl.col.year')}</span>{pending ? calc : <Day v={r.yearPct} />}</span>
                {full && <span className={f.discStat}><span className={f.discLbl}>{t('fl.col.trend')}</span>{pending ? calc : r.trend ? t(`fl.trend.${r.trend}`) : t('fl.cell.na')}</span>}
                {full && <span className={f.discStat}><span className={f.discLbl}>{t('fl.col.rsi')}</span>{pending ? calc : rsiText(t, r)}</span>}
              </p>
              <button type="button" className={`${f.chip} ${f.discFollow}`} aria-pressed={on} disabled={on} onClick={() => onFollow(r.t)}
                aria-label={on ? t('fl.disc.followingT', { t: r.t }) : t('fl.disc.followT', { t: r.t })}>
                {on ? <Check size={14} strokeWidth={2.2} aria-hidden="true" /> : <Plus size={14} strokeWidth={2.2} aria-hidden="true" />}
                {on ? t('fl.disc.following') : t('fl.disc.follow')}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function DiscoverPane({ t, full, demo, watch, onOpen, onFollow, onSay, onMarket = null, v3 = false }) {
  const id = useId()
  const dz = useDiscover(demo)
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState(null)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const { load } = dz

  useEffect(() => { if (!dz.key) load('etfBroad', discoverTickers('etfBroad', { v3 })) }, [dz.key, load, v3])

  const rows = useMemo(() => dz.tickers.map(tk => followRow(tk, dz.quotes[tk] || null, dz.hist[tk] || null)), [dz.tickers, dz.quotes, dz.hist])
  const shown = full ? applyFilters(rows, filters) : rows
  // Una fila sin dato ya se ve con "—" en la tabla: el aviso va solo si no llegó ninguna.
  const failed = dz.phase === 'ready' ? rows.filter(r => r.price == null && dz.hist[r.t] == null).map(r => r.t) : []
  const allFailed = failed.length > 0 && failed.length === rows.length
  const listMeta = DISCOVER_LISTS.find(l => l.id === dz.key)

  function runCustom(e) {
    e.preventDefault()
    const p = parseTickers(custom)
    if (!p.tickers.length) { setNote(t('fl.disc.emptyInput')); return }
    const parts = []
    if (p.cut) parts.push(t('fl.disc.cut', { n: DISCOVER_MAX }))
    if (p.bad.length) parts.push(t('fl.disc.bad', { list: p.bad.join(', ') }))
    setNote(parts.join(' ') || null)
    load('custom', p.tickers)
  }
  function exportCsv() {
    const csv = discoverCsv(shown, {
      ticker: t('fl.col.asset'), price: t('fl.col.price'), trend: t('fl.col.trend'), sma50: 'SMA 50', sma200: 'SMA 200', year: t('fl.col.year'),
      trends: { UP: t('fl.trend.UP'), MIX: t('fl.trend.MIX'), DOWN: t('fl.trend.DOWN') },
    })
    downloadText(`moyiq-descubrir-${dz.key || 'lista'}.csv`, csv, 'text/csv;charset=utf-8')
    onSay(t('fl.disc.csvDone'))
  }
  const setF = (k) => (e) => setFilters(x => ({ ...x, [k]: e.target.value }))
  const filtered = full && (filters.rsiMin !== DEFAULT_FILTERS.rsiMin || filters.rsiMax !== DEFAULT_FILTERS.rsiMax || filters.trend !== 'all')

  return (
    <section className={s.section} aria-labelledby={`${id}-h`}>
      <div className={s.sectionHead}><h2 id={`${id}-h`} className={s.sectionTitle}>{t('fl.disc.title')}</h2></div>
      <p className={s.note}>{t('fl.disc.intro')}</p>

      <div className={s.actionsRow} role="group" aria-label={t('fl.disc.lists')}>
        {DISCOVER_LISTS.map(l => (
          <button key={l.id} type="button" className={f.chip} aria-pressed={dz.key === l.id} onClick={() => load(l.id, discoverTickers(l.id, { v3 }))}>{t(`fl.disc.list.${l.id}`)}</button>
        ))}
      </div>
      {listMeta && <p className={s.note}>{t(`fl.disc.desc.${listMeta.id}`)}</p>}
      {/* Los índices (SPY, QQQ…) están en Mercado: un enlace en vez de explicar la ruta. */}
      {v3 && onMarket && listMeta?.id === 'etfBroad' && <button type="button" className={s.link} onClick={onMarket}>{t('fl.disc.toMarket')}</button>}

      {full && (
        <form className={s.inline} onSubmit={runCustom} noValidate>
          <div className={s.field}>
            <label htmlFor={`${id}-c`} className={s.fieldLabel}>{t('fl.disc.custom')}</label>
            <input id={`${id}-c`} className={s.input} value={custom} onChange={e => setCustom(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-describedby={`${id}-ch`} />
          </div>
          <button type="submit" className={s.btn}>{t('fl.disc.run')}</button>
        </form>
      )}
      {full && <p id={`${id}-ch`} className={s.hint}>{t('fl.disc.customHint', { n: DISCOVER_MAX })}</p>}
      {note && <p className={s.note} role="status">{note}</p>}

      {full && rows.length > 0 && (
        <fieldset className={f.filters}>
          <legend className={s.fieldLabel}>{t('fl.disc.filters')}</legend>
          <div className={s.field}><label htmlFor={`${id}-r1`} className={s.fieldLabel}>{t('fl.disc.rsiMin')}</label><input id={`${id}-r1`} className={s.input} inputMode="numeric" value={filters.rsiMin} onChange={setF('rsiMin')} /></div>
          <div className={s.field}><label htmlFor={`${id}-r2`} className={s.fieldLabel}>{t('fl.disc.rsiMax')}</label><input id={`${id}-r2`} className={s.input} inputMode="numeric" value={filters.rsiMax} onChange={setF('rsiMax')} /></div>
          <div className={s.field}>
            <label htmlFor={`${id}-tr`} className={s.fieldLabel}>{t('fl.disc.trend')}</label>
            <select id={`${id}-tr`} className={s.select} value={filters.trend} onChange={setF('trend')}>
              {TREND_FILTERS.map(k => <option key={k} value={k}>{t(`fl.trend.${k}`)}</option>)}
            </select>
          </div>
          {filtered && <button type="button" className={s.link} onClick={() => setFilters(DEFAULT_FILTERS)}>{t('fl.disc.reset')}</button>}
        </fieldset>
      )}

      {dz.phase === 'loading' && <p className={s.note} role="status">{t('fl.disc.running', { n: dz.tickers.length })}</p>}
      {dz.phase === 'idle' && <p className={s.note}>{t('fl.disc.pick')}</p>}

      {rows.length > 0 && (
        <>
          <div className={s.sectionHead}>
            <span className={s.sectionHint} role="status">{t('fl.disc.meta', { n: shown.length, m: rows.length })}</span>
            {full && shown.length > 0 && <button type="button" className={s.btn} onClick={exportCsv}><Download size={16} strokeWidth={2} aria-hidden="true" />{t('fl.disc.csv')}</button>}
          </div>
          {shown.length ? (
            <DiscoverList t={t} rows={shown} hist={dz.hist} watch={watch} full={full} onOpen={onOpen} onFollow={onFollow} />
          ) : <p className={s.note}>{t('fl.disc.none')}</p>}
          {allFailed && <p className={s.note}>{t('fl.disc.failed', { list: failed.join(', ') })}</p>}
          {dz.sample && !demo && <p className={s.note} role="note">{t('fl.sampleLive')}</p>}
          <p className={s.note}>{t('fl.source')}</p>
        </>
      )}
    </section>
  )
}

