// Descubrir (F4): listas fijas, iguales para todos (no son recomendaciones
// ni dependen del perfil), con datos reales de la API de Inversiones: precio,
// cambio del día y del último año. En Vista completa, además tendencia y RSI,
// filtros, tus propios símbolos y exportar lo que se ve a CSV (Invest
// renderScreenerSection, :4514).
// 17-dic-2026: la tabla pasó a filas (símbolo y nombre a la izquierda, precio
// y Hoy a la derecha, Último año debajo, "Seguir" visible): la tabla se
// cortaba a 375 px y el botón de seguir quedaba fuera de la pantalla.
// 17-dic-2026, segunda pasada (aprobada por Walter): filas compactas de una
// sola altura (≈ 64–72 px): símbolo y nombre con una línea que dice qué es
// (assetInfo.js), precio con "hoy" y "1 año" en una línea chica, y un "+" de
// 44 px que pasa a check al seguir. Las listas, detrás de "Filtrar: … ▾"
// (ListFilter, 18-dic-2026).
// Benchmark 18-dic-2026 (Fase 0.5, antipatrón "ordenar o destacar por +X % en
// 1 año"): las filas van en el orden fijo de cada lista (o alfabético con los
// filtros de Vista completa), nunca por rendimiento; el cambio del último año
// sigue a la vista, después del de hoy y sin color.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Download, Plus } from 'lucide-react'
import Sheet from '../../../components/ui/Sheet.jsx'
import Money from '../../../components/Money.jsx'
import { investApi } from '../../../core/investApi.js'
import { runLimited } from '../../../utils/investHoy.js'
import {
  DEFAULT_FILTERS, DISCOVER_LISTS, DISCOVER_MAX, TREND_FILTERS, applyFilters, discoverCsv, discoverTickers, followRow, parseTickers,
} from '../../../utils/investFollow.js'
import { demoMarketApi, isSample } from '../../../demo/demoMarketApi.js'
import { fmtPx } from '../asset/format.js'
import { downloadText } from '../portfolio/format.js'
import { rsiText } from './ListPane.jsx'
import { assetName, assetWhatKey } from './assetInfo.js'
import { dirOf, pctOrDash } from './shared.js'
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

// Cambio con signo y color (el signo lo dice también sin color). `neutral`:
// sin color (el del último año, benchmark 18-dic-2026, Fase 0.5: destacarlo se
// lee como invitación a comprar lo que ya subió).
function Chg({ v, decimals = 1, neutral = false }) {
  if (v == null || !Number.isFinite(Number(v))) return null
  return <span className={`${s.tone} ${f.chgNum}`} data-tone={neutral ? undefined : dirOf(v)} data-neutral={neutral || undefined}>{pctOrDash(v, { signed: true, decimals })}</span>
}

// Filas compactas (17-dic-2026): cabe de 320 a 390 px sin scroll de costado.
// La fila abre la ficha; el "+" es un botón aparte de 44 px. `hist` dice qué
// historias ya llegaron (sin ella, el cambio del año todavía no se muestra).
export function DiscoverList({ t, rows, hist, watch, full, onOpen, onFollow }) {
  return (
    <ul className={s.list} aria-label={t('fl.disc.title')}>
      {rows.map(r => {
        const on = watch.includes(r.t)
        const pending = !(r.t in hist)
        const name = assetName(r.t, r.name)
        const what = assetWhatKey(r.t)
        const calc = <span className={s.rowSub}>{t('fl.cell.calc')}</span>
        const hasDay = r.changePct != null
        const hasYear = !pending && r.yearPct != null
        return (
          <li key={r.t} className={`${s.item} ${f.discItem}`}>
            {/* Sin aria-label: el lector dice símbolo, nombre, qué es, precio y cambios (lo que se ve). */}
            <button type="button" className={f.discOpen} onClick={() => onOpen(r.t)}>
              <span className={f.rowMain}>
                <span className={f.line}>
                  <span className={f.tk}>{r.t}</span>
                  {name && <span className={f.name}>{name}</span>}
                </span>
                {what && <span className={f.what}>{t(what)}</span>}
                {full && (
                  <span className={f.discMeta}>
                    <span className={f.discStat}><span className={f.discLbl}>{t('fl.col.trend')}</span>{pending ? calc : r.trend ? t(`fl.trend.${r.trend}`) : t('fl.cell.na')}</span>
                    <span className={f.discStat}><span className={f.discLbl}>{t('fl.col.rsi')}</span>{pending ? calc : rsiText(t, r)}</span>
                  </span>
                )}
              </span>
              <span className={f.rowRight}>
                <span className={s.rowValue}>{r.price != null ? <Money>{fmtPx(r.price, r.ccy || 'USD')}</Money> : '—'}</span>
                {(hasDay || hasYear) && (
                  <span className={f.chg}>
                    {hasDay && <span className={f.chgPart}><Chg v={r.changePct} /> <span className={f.discLbl}>{t('fl.disc.dayShort')}</span></span>}
                    {hasDay && hasYear && <><span className={f.chgSep} aria-hidden="true">·</span><span className={s.srOnly}>, </span></>}
                    {hasYear && <span className={f.chgPart}><Chg v={r.yearPct} decimals={0} neutral /> <span className={f.discLbl}>{t('fl.disc.yearShort')}</span></span>}
                  </span>
                )}
              </span>
            </button>
            <button type="button" className={f.discFollow} aria-pressed={on} disabled={on} onClick={() => onFollow(r.t)}
              aria-label={on ? t('fl.disc.followingT', { t: r.t }) : t('fl.disc.followT', { t: r.t })}>
              {on ? <Check size={18} strokeWidth={2.4} aria-hidden="true" /> : <Plus size={18} strokeWidth={2.4} aria-hidden="true" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// Las listas detrás de un solo control (P-05, 18-dic-2026, Walter): antes eran
// una tercera fila de píldoras bajo Mercado y Mi lista/Descubrir/Noticias.
// "Filtrar: ETF amplios ▾" abre una hoja con todas las listas y su línea de
// qué es cada una; la elegida va marcada. Así Inversiones muestra como mucho
// dos filas de pestañas. Las mismas listas, nada se pierde.
export function ListFilter({ t, lists, value, onPick }) {
  const [open, setOpen] = useState(false)
  const head = useRef(null)
  const id = useId()
  const cur = lists.find(l => l.id === value)
  const name = cur ? t(`fl.disc.list.${cur.id}`) : value === 'custom' ? t('fl.disc.filterCustom') : t('fl.disc.filterNone')
  return (
    <>
      <button type="button" className={`${f.chip} ${f.filterBtn}`} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(true)} data-disc-filter="">
        <span>{t('fl.disc.filterBtn', { name })}</span><ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} ariaLabelledby={`${id}-t`} initialFocusRef={head} initialDetent="medium">
        <div className={f.filterSheet}>
          <h2 id={`${id}-t`} ref={head} tabIndex={-1} className={f.filterTitle}>{t('fl.disc.lists')}</h2>
          <div className={f.filterList} role="group" aria-labelledby={`${id}-t`}>
            {lists.map(l => (
              <button key={l.id} type="button" className={f.filterOpt} aria-pressed={value === l.id}
                onClick={() => { setOpen(false); if (value !== l.id) onPick(l.id) }}>
                <span className={f.filterOptText}>
                  <span className={f.filterOptName}>{t(`fl.disc.list.${l.id}`)}</span>
                  <small>{t(`fl.disc.desc.${l.id}`)}</small>
                </span>
                {value === l.id && <Check size={18} strokeWidth={2.4} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <button type="button" className={f.filterClose} onClick={() => setOpen(false)}>{t('fl.disc.filterClose')}</button>
        </div>
      </Sheet>
    </>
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

      <ListFilter t={t} lists={DISCOVER_LISTS} value={dz.key} onPick={(lid) => load(lid, discoverTickers(lid, { v3 }))} />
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

