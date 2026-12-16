// src/pages/Investments/follow/ListEarnings.jsx — próximos resultados de lo
// que sigues, dentro de Siguiendo › Mi lista (fase 3, investV3). Antes vivían
// solo en Mercado, mezclados con lo que tienes; ahora Mercado muestra lo que
// tienes y esto lo que sigues y no tienes, sin repetirse.
//
// Mismas reglas que Mercado (utils/investMarket.js): sin cripto ni índices,
// hasta 15 empresas, de a 4 pedidos, ventana de -2 a +45 días. Sin empresas de
// referencia: si no sigues acciones, no se muestra nada.
import { useEffect, useMemo, useState } from 'react'
import { investApi } from '../../../core/investApi.js'
import { demoMarketApi } from '../../../demo/demoMarketApi.js'
import { demoEarnings } from '../../../demo/demoMarket.js'
import { runLimited } from '../../../utils/investHoy.js'
import { earningsUniverse, earningsWindow, whenKey } from '../../../utils/investMarket.js'
import { dateLocale } from '../../../utils/index.js'
import s from '../portfolio/portfolio.module.css'
import f from './follow.module.css'

export const LIST_EARN_SHOWN = 5

// Lista de símbolos → universo sin valores por defecto (null si no hay nada
// que consultar). Lo que también está en el portafolio (held) se deja afuera:
// ya sale en los resultados de Mercado, así nada se repite. Puro, para pruebas.
export function listEarnUniverse(watch, held = []) {
  const have = new Set((held || []).map(x => String(x || '').toUpperCase().trim()))
  const only = (watch || []).filter(x => !have.has(String(x || '').toUpperCase().trim()))
  const u = earningsUniverse({ watch: only })
  return u.defaults ? null : u
}

export function useListEarnings({ demo = false, watch = [], held = [], enabled = true, api: apiProp = null, now = () => Date.now() } = {}) {
  const key = useMemo(() => (enabled ? (listEarnUniverse(watch, held)?.tickers || []).join(',') : ''), [enabled, watch, held])
  const [st, setSt] = useState({ key: '', phase: 'idle', result: null })
  useEffect(() => {
    if (!key) return undefined
    let alive = true
    const api = apiProp || (demo ? demoMarketApi : investApi)
    const tickers = key.split(',')
    runLimited(tickers.map(tk => async () => ({ ticker: tk, data: await api.earnings(tk) })), 4, () => alive)
      .then((replies) => {
        if (!alive) return
        // Un pedido que falló cuenta como sin dato (earningsWindow lo suma a failed).
        let got = (replies || []).map((r, i) => r || { ticker: tickers[i], data: null })
        // Demo: si la fuente no respondió por ninguna empresa, fechas del
        // ejemplo (como Mercado en useMarket.loadEarningsWith).
        if (demo && !apiProp && got.every(r => !r.data?.source)) {
          const ex = demoEarnings(now())
          got = tickers.map(tk => ({ ticker: tk, data: ex[tk] ? { ...ex[tk], source: 'sample' } : { nextDate: null, source: 'sample' } }))
        }
        setSt({ key, phase: 'ready', result: earningsWindow(got, now()) })
      })
      .catch(() => { if (alive) setSt({ key, phase: 'error', result: null }) })
    return () => { alive = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` y `apiProp` son fijos por pantalla
  }, [key, demo])
  return key ? (st.key === key ? st : { key, phase: 'loading', result: null }) : { key: '', phase: 'idle', result: null }
}

function fmtDay(ymd) {
  try { return new Date(`${ymd}T12:00:00Z`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }) } catch { return ymd }
}

// Solo presentación (se prueba con renderToStaticMarkup).
export function ListEarningsView({ t, earn, onOpen, idBase = 'fl-earn' }) {
  if (!earn || earn.phase === 'idle') return null
  const head = <h3 id={`${idBase}-h`} className={f.earnTitle}>{t('fl.earn.title')}</h3>
  let body
  if (earn.phase === 'loading') body = <p className={s.note} role="status">{t('fl.earn.loading')}</p>
  else if (earn.phase === 'error' || (earn.result?.total && earn.result.failed === earn.result.total)) body = <p className={s.note}>{t('fl.earn.failed')}</p>
  else if (!earn.result?.items?.length) body = <p className={s.note}>{t('fl.earn.empty')}</p>
  else {
    body = (
      <ul className={f.earnList}>
        {earn.result.items.slice(0, LIST_EARN_SHOWN).map(x => {
          const w = whenKey(x.days)
          const when = t(w.key, { n: w.n })
          return (
            <li key={x.ticker}>
              <button type="button" className={f.earnRow} onClick={() => onOpen?.(x.ticker)} aria-label={t('fl.earn.open', { t: x.ticker, date: fmtDay(x.date), when })}>
                <b className={f.tk}>{x.ticker}</b>
                <span className={f.earnDate}>{fmtDay(x.date)}</span>
                <span className={f.earnWhen}>{when}</span>
              </button>
            </li>
          )
        })}
      </ul>
    )
  }
  return (
    <section className={f.earn} aria-labelledby={`${idBase}-h`}>
      {head}
      {body}
      {earn.phase === 'ready' && earn.result?.items?.length > 0 && <p className={s.note}>{t('fl.earn.note')}</p>}
    </section>
  )
}

export default function ListEarnings({ t, demo, watch, held = [], onOpen }) {
  const earn = useListEarnings({ demo, watch, held })
  return <ListEarningsView t={t} earn={earn} onOpen={onOpen} />
}
