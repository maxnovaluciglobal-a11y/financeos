// src/pages/Investments/hoy/Hoy.jsx — pestaña Resumen de Inversiones (F2; se
// llamó "Hoy" hasta el 20-nov-2026, coherencia 360 I-7).
// Abre con "Depositado frente a ganancia" (DepositGain, Inversiones v2: valor,
// lo depositado y la ganancia, con la variación de hoy) y debajo el desglose
// de esencial/PutSummary. Sin datos para eso, "Depositado / Ganancia" (PutSummary) y la banda de valor.
// Después, en el orden de renderDash de Invest:
// frescura de precios · cinta · aviso de aportes de moyiq · banda de valor ·
// Tu riesgo hoy · Para revisar hoy · Valor en el tiempo · avisos de tipo de
// cambio · tus 5 posiciones · efectivo y aportes · aporte del mes · régimen y VIX.
// Sin posiciones: estado vacío con 3 caminos (agregar, importar, ver un ejemplo).
// Orden desde el 26-nov-2026 (propuesta 4 del flujo de Inversiones): la
// cabecera morada (valor, Depositado, Ganancia, Hoy) con dos enlaces cortos
// ("US$… sin invertir · Repartir", que lleva a Planificar › Aportes con ese
// monto, y "¿De dónde viene la ganancia?", que despliega Precio, Dividendos y
// "¿Le ganaste al dólar?"), tus posiciones, valor en el tiempo, "Tus reglas
// hoy" en una línea (desplegable), el contexto de mercado y el pie. Salen las
// tarjetas repetidas "Tus tramos" (sus accesos quedan en "Tus reglas hoy"),
// "Efectivo y depósitos" (sus cifras quedan en la cabecera y sus avisos debajo
// de ella) y "¿Cuánto puedes aportar este mes?" (el enlace "Repartir"; el
// monto se ajusta en Planificar › Aportes).
// Vista esencial (por defecto, utils/investView.js): sin cinta, sin "Tu riesgo
// hoy", sin "Para revisar hoy" (medias y RSI) y sin riesgo al stop en las
// filas. Todo sigue en Vista completa.
// Las noticias, índices y próximos resultados viven en Mercado (otra fase); la
// línea de régimen lleva allá.
// Decisiones frente a Invest (no se portan): ?aporte=N al entrar
// (applyAporteParam) era el puente desde moyiq hacia otro sitio; acá el aporte
// pasa por memoria y un evento (aporteStore.js). El evento de analítica
// bridge_aporte tampoco: la política de privacidad dice que la app no registra
// eventos ni clics dentro de ella.
import { EduNotice } from '../esencial/ViewToggle.jsx'
import LegalNotices from '../legal/LegalNotices.jsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowLeftRight, ArrowUp, Bell, ChevronDown, ChevronRight, Clock, Equal, FileUp, FlaskConical, Minus, MoreHorizontal, Plus, TrendingDown, TrendingUp, Upload, WifiOff } from 'lucide-react'
import Money, { useMoney } from '../../../components/Money.jsx'
import Sparkline from '../../../components/charts/Sparkline.jsx'
import { EmptyChoice, EmptyChoices } from '../../../components/ui/index.jsx'
import { useApp } from '../../../context/AppContext.jsx'
import { useT } from '../../../i18n/useT.js'
import { INVEST_ORIGIN } from '../../../core/investBridge.js'
import { cashBook, contributionFlows } from '../../../utils/investCash.js'
import { gainSplit } from '../../../utils/investGainSplit.js'
import GainSources from './GainSources.jsx'
import {
  VIX_SYM, STRIP_SYMS, aportePending, assetSpark, historySymbol, aporteUsd, buildSeries, fetchRangeOf, fxSymbol,
  rebase, regimeOf, reviewToday, scoreCloses, sliceRange, stripFadeOf, stripFormat, summarizeFreshness, topPositions,
  vixLevel, withLivePoint, PVH_CMP, PVH_RANGES, pvhCmpFor, REVIEW_MAX_CHIPS, change,
} from '../../../utils/investHoy.js'
import { convertHoldings, currencyOf, holdingRows, portfolioTotals, toUsd } from '../../../utils/investValuation.js'
import { positionRows, riskSummary } from '../../../utils/investPositions.js'
import { monthContributions, resolveUserRate } from '../../../utils/investNetWorth.js'
import { currencySymbol, currentMonth, dateLocale, fmtAmount, fmtMoney, fmtPct, moneyLocale } from '../../../utils/index.js'
import { putAndGain } from '../../../utils/investEsencial.js'
import { annualReturn } from '../../../utils/investAnnual.js'
import { investFigures } from '../../../utils/investAccount.js'
import DepositGain, { putExplainKey } from './DepositGain.jsx'
import { queuePortIntent } from '../portfolio/intentQueue.js'
import { shows } from '../../../utils/investView.js'
import PutSummary from '../esencial/PutSummary.jsx'
import { commitAporte, readAporte } from './aporteStore.js'
import { queuePlanAporte } from '../../../utils/investNav.js'
import { investV3Here } from '../../../utils/uiFlags.js'
import { isSample } from '../../../demo/demoMarketApi.js'
import ValueChart from './ValueChart.jsx'
import { HeroMix, SceneAsk, heroLines, mixOf } from './SceneHero.jsx'
import InvestHero, { HeroActions } from '../hub/InvestHero.jsx'
import { ChooserSheet } from '../portfolio/sheets.jsx'
import NoteFold from '../../../components/ui/NoteFold.jsx'
import { queueNewAlert } from '../../../utils/investNav.js'
import { useHoyData } from './useHoyData.js'
import TusReglasHoy from '../reglas/TusReglasHoy.jsx'
import { ruleActivated } from '../reglas/rulePrefs.js'
import { queueCashSplit, queueOpp } from '../oportunidades/queue.js'
import { uninvested } from '../oportunidades/capital.js'
import s from './hoy.module.css'
import { unitKey } from '../units.js'

const readKey = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const writeKey = (k, v) => { try { localStorage.setItem(k, v) } catch { /* modo privado: vale solo en esta visita */ } }
// Preferencias del gráfico: claves fos_* (de la cuenta, core/deviceOwner.js).
// Son el período y el índice elegidos, nunca tickers del portafolio.
const RANGE_KEY = 'fos_invest_pvh_range'
const CMP_KEY = 'fos_invest_pvh_cmp'
// Períodos de la tarjeta común (17-dic-2026): pocos y claros. "Este año"
// (YTD) desde el benchmark del 18-dic-2026 (decisión 1 de Walter).
export const HERO_RANGES = ['1M', 'YTD', '1A', 'MAX']

const dirOf = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat')
const SIGN = (n) => (n < 0 ? '−' : n > 0 ? '+' : '')
function Arrow({ n, size = 12 }) {
  const d = dirOf(n)
  const Ic = d === 'up' ? ArrowUp : d === 'down' ? ArrowDown : Equal
  return <Ic size={size} strokeWidth={2.4} aria-hidden="true" />
}
// "dic 2024" en el idioma de la interfaz, para "desde …" del rendimiento anual.
const fmtMonthYear = (iso) => { try { return new Date(`${iso}T00:00:00Z`).toLocaleDateString(dateLocale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }) } catch { return iso } }
const hhmm = (ms) => { try { return new Date(ms).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) } catch { return '' } }
const STRIP_KEY = { '^GSPC': 'gspc', '^DJI': 'dji', '^IXIC': 'ixic', '^RUT': 'rut', 'CL=F': 'oil', 'GC=F': 'gold', 'SI=F': 'silver', 'EURUSD=X': 'eurusd', '^TNX': 'tnx', 'BTC-USD': 'btc' }

// US$ con los separadores de la persona (investNetWorth.fmtUsd), con o sin centavos.
function usdFmt(currency) {
  const sym = currency === 'USD' ? currencySymbol('USD') : 'US$'
  const f = (n, signed = false, decimals = 2) => `${signed ? SIGN(n) : n < 0 ? '−' : ''}${sym}${fmtAmount(Math.abs(Number(n) || 0), decimals)}`
  return { money: (n, signed) => f(n, signed, 2), money0: (n, signed) => f(n, signed, 0) }
}

// ── Etiqueta de frescura ──────────────────────────────────────────
function Freshness({ sample, fresh, hasCrypto, hasStocks }) {
  const { t } = useT()
  let text, Ic = Clock
  if (sample) { text = t('invest.state.sample'); Ic = FlaskConical }
  else if (fresh.state === 'offline') { text = fresh.time ? t('invest.hoy.fresh.offline', { at: hhmm(fresh.time) }) : t('invest.state.offline'); Ic = WifiOff }
  else if (fresh.state === 'closed') text = t('invest.hoy.fresh.closed', { at: hhmm(fresh.time) })
  else if (fresh.state === 'live') text = t('invest.hoy.fresh.live', { at: hhmm(fresh.time) })
  else if (fresh.state === 'delayed') text = t('invest.hoy.fresh.delayed', { n: fresh.minutes, at: hhmm(fresh.time) })
  else if (fresh.state === 'unknown') text = fresh.time ? t('invest.hoy.fresh.unknownAt', { at: hhmm(fresh.time) }) : t('invest.hoy.fresh.unknown')
  else text = t('invest.hoy.fresh.loading')
  const src = [hasStocks && 'Yahoo Finance', hasCrypto && 'CoinGecko'].filter(Boolean).join(', ')
  return (
    <div className={s.freshRow}>
      <span className={s.fresh} role="status" aria-live="polite" data-state={sample ? 'sample' : fresh.state}><Ic size={14} strokeWidth={2} aria-hidden="true" />{text}</span>
      {!sample && src && <span className={s.muted}>{t('invest.hoy.fresh.source', { source: src })}</span>}
    </div>
  )
}

// ── Cinta de mercado ──────────────────────────────────────────────
function stripValue(sym, price) {
  const f = stripFormat(sym, price)
  const n = price.toLocaleString(moneyLocale(), { minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals })
  if (f.kind === 'yield') return `${n} %`
  if (f.kind === 'usd') return `${currencySymbol('USD')}${n}`
  return n
}
function Strip({ market, sparks, sample, pageSample = false, onTab }) {
  const { t } = useT()
  const items = STRIP_SYMS.map(sym => (market.items || []).find(it => it.sym === sym)).filter(it => it && it.price != null)
  const ref = useRef(null)
  const [fade, setFade] = useState({ l: false, r: false })
  const syncFade = useCallback(() => {
    const next = stripFadeOf(ref.current)
    setFade(f => (f.l === next.l && f.r === next.r ? f : next))
  }, [])
  useEffect(() => {
    syncFade()
    if (typeof window === 'undefined') return undefined
    window.addEventListener('resize', syncFade)
    return () => window.removeEventListener('resize', syncFade)
  }, [syncFade, items.length])
  if (market.phase === 'loading') {
    return <div className={s.strip} aria-hidden="true">{STRIP_SYMS.slice(0, 5).map(k => <span key={k} className={`${s.stripItem} ${s.skeleton}`} />)}</div>
  }
  if (!items.length) return null
  return (
    <section className={s.stripWrap} aria-label={t('invest.hoy.strip.label')}>
      <ul ref={ref} className={s.strip} onScroll={syncFade} data-fade-l={fade.l || undefined} data-fade-r={fade.r || undefined}>
        {items.map(it => {
          const name = t(`invest.hoy.strip.sym.${STRIP_KEY[it.sym]}`)
          const value = stripValue(it.sym, it.price)
          const pct = fmtPct(it.changePct || 0, { signed: true, decimals: 2 })
          const sp = sparks?.[it.sym]
          return (
            <li key={it.sym}>
              <button type="button" className={s.stripItem} onClick={() => onTab('mercado')}
                aria-label={t('invest.hoy.strip.aria', { name, v: value, pct })}>
                <span className={s.stripName}>{name}</span>
                <span className={s.stripValue}>{value}</span>
                <span className={s.tone} data-tone={dirOf(it.changePct)}><Arrow n={it.changePct} />{pct}</span>
                {sp && sp.length > 1 ? <Sparkline values={sp} width={48} height={16} /> : <span className={s.sparkSlot} aria-hidden="true" />}
              </button>
            </li>
          )
        })}
      </ul>
      {!(sample && pageSample) && <p className={s.muted}>{sample ? t('invest.state.sample') : market.fetchedAt ? t('invest.hoy.strip.delay', { at: hhmm(Date.parse(market.fetchedAt) || market.fetchedAt) }) : t('invest.hoy.strip.delayNoTime')}</p>}
    </section>
  )
}

// ── Aviso de aportes marcados en moyiq ────────────────────────────
function AporteBanner({ a, usd, pending, onGo, onClose, sym, noRate }) {
  const { t } = useT()
  const { m } = useMoney()
  const amount = m(fmtMoney(a.amount, sym))
  const approx = usd && a.ccy !== 'USD' ? ` (≈ ${m(`US$${fmtAmount(usd, 2)}`)})` : ''
  const done = pending && pending.amount <= 0.005
  return (
    <section className={s.banner} aria-labelledby="hoy-aporte-banner">
      <div>
        <h2 id="hoy-aporte-banner" className={s.bannerTitle}>{t('invest.hoy.aporteBanner.title')}</h2>
        <p className={s.bannerBody}>{t(a.n === 1 ? 'invest.hoy.aporteBanner.one' : 'invest.hoy.aporteBanner.many', { n: a.n, amount: amount + approx })}</p>
        <p className={s.bannerBody}>{t(`invest.hoy.aporteBanner.${done ? 'done' : 'next'}${investV3Here() ? 'V3' : ''}`)}</p>
        {noRate && <p className={s.fieldErr} role="alert"><AlertTriangle size={14} aria-hidden="true" />{t('invest.hoy.aporteBanner.noRate', { ccy: noRate })}</p>}
      </div>
      <div className={s.bannerActs}>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onGo}>{t('invest.hoy.aporteBanner.go')}</button>
        <button type="button" className={s.btn} onClick={onClose}>{t('invest.hoy.aporteBanner.close')}</button>
      </div>
    </section>
  )
}

// ── Banda de valor ────────────────────────────────────────────────
function ValueBand({ T, local, money, priced, showResult = true, links = null }) {
  const { t } = useT()
  const sub = T.missing > 0
    ? t(T.missing === 1 ? 'invest.hoy.band.loadingOne' : 'invest.hoy.band.loadingMany', { n: T.missing })
    : local
  return (
    <section className={s.band} aria-labelledby="hoy-band-label">
      <span id="hoy-band-label" className={s.bandLabel}>{t('invest.hoy.band.label')}</span>
      <div className={s.bandValue}><Money>{money(T.value)}</Money></div>
      {sub && <div className={s.bandSub}>{sub}</div>}
      <dl className={s.bandRow}>
        <div>
          <dt>{t('invest.card.day')}</dt>
          <dd data-tone={priced ? dirOf(T.day) : 'flat'}>
            {priced ? <><Arrow n={T.day} /><Money>{money(T.day, true)}</Money> <span>{fmtPct(T.dayPct, { signed: true })}</span></> : '—'}
          </dd>
        </div>
        {showResult && <div>
          <dt>{t('invest.hoy.band.unrealized')}</dt>
          <dd data-tone={dirOf(T.total)}>
            <Arrow n={T.total} /><Money>{money(T.total, true)}</Money> <span>{t('invest.hoy.band.onCost', { pct: fmtPct(T.totalPct, { signed: true }) })}</span>
          </dd>
        </div>}
      </dl>
      {links}
    </section>
  )
}

// ── Tu riesgo hoy ─────────────────────────────────────────────────
function RiskCard({ rs, limit, money, onTab }) {
  const { t } = useT()
  const top = rs.top
  // Sin límite elegido no hay "supera tu límite": se invita a elegirlo (17-dic-2026).
  const lim = limit != null ? fmtPct(limit, { decimals: 0 }) : null
  return (
    <section className={s.card} aria-labelledby="hoy-risk-title">
      <div className={s.cardHead}>
        <h2 id="hoy-risk-title" className={s.cardTitle}>{t('invest.hoy.risk.title')}</h2>
        <button type="button" className={s.link} onClick={() => { queuePortIntent('posiciones'); onTab('portafolio') }}>{t('invest.hoy.risk.see')}<ChevronRight size={14} aria-hidden="true" /></button>
      </div>
      <p className={s.riskValue} data-tone={rs.totalRisk > 0 ? 'down' : 'flat'}><Money>{rs.totalRisk > 0 ? money(-rs.totalRisk, true) : money(0)}</Money></p>
      <p className={s.muted}>{t(rs.base === 'capital' ? 'invest.hoy.risk.pctCapital' : 'invest.hoy.risk.pctPortfolio', { pct: fmtPct(rs.totalRiskPct, { decimals: 1 }) })}</p>
      <ul className={s.riskList}>
        {/* Sin stop no se supone uno: la posición no suma y se cuenta. */}
        <li>{rs.noStopCount ? t(rs.noStopCount === 1 ? 'invest.hoy.risk.noStopOne' : 'invest.hoy.risk.noStopMany', { n: rs.noStopCount }) : t('invest.hoy.risk.allStops')}</li>
        {top && (
          <li>
            {t('invest.hoy.risk.top', { t: top.t, pct: fmtPct(top.weight, { decimals: 1 }) })}{' '}
            {lim == null
              ? <span className={s.muted}>{t('invest.hoy.risk.noLimit')}</span>
              : top.overLimit
                ? <span className={s.warnTag}><AlertTriangle size={12} strokeWidth={2.4} aria-hidden="true" />{t('invest.hoy.risk.over', { lim })}</span>
                : <span className={s.muted}>{t('invest.hoy.risk.limit', { lim })}</span>}
          </li>
        )}
      </ul>
    </section>
  )
}

// ── Para revisar hoy ──────────────────────────────────────────────
function ReviewCard({ review, onOpen, onRetry, labelOf = (x) => x }) {
  const { t } = useT()
  const chips = (arr, rsi) => (
    <div className={s.chips}>
      {arr.slice(0, REVIEW_MAX_CHIPS).map(x => (
        <button key={x.t} type="button" className={s.chip} onClick={() => onOpen(x.t)} aria-label={t('invest.search.open', { t: labelOf(x.t) }) + (rsi ? `, RSI ${x.rsi}` : '')}>
          {labelOf(x.t)}{rsi && <span className={s.chipNum}> RSI {x.rsi}</span>}
        </button>
      ))}
    </div>
  )
  const n = (arr, one, many) => t(arr.length === 1 ? one : many, { n: arr.length })
  let body
  if (review.state === 'loading') body = <p className={s.muted} role="status"><span className={s.spinner} aria-hidden="true" />{t('invest.hoy.review.loading')}</p>
  else if (review.state === 'empty') body = <p className={s.text}>{t('invest.hoy.review.empty')}</p>
  else if (review.state === 'failed') {
    body = <><p className={s.text}>{t('invest.hoy.review.failed')}</p><button type="button" className={s.btn} onClick={onRetry}>{t('invest.card.retry')}</button></>
  } else if (!review.below.length && !review.belowShort.length && !review.rsiOut.length) body = <p className={s.text}>{t('invest.hoy.review.none')}</p>
  else {
    body = (
      <>
        {review.below.length > 0 && <div className={s.group}><p className={s.text}>{n(review.below, 'invest.hoy.review.belowOne', 'invest.hoy.review.belowMany')}</p>{chips(review.below)}</div>}
        {review.belowShort.length > 0 && <div className={s.group}><p className={s.text}>{n(review.belowShort, 'invest.hoy.review.shortOne', 'invest.hoy.review.shortMany')}</p>{chips(review.belowShort)}</div>}
        {review.rsiOut.length > 0 && <div className={s.group}><p className={s.text}>{n(review.rsiOut, 'invest.hoy.review.rsiOne', 'invest.hoy.review.rsiMany')}</p>{chips(review.rsiOut, true)}</div>}
      </>
    )
  }
  return (
    <section className={s.card} aria-labelledby="hoy-review-title">
      <div className={s.cardHead}><h2 id="hoy-review-title" className={s.cardTitle}>{t('invest.hoy.review.title')}</h2></div>
      {body}
      {review.state === 'ready' && review.failed.length > 0 && <p className={s.muted}>{t('invest.hoy.review.partial', { list: review.failed.map(labelOf).join(', ') })}</p>}
      <p className={s.muted}>{t('invest.hoy.review.foot')}</p>
    </section>
  )
}

// ── Tus posiciones (top 5) ────────────────────────────────────────
function TopPositions({ top, total, money, onOpen, onTab, showRisk = true, sparks = null, rangeName = '' }) {
  const { t } = useT()
  const typeKey = (ty) => (['Stock', 'ETF', 'Crypto'].includes(ty) ? ty : 'Otro')
  return (
    <section className={s.card} aria-labelledby="hoy-top-title">
      <div className={s.cardHead}>
        <div>
          <h2 id="hoy-top-title" className={s.cardTitle}>{t('invest.port.holdings')}</h2>
          {/* El orden (de mayor a menor) se entiende solo: un subtítulo menos (16-dic-2026). */}
          {total > top.length && <p className={s.muted}>{t('invest.hoy.top.sub', { n: total })}</p>}
          {sparks && rangeName && <p className={s.muted}>{t('invest.hoy.top.sparkRange', { range: rangeName.charAt(0).toLowerCase() + rangeName.slice(1) })}</p>}
        </div>
        <button type="button" className={s.link} onClick={() => { queuePortIntent('posiciones'); onTab('portafolio') }}>{t('invest.card.view')}<ChevronRight size={14} aria-hidden="true" /></button>
      </div>
      <ul className={s.topList}>
        {top.map((r, i) => {
          const rk = r.risk
          const sp = sparks?.[r.t] || null
          const riskText = !rk || rk.noStop ? t('invest.hoy.top.noStop') : money(-rk.riskAtStop, true)
          // El nombre accesible reemplaza al contenido: lleva también los % de cambio.
          const aria = [
            t('invest.search.open', { t: r.t }),
            sp && sp.values.length > 1 ? t('invest.hoy.top.sparkAria', { range: rangeName, pct: fmtPct(sp.pct || 0, { signed: true }) }) : '',
            r.plUsd != null && r.plPct != null ? `${t('invest.hoy.top.result')} ${fmtPct(r.plPct, { signed: true })}` : '',
            showRisk ? `${t('invest.hoy.top.risk')} ${riskText}` : '',
            showRisk && rk?.overLimit ? t('invest.hoy.top.over') : '',
          ].filter(Boolean).join(', ')
          return (
            <li key={r.id ?? `${r.t}-${i}`}>
              <button type="button" className={s.topRow} data-cols={showRisk ? 4 : 3} onClick={() => onOpen(r.t)} aria-label={aria}>
                <span className={s.topMain}>
                  <span className={s.topHead}>
                    <span className={s.topTicker}>{r.t}</span>
                    {sp && sp.values.length > 1 && (
                      <span className={s.topSpark}>
                        <Sparkline values={sp.values} width={64} height={20} label={t('invest.hoy.top.sparkAria', { range: rangeName, pct: fmtPct(sp.pct || 0, { signed: true }) })} />
                        <span className={s.tone} data-tone={dirOf(sp.pct || 0)} aria-hidden="true">{fmtPct(sp.pct || 0, { signed: true })}</span>
                      </span>
                    )}
                  </span>
                  <span className={s.muted}>{[r.name, t(`invest.type.${typeKey(r.type)}`)].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={`${s.topCell} ${s.topValue}`}><span className={s.cellLabel}>{t('invest.detail.value')}</span><Money>{money(r.valueUsd)}</Money></span>
                <span className={`${s.topCell} ${s.topResult}`}>
                  <span className={s.cellLabel}>{t('invest.hoy.top.result')}</span>
                  {r.plUsd == null
                    ? <span className={s.muted}>{t('invest.port.atCost')}</span>
                    : <span className={s.tone} data-tone={dirOf(r.plUsd)}><Arrow n={r.plUsd} /><Money>{money(r.plUsd, true)}</Money> · {fmtPct(r.plPct, { signed: true })}</span>}
                </span>
                {/* Peso y riesgo en una sola línea chica en el teléfono (15-dic-2026). */}
                <span className={s.topFoot}>
                <span className={s.topCell}>
                  <span className={s.cellLabel}>{t('invest.hoy.top.weight')}</span>
                  {r.weight != null ? fmtPct(r.weight, { decimals: 1 }) : '—'}
                  {/* El texto "Supera tu límite…" ya está en "Tu riesgo hoy": aquí solo el ícono (va en el nombre accesible de la fila). */}
                  {showRisk && rk?.overLimit && <span className={s.warnTag} title={t('invest.hoy.top.over')}><AlertTriangle size={12} strokeWidth={2.4} aria-hidden="true" /></span>}
                </span>
                {showRisk && (
                  <span className={s.topCell}>
                    {/* Rótulo en cada fila: cada fila es su propia grilla y en el teléfono
                        un monto sin rótulo no se entiende (revisión del 16-dic). */}
                    <span className={s.cellLabel}>{t('invest.hoy.top.risk')}</span>
                    <span data-tone={rk && !rk.noStop && rk.riskAtStop > 0 ? 'down' : 'flat'} className={s.tone}><Money>{riskText}</Money></span>
                  </span>
                )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ── Efectivo y depósitos ────────────────────────────────────────────
// Avisos del libro de efectivo (sin tipo de cambio, saldo negativo, unidades
// sin posición, sin precio de hoy): debajo de la cabecera y en CashBlock.
function CashNotes({ B }) {
  const { t } = useT()
  if (!B) return null
  const ccys = Object.keys(B.cashByCcy)
  const excl = [...B.excludedCcys.map(c => (c === '?' ? t('invest.hoy.cash.unknownCcy') : c)), ...B.excludedPositions]
  const neg = ccys.filter(c => B.cashByCcy[c] < -0.005).map(c => (c === '?' ? t('invest.hoy.cash.unknownCcy') : c))
  return (
    <>
      {(excl.length > 0 || B.excludedOps > 0) && <p className={s.note} role="note"><AlertTriangle size={14} aria-hidden="true" />{excl.length ? t('invest.hoy.cash.exclFor', { list: excl.join(', ') }) : t('invest.hoy.cash.excl')}</p>}
      {neg.length > 0 && <p className={s.note} role="note"><AlertTriangle size={14} aria-hidden="true" />{t('invest.hoy.cash.negative', { list: neg.join(', ') })}</p>}
      {B.orphans.map(o => (
        <p key={o.t} className={s.note} role="note"><AlertTriangle size={14} aria-hidden="true" />{t(unitKey('invest.hoy.cash.orphan', o.sh), { n: o.sh.toLocaleString(moneyLocale(), { maximumFractionDigits: 8 }), t: o.t })}</p>
      ))}
      {B.unpriced.length > 0 && <p className={s.note} role="note">{t('invest.hoy.cash.unpriced', { list: B.unpriced.join(', ') })}</p>}
    </>
  )
}
// La tarjeta completa queda solo para el estado sin posiciones (no hay cabecera).
function CashBlock({ B, money, onTab }) {
  const { t } = useT()
  const r = B.returnPct
  const ccys = Object.keys(B.cashByCcy)
  const ccyLine = !ccys.length ? t('invest.hoy.cash.noMoves')
    : ccys.length === 1 && ccys[0] === 'USD' ? t('invest.hoy.cash.balance')
    : ccys.map(c => (c === '?' ? t('invest.hoy.cash.unknownCcy') : `${c} ${fmtAmount(B.cashByCcy[c], 2)}`)).join(' · ')
  const sub = []
  if (B.deposits || B.withdrawals) sub.push(t('invest.hoy.cash.depMinusWd'))
  if (B.implicit > 0) sub.push(t('invest.hoy.cash.outside'))
  if (B.opening > 0) sub.push(t(B.openingCount === 1 ? 'invest.hoy.cash.openingOne' : 'invest.hoy.cash.openingMany', { n: B.openingCount }))
  return (
    <section className={s.card} aria-labelledby="hoy-cash-title">
      <div className={s.cardHead}>
        <h2 id="hoy-cash-title" className={s.cardTitle}>{t('invest.hoy.cash.title')}</h2>
        <button type="button" className={s.link} onClick={() => { queuePortIntent('movimientos'); onTab('portafolio') }}>{t('invest.hoy.cash.see')}<ChevronRight size={14} aria-hidden="true" /></button>
      </div>
      <dl className={s.cashGrid}>
        <div><dt>{t('invest.hoy.cash.cash')}</dt><dd data-tone={B.cash < 0 ? 'down' : 'flat'}><Money>{money(B.cash)}</Money></dd><dd className={s.muted}><Money>{ccyLine}</Money></dd></div>
        <div><dt>{t('invest.hoy.cash.contributed')}</dt><dd><Money>{money(B.contributed)}</Money></dd><dd className={s.muted}>{sub.length ? sub.join(' + ') : t('invest.hoy.cash.noContrib')}</dd></div>
        <div><dt>{t('invest.hoy.cash.value')}</dt><dd><Money>{money(B.value)}</Money></dd><dd className={s.muted}><Money>{t('invest.hoy.cash.valueSub', { v: money(B.positionsValue) })}</Money></dd></div>
        <div>
          <dt>{t('invest.hoy.cash.return')}</dt>
          <dd data-tone={r == null ? 'flat' : dirOf(r)} className={s.tone}>{r == null ? '—' : <><Arrow n={r} />{fmtPct(r, { signed: true })}</>}</dd>
          <dd className={s.muted}>{r != null ? <Money>{t('invest.hoy.cash.gain', { v: money(B.gain, true) })}</Money> : B.complete ? t('invest.hoy.cash.noContribYet') : t('invest.hoy.cash.missingFx')}</dd>
        </div>
      </dl>
      <CashNotes B={B} />
    </section>
  )
}

// ── Enlaces de la cabecera (26-nov-2026) ─────────────────────────
// "US$… sin invertir · Repartir" (Planificar › Aportes con ese monto, como el
// formulario "¿Cuánto puedes aportar?" de antes) y "¿De dónde viene la
// ganancia?", que despliega el detalle debajo de la cabecera.
function BandLinks({ cash, money, onSplit, why, whyOpen, onWhy, whyId }) {
  const { t } = useT()
  const has = cash > 0.5
  return (
    <div className={s.bandLinks}>
      <p className={s.bandLine}>
        {has && <><span><Money>{t('invest.hoy.band.uninvested', { v: money(cash) })}</Money></span><span aria-hidden="true">{'\u00a0·\u00a0'}</span></>}
        <button type="button" className={s.bandBtn} onClick={onSplit}
          aria-label={has ? t(investV3Here() ? 'invest.hoy.band.splitAriaV3' : 'invest.hoy.band.splitAria', { v: money(cash) }) : undefined}>
          {t(has ? 'invest.hoy.band.split' : 'invest.hoy.band.splitAny')}
        </button>
      </p>
      {why && (
        <button type="button" className={s.bandBtn} aria-expanded={whyOpen} aria-controls={whyId} onClick={onWhy}>
          {why}<ChevronDown size={14} className={s.bandChev} data-open={whyOpen || undefined} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

// ── Régimen y VIX ─────────────────────────────────────────────────
function ContextLine({ regime, vix, done, onTab, sample = false }) {
  const { t } = useT()
  const RIc = regime?.regime === 'risk_on' ? TrendingUp : regime?.regime === 'risk_off' ? TrendingDown : Minus
  const level = vixLevel(vix)
  const parts = []
  if (regime) parts.push(<span key="r" className={s.ctxTag}><RIc size={14} strokeWidth={2.2} aria-hidden="true" />{t(`invest.hoy.ctx.regime.${regime.regime}`)}</span>)
  else if (done) parts.push(<span key="r" className={s.ctxTag}><AlertTriangle size={14} strokeWidth={2.2} aria-hidden="true" />{t('invest.hoy.ctx.regime.none')}</span>)
  if (level) parts.push(<span key="v">{t('invest.hoy.ctx.vix', { v: vix.toLocaleString(moneyLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }), level: t(`invest.hoy.ctx.vix.${level}`) })}</span>)
  return (
    <section className={s.ctx} aria-label={t('invest.hoy.ctx.label')}>
      <p className={s.ctxText} aria-live="polite">
        {parts.length ? parts : <span className={s.muted}>{done ? t('invest.hoy.ctx.none') : t('invest.hoy.ctx.loading')}</span>}
        {parts.length > 0 && sample && <span className={s.muted}> · {t('invest.mkt.sampleShort')}</span>}
      </p>
      <button type="button" className={s.link} onClick={() => onTab('mercado')}>{t('invest.hoy.ctx.see')}<ChevronRight size={14} aria-hidden="true" /></button>
    </section>
  )
}

// ── Estado vacío ──────────────────────────────────────────────────
function EmptyHoy({ onAdd, onImport, onSample }) {
  const { t } = useT()
  return (
    <section className={s.empty} aria-labelledby="hoy-empty-title">
      <h2 id="hoy-empty-title" className={s.cardTitle}>{t('invest.hoy.empty.title')}</h2>
      <p className={s.text}>{t('invest.hoy.empty.body')}</p>
      <EmptyChoices label={t('invest.hoy.empty.label')}>
        <EmptyChoice icon={Plus} label={t('invest.port.addFirst')} sub={t('invest.hoy.empty.addSub')} onClick={onAdd} />
        <EmptyChoice icon={FileUp} label={t('invest.hoy.empty.import')} sub={t('invest.hoy.empty.importSub')} onClick={onImport} />
        <EmptyChoice icon={FlaskConical} label={t('invest.hoy.empty.sample')} sub={t('invest.hoy.empty.sampleSub')} onClick={onSample} />
      </EmptyChoices>
    </section>
  )
}

// ── Pantalla ──────────────────────────────────────────────────────
export { usdFmt, stripValue }

export default function Hoy({ demo = false, onOpen, onTab, useData = useHoyData, view = 'esencial', scene = false, head = null }) {
  const [sample, setSample] = useState(false)
  // Al entrar o salir del ejemplo se monta de nuevo: nada del ejemplo se mezcla
  // con los datos reales (ni historias ni cinta).
  return <HoyView key={demo || sample ? 'sample' : 'live'} demo={demo} sample={sample} setSample={setSample} onOpen={onOpen} onTab={onTab} useData={useData} view={view} scene={scene} head={head} />
}

function HoyView({ demo, sample, setSample, onOpen, onTab, useData, view, scene, head }) {
  const { t } = useT()
  const app = useApp() || {}
  const appSettings = app.settings
  const settings = useMemo(() => appSettings || {}, [appSettings])
  const currency = settings.currency
  const { money, money0 } = useMemo(() => usdFmt(currency), [currency])
  // Fase 3: "De dónde viene la ganancia" enlaza a Portafolio › Dividendos.
  const [v3] = useState(investV3Here)
  const [range, setRange] = useState(() => ((scene ? HERO_RANGES : PVH_RANGES).includes(readKey(RANGE_KEY)) ? readKey(RANGE_KEY) : '1A'))
  const [more, setMore] = useState(false)
  const cmpOptions = pvhCmpFor(settings.country)
  const [cmp, setCmp] = useState(() => (cmpOptions.includes(readKey(CMP_KEY)) ? readKey(CMP_KEY) : ''))
  const [bannerOff, setBannerOff] = useState(false)
  const [whyOpen, setWhyOpen] = useState(false)
  const [noRate, setNoRate] = useState(null)
  // Aportes marcados en moyiq este mes (no dependen de Inversiones): si están
  // en otra moneda, Hoy necesita la tasa aunque no haya posiciones.
  const month = settings.activeMonth || currentMonth()
  const contrib = monthContributions(app.expenses, month, app.setAsides)
  const ccy = String(currency || '').toUpperCase() || null
  const needFx = !(demo || sample) && contrib.count > 0 && contrib.sum > 0 && !!ccy && ccy !== 'USD'
  // La moneda de la persona (si no es US$): su tipo de cambio de 5 años separa
  // el efecto del dólar en "¿De dónde viene tu ganancia?".
  const d = useData({ demo, sample, range, cmp, needFx, localCcy: scene && ccy && ccy !== 'USD' ? ccy : null })
  const fake = d.sample
  // El demo valora el portafolio de ejemplo a precios reales: cada pieza dice
  // si es de ejemplo (sin esos datos, como antes: todo de ejemplo).
  const pricesSample = d.quotesSample ?? fake
  const histSample = d.historySample ?? fake
  const stripSample = d.market?.sample ?? fake

  const pickRange = (r) => { setRange(r); writeKey(RANGE_KEY, r) }
  const pickCmp = (c) => { setCmp(c); writeKey(CMP_KEY, c) }

  // ── Valuación (misma regla que Portafolio y la tarjeta de Panorama) ──
  const ccyOf = useCallback((tk) => currencyOf(tk, d.quotes[tk]?.currency), [d.quotes])
  const T = useMemo(() => portfolioTotals(d.holdings, tk => d.quotes[tk] || null, ccyOf, d.rates), [d.holdings, d.quotes, ccyOf, d.rates])
  const rows = useMemo(() => holdingRows(d.holdings, d.quotes, d.rates), [d.holdings, d.quotes, d.rates])
  const conv = useMemo(() => convertHoldings(d.holdings.map(h => ({ ...h, cur: d.quotes[h.t]?.price > 0 ? d.quotes[h.t].price : h.cost })), ccyOf, d.rates), [d.holdings, d.quotes, ccyOf, d.rates])
  const limitPct = d.rule?.limit ?? null // sin límite elegido: ninguno (17-dic-2026)
  const limit = limitPct != null ? limitPct / 100 : null
  // Riesgo al stop y mayor peso: las MISMAS filas y el mismo cálculo que
  // Portafolio (positionRows → riskSummary), no uno propio (30-nov-2026).
  const positions = useMemo(() => positionRows(d.holdings, d.quotes, d.rates, { limit: limitPct }), [d.holdings, d.quotes, d.rates, limitPct])
  const rs = useMemo(() => riskSummary(positions, d.capital > 0 ? d.capital : 0), [positions, d.capital])
  const top = useMemo(() => topPositions(rows, rs), [rows, rs])

  // ── Frescura ──
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  const fresh = summarizeFreshness(Object.values(d.quotes), Date.now(), offline || d.quotesFailed)
  const hasCrypto = Object.values(d.quotes).some(q => q?.source === 'coingecko')
  const hasStocks = Object.values(d.quotes).some(q => q && q.source !== 'coingecko')

  // ── Moneda de la persona para el equivalente de la banda ──
  const userRate = useMemo(() => (fake ? resolveUserRate(settings, null, readKey) : resolveUserRate(settings, d.latam ? { rates: d.latam.rates, at: d.latam.updatedAt ? Date.parse(d.latam.updatedAt) : null } : null, readKey)), [fake, settings, d.latam])
  const sym = currencySymbol(settings.currency, settings.language)

  // ── Para revisar hoy (posiciones + lista, cripto incluida) ──
  // La cripto se lee con su par en dólares (BTC → BTC-USD); el chip abre la
  // ficha con el ticker de la persona.
  const { holdings, watch, historyOf, historySymbol: symOf, rates, quotes } = d
  const reviewHoldings = useMemo(() => holdings.map(h => ({ t: symOf(h), own: h.t })), [holdings, symOf])
  const review = useMemo(() => {
    const scores = {}
    let pending = 0
    for (const tk of new Set([...reviewHoldings.map(h => h.t), ...watch])) {
      const rws = historyOf(tk, '1y')
      if (rws === undefined) { pending++; continue }
      scores[tk] = rws ? scoreCloses(rws.map(r => r.close)) : null
    }
    return reviewToday({ holdings: reviewHoldings, watch, scores, pending })
  }, [reviewHoldings, watch, historyOf])
  const ownTicker = useMemo(() => new Map(reviewHoldings.map(h => [h.t, h.own])), [reviewHoldings])
  const openReview = useCallback((sym) => onOpen?.(ownTicker.get(sym) || sym), [onOpen, ownTicker])

  // ── Valor en el tiempo ──
  const chart = useMemo(() => {
    const fr = fetchRangeOf(range)
    const pos = conv.rows.filter(h => h.sh > 0)
    const hists = {}, fxh = {}
    let waiting = false
    for (const h of pos) {
      const r = historyOf(symOf(h), fr)
      if (r === undefined) waiting = true
      else if (r) hists[h.t] = r
    }
    const ccys = [...new Set(pos.map(h => h.ccy).filter(c => c && c !== 'USD'))]
    for (const c of ccys) {
      const f = fxSymbol(c)
      const r = f ? historyOf(f.sym, fr) : null
      if (r === undefined) waiting = true
      else if (r) fxh[c] = f.mult === 1 ? r : r.map(x => ({ ...x, close: x.close * f.mult }))
    }
    // Hasta que no llegan TODAS las historias no se dibuja: con una serie
    // parcial el inicio se corre, la cifra parpadea y las que siguen cargando
    // aparecerían como "Sin historial en la fuente".
    if (waiting) return { state: 'loading' }
    const series = buildSeries(pos.map(h => ({ t: h.t, sh: h.sh, ccy: h.ccy })), hists, fxh, { fxNow: rates, weekdaysOnly: pos.some(h => h.type !== 'Crypto') })
    // Último punto con los precios de la banda (si todas las incluidas tienen precio).
    let live = 0, allPriced = true
    for (const tk of series.included) {
      const h = pos.find(x => x.t === tk)
      const q = quotes[tk]
      const v = q?.price > 0 ? toUsd(h.sh * q.price, h.ccy, rates) : null
      if (v == null) allPriced = false; else live += v
    }
    const full = allPriced ? withLivePoint(series.points, live) : series.points
    const pts = sliceRange(full, range)
    const ixRows = cmp ? historyOf(cmp, fr) : null
    const index = ixRows ? rebase(ixRows, pts) : null
    const invested = conv.rows.filter(h => series.included.includes(h.t)).reduce((a, h) => a + (h.costUsdBuy != null ? h.costUsdBuy : h.sh * h.cost), 0)
    const allFailed = !waiting && !series.points.length && pos.length > 0 && series.missing.length === pos.length
    return { state: pts.length >= 2 ? 'ready' : allFailed ? 'error' : waiting ? 'loading' : 'short', pts, index, invested, series, ixMissing: cmp && ixRows === null }
  }, [conv.rows, historyOf, symOf, rates, quotes, range, cmp])

  const chartNotes = []
  // Notas de cálculo (qué mide la curva y en qué moneda) plegadas en "¿Cómo se
  // calcula?"; las de estado de los datos (fuente, ejemplo, faltantes) siguen a la vista.
  const calcNotes = []
  if (chart.state === 'ready' || chart.state === 'short') {
    calcNotes.push(t('invest.hoy.pvh.note.what'))
    // Si arriba ya dice "Datos de ejemplo", el gráfico no lo repite (un aviso por pantalla).
    if (!histSample) chartNotes.push(t('invest.hoy.pvh.note.source'))
    else if (!pricesSample) chartNotes.push(t('invest.chart.sample'))
    calcNotes.push(t('invest.hoy.pvh.note.usd'))
    if (chart.series?.fxApprox?.length) chartNotes.push(t('invest.hoy.pvh.note.fxApprox', { list: chart.series.fxApprox.join(', ') }))
    if (chart.series?.missing?.length) chartNotes.push(t('invest.hoy.pvh.note.missing', { list: chart.series.missing.join(', ') }))
    if (cmp === 'ECH') chartNotes.push(t('invest.hoy.pvh.note.ech'))
    if (chart.ixMissing) chartNotes.push(t('invest.hoy.pvh.note.ixFail', { ix: t(`invest.hoy.pvh.cmp.${cmp}`) }))
    if (range === 'MAX' && chart.pts?.length) chartNotes.push(t('invest.hoy.pvh.note.max', { d: new Date(chart.pts[0].ts * 1000).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) }))
  }

  // ── Efectivo y depósitos ──
  const B = useMemo(() => (d.opsMissing ? null : cashBook(d.ops, d.holdings, {
    ccyOf,
    priceOf: (tk) => (d.quotes[tk]?.price > 0 ? d.quotes[tk].price : null),
    toUsd: (v, c) => toUsd(v, c, d.rates),
  })), [d.ops, d.opsMissing, d.holdings, d.quotes, d.rates, ccyOf])

  // ── Aportes marcados en moyiq este mes ──
  const aporte = contrib.count > 0 && contrib.sum > 0
    ? { amount: Math.round(contrib.sum * 100) / 100, ccy, n: contrib.count, usd: ccy === 'USD' ? contrib.sum : userRate?.rate > 0 ? Math.round((contrib.sum / userRate.rate) * 100) / 100 : null }
    : null
  const aUsd = aporte ? aporteUsd(aporte) : null
  // ── Depositado / Ganancia (con el libro si está completo) ──
  const put = useMemo(() => putAndGain({ ledger: B, totals: T }), [B, T])
  // ── Rendimiento anual del dinero que pusiste (TIR de los aportes, 12-dic-2026) ──
  const annual = useMemo(() => (B ? annualReturn({ ops: d.ops, ledger: B, ccyOf, toUsd: (v, c) => toUsd(v, c, d.rates) }) : null), [B, d.ops, d.rates, ccyOf])
  // ── Depositado frente a ganancia: la primera lectura (Inversiones v2) ──
  // Las cifras de toda la app (utils/investAccount.js): total con el efectivo en
  // el bróker, Ganancia total, Hoy y Para invertir. dep es su depositGain.
  const F = useMemo(() => investFigures({ ledger: B, totals: T, opsMissing: !!d.opsMissing }), [B, T, d.opsMissing])
  const dep = F ? F.dep : null
  // ── ¿De dónde viene tu ganancia? (precio, dividendos y dólar, en tu moneda) ──
  const split = useMemo(() => {
    if (!scene || !dep || !Number.isFinite(dep.gain)) return null
    const fromBook = dep.basis !== 'cost' && !!B
    const dividendsUsd = fromBook ? B.dividends : 0
    if (!ccy || ccy === 'USD') return gainSplit({ gainUsd: dep.gain, dividendsUsd })
    const f = fxSymbol(ccy)
    const raw = f ? historyOf(f.sym, '5y') : null
    const rows = raw ? (f.mult === 1 ? raw : raw.map(x => ({ ...x, close: x.close * f.mult }))) : null
    // En el demo no hay tasa de la persona: la del final de la serie de ejemplo.
    const rateNow = userRate?.rate > 0 ? userRate.rate : fake && rows?.length ? rows[rows.length - 1].close : null
    const flows = fromBook && !(B.opening > 0.005) ? contributionFlows(d.ops, { ccyOf, toUsd: (v, c) => toUsd(v, c, d.rates) }) : null
    return gainSplit({
      gainUsd: dep.gain, dividendsUsd,
      local: { ccy, rateNow, rows, flows: flows && !flows.excluded ? flows.flows : null, contributedUsd: dep.deposited },
    })
  }, [scene, dep, B, ccy, historyOf, userRate, fake, d.ops, d.rates, ccyOf])
  // El equivalente en la moneda de la persona es el del total (con el efectivo).
  const totalUsdNow = F ? F.totalUsd : T.value
  const local = currency && currency !== 'USD' && userRate?.rate > 0 ? `≈ ${fmtMoney(totalUsdNow * userRate.rate, sym)}` : t('invest.hoy.band.inUsd')
  const bandSub = T.missing > 0 ? t(T.missing === 1 ? 'invest.hoy.band.loadingOne' : 'invest.hoy.band.loadingMany', { n: T.missing }) : local
  // ── Minigráfico de cada posición, en el mismo período del gráfico ──
  const topSparks = useMemo(() => {
    const out = {}
    const fr = fetchRangeOf(range)
    for (const r of top) {
      const h = holdings.find(x => x.t === r.t)
      const rws = h ? historyOf(symOf(h), fr) : null
      const sp = rws ? assetSpark(rws, range) : null
      if (sp) out[r.t] = sp
    }
    return out
  }, [top, holdings, historyOf, symOf, range])
  const pctFmt = useCallback((f, signed) => fmtPct(f, { signed }), [])
  const pending = aporte ? aportePending(aporte, d.ops, month) : null
  const [saved] = useState(() => readAporte(readKey))
  const initialAporte = aUsd || saved || null

  // ── Régimen y VIX ──
  const spy = d.historyOf('SPY', '1y')
  // Régimen (historia de SPY) y VIX (cinta): cada uno dice si es de ejemplo.
  const ctxSample = isSample(spy) || stripSample
  const regime = spy ? regimeOf(spy.map(r => r.close)) : null
  const vixItem = (d.market.items || []).find(it => it.sym === VIX_SYM)
  const vix = vixItem?.price ?? null
  const ctxDone = spy !== undefined && d.market.phase !== 'loading'

  // Con monto en US$: se guarda (salvo en el ejemplo) y se va a Planificar.
  function goAporte(usd) {
    const r = commitAporte({ usd, ccy, sample: fake }, writeKey)
    if (!r.ok) return
    setNoRate(null)
    app.showToast?.(t('invest.hoy.aporte.toast', { v: money(r.usd) }))
    queuePlanAporte(r.usd)
    onTab('planificar')
  }
  // "Ir a Planificar" del aviso: sin tipo de cambio no convierte 1:1 ni usa un
  // monto guardado de otro mes. Avisa y lleva al formulario del aporte; si no
  // hay formulario (sin posiciones), abre Planificar sin monto.
  function goFromBanner() {
    const r = commitAporte({ usd: aUsd, ccy, sample: fake }, writeKey)
    if (r.ok) {
      setNoRate(null)
      app.showToast?.(t('invest.hoy.aporte.toast', { v: money(r.usd) }))
      queuePlanAporte(r.usd)
      onTab('planificar')
      return
    }
    const missing = r.noRate || ccy || '?'
    setNoRate(missing)
    const input = typeof document !== 'undefined' ? document.getElementById('hoy-aporte-in') : null
    if (input) { input.focus(); return }
    app.showToast?.(t('invest.hoy.aporteBanner.noRate', { ccy: missing }))
    onTab('planificar')
  }
  const intent = (what) => {
    queuePortIntent(what)
    onTab('portafolio')
  }

  // ── Oportunidades según tus medias (Inversiones v2): las historias de 1 año
  // que Resumen ya pidió; "Ver" y "Repartir" abren Planificar › Oportunidades.
  const oppItems = []
  for (const h of d.holdings) {
    if (oppItems.some(x => x.t === h.t)) continue
    oppItems.push({ t: h.t, label: h.t, crypto: h.type === 'Crypto', rows: d.historyOf(historySymbol(h), '1y') })
  }
  const oppFree = uninvested(d.capital, T.cost)
  const goOpp = (split = false) => { queueOpp({ usd: split && oppFree > 0 ? oppFree : null, focus: split ? 'split' : null }); onTab('planificar') }

  // ── Estados de carga y error ──
  if (d.phase === 'loading') return <>{head}<p className={s.muted} role="status">{t('invest.card.loading')}</p></>
  if (d.phase === 'error') {
    return (
      <div className={s.hoy}>
        {head}
        <p className={s.text} role="alert">{offline ? t('invest.card.errorOffline') : t('invest.card.error')}</p>
        <button type="button" className={s.btn} onClick={d.reload}>{t('invest.card.retry')}</button>
        <EduNotice />
      </div>
    )
  }

  const footer = (
    <div className={s.footer}>
      {demo && !pricesSample && !stripSample && <p className={s.muted}>{t('invest.demo.live')}</p>}
      {/* "Datos de ejemplo" va una sola vez, arriba (Freshness): no se repite al pie. */}
      <div className={s.links}>
        <a href={`${INVEST_ORIGIN}/datos-y-licencias.html`} target="_blank" rel="noopener noreferrer">{t('invest.card.sourcesLink')}</a>
        {!pricesSample && hasCrypto && <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Powered by CoinGecko API</a>}
      </div>
      {/* Privacidad (D19) y aviso legal: la primera oración de cada uno a la
          vista y el resto con "Ver aviso completo" (decisión de Walter, 17-dic-2026). */}
      <LegalNotices className={s.muted} items={[t('invest.privacy'), t('invest.legal')]} />
    </div>
  )

  const banner = aporte && !bannerOff
    ? <AporteBanner a={aporte} usd={aUsd} pending={pending} sym={sym} noRate={noRate} onGo={goFromBanner} onClose={() => setBannerOff(true)} />
    : null

  // "Tu plan de compras hoy" solo con una regla activada por la persona (17-dic-2026).
  const showPlan = ruleActivated()
  if (!d.holdings.length) {
    return (
      <div className={s.hoy}>
        {head}
        {banner}
        {B?.usesCash && <CashBlock B={B} money={money} onTab={onTab} />}
        <EmptyHoy onAdd={() => intent('add')} onImport={() => intent('import')} onSample={() => setSample(true)} />
        {showPlan && <TusReglasHoy items={[]} spyRows={spy} vix={vix} demo={demo} sample={fake} />}
        {footer}
      </div>
    )
  }

  // ── Cabecera: efectivo sin invertir y de dónde viene la ganancia ──
  // "Para invertir": el efectivo en el bróker de las cifras comunes, el mismo
  // número que la tarjeta de Planificar (17-dic-2026).
  const cashFree = F ? F.toInvestUsd : 0
  // El efectivo sin invertir ya es tuyo (depósitos registrados): se reparte
  // como origen 'cash', sin guardarlo como aporte del mes (I-05: si no, al
  // "Registrar como depósito" se contaba dos veces).
  const splitCash = () => {
    if (cashFree > 0.5) { queueCashSplit(cashFree); onTab('planificar') }
    else if (initialAporte) goAporte(initialAporte)
    else onTab('planificar')
  }
  const whyText = dep ? t(dep.gain < -0.005 ? 'invest.hoy.band.whyLoss' : 'invest.hoy.band.why') : null
  const contribLine = dep && dep.basis !== 'deposits' && B?.usesCash && B.contributed > 0.005
    ? t('invest.hoy.band.contrib', { v: money(B.contributed), pct: B.returnPct == null ? '—' : fmtPct(B.returnPct, { signed: true }) })
    : null
  const links = <BandLinks cash={cashFree} money={money} onSplit={splitCash} why={whyText} whyOpen={whyOpen} onWhy={() => setWhyOpen(o => !o)} whyId="hoy-why" />

  const valueChart = (
    <ValueChart points={chart.pts} index={chart.index} invested={chart.invested} range={range} cmp={cmp} cmpOptions={cmpOptions}
      onRange={pickRange} onCmp={pickCmp} state={chart.state} notes={chartNotes} calcNotes={calcNotes} money={money} money0={money0}
      onRetry={chart.state === 'error' || chart.state === 'short' ? d.retryHistory : null} scene={!!(scene && dep)} />
  )
  const fxNotes = (
    <>
      {conv.excluded.length > 0 && (
        <p className={s.note} role="note"><AlertTriangle size={14} aria-hidden="true" />
          {t(conv.excluded.length === 1 ? 'invest.hoy.fx.exclOne' : 'invest.hoy.fx.exclMany', { n: conv.excluded.length, list: [...new Set(conv.excluded.map(h => h.ccy || '?'))].join(', ') })}
        </p>
      )}
      {Math.abs(T.fxEffect) >= 0.5 && <p className={s.note} role="note"><Money>{t('invest.hoy.fx.effect', { v: money(T.fxEffect, true) })}</Money></p>}
      {T.fxUnknown > 0 && <p className={s.note} role="note">{t(T.fxUnknown === 1 ? 'invest.hoy.fx.unknownOne' : 'invest.hoy.fx.unknownMany', { n: T.fxUnknown })}</p>}
    </>
  )

  // ── Inversiones con escena: plantilla común (rediseño del 17-dic-2026) ──
  // (las pestañas del hub ya van arriba) → tarjeta morada (InvestHero: "Tu
  // dinero invertido hoy", la cifra con el efectivo, una oración y el gráfico)
  // → una acción principal y "Más" → cómo se reparte (torta) con de dónde vino
  // la ganancia → Pregúntale → "Ver tus posiciones" → tu plan de compras →
  // "Mercado y noticias" → pie. Salen la cinta, la píldora "Al alza", las
  // tarjetas Depositado/Ganancia (van en la oración), la lista de posiciones
  // (está en Portafolio) y la línea de régimen y VIX (está en Mercado).
  if (scene && dep) {
    const goAlert = () => { queueNewAlert(); onTab('siguiendo') }
    // P-02: la frase principal sigue al selector 1M/1A/Todo del gráfico.
    const pch = chart.state === 'ready' && chart.pts?.length >= 2 ? change(chart.pts) : null
    const lines = heroLines(dep, money0, pch && HERO_RANGES.includes(range) ? { range, pct: pch.pct } : null)
    const moreOptions = [
      { id: 'deposit', icon: <ArrowLeftRight size={20} aria-hidden="true" />, label: t('invest.hero.more.deposit'), sub: t('invest.hero.more.depositSub'), onPick: () => intent('deposit') },
      { id: 'alert', icon: <Bell size={20} aria-hidden="true" />, label: t('invest.hero.more.alert'), sub: t('invest.hero.more.alertSub'), onPick: goAlert },
      { id: 'import', icon: <Upload size={20} aria-hidden="true" />, label: t('invest.hero.more.import'), sub: t('invest.hero.more.importSub'), onPick: () => intent('import') },
    ]
    moreOptions.cancelLabel = t('invest.hero.more.close')
    const hasHow = calcNotes.length > 0 || !!putExplainKey(dep)
    const splitLink = (
      <button type="button" className={s.link} onClick={splitCash}
        aria-label={cashFree > 0.5 ? t(v3 ? 'invest.hoy.band.splitAriaV3' : 'invest.hoy.band.splitAria', { v: money(cashFree) }) : undefined}>
        <Money>{cashFree > 0.5 ? t('invest.hero.split', { v: money(cashFree) }) : t('invest.hoy.band.splitAny')}</Money><ChevronRight size={14} aria-hidden="true" />
      </button>
    )
    return (
      <div className={s.hoy}>
        {sample && (
          <div className={s.sampleBar} role="note">
            <span><FlaskConical size={14} aria-hidden="true" />{t('invest.hoy.sample.note')}</span>
            <button type="button" className={s.btn} onClick={() => setSample(false)}>{t('invest.hoy.sample.exit')}</button>
          </div>
        )}
        <InvestHero id="hoy-hero" tour="inv-scene" label={t('invest.hero.sum.label')}
          value={<Money>{money(F.totalUsd)}</Money>}
          sub={F.cashUsd > 0.005
            ? <><span>{bandSub}</span><br /><Money>{t('invest.total.split', { p: money(F.positionsUsd), c: money(F.cashUsd) })}</Money></>
            : F.withCash ? bandSub : <><span>{bandSub}</span><br /><span>{t('invest.total.onlyPositions')}</span></>}
          sentence={lines ? <Money>{t(lines.main.k, lines.main.v)}</Money> : null}
          sentenceSub={lines?.sub.length ? lines.sub.map(x => <span key={x.k}><Money>{t(x.k, x.v)}</Money></span>) : null}
          chart={(
            <ValueChart points={chart.pts} index={chart.index} invested={chart.invested} range={range} cmp={cmp} cmpOptions={cmpOptions}
              onRange={pickRange} onCmp={pickCmp} state={chart.state} notes={chartNotes} calcNotes={[]} money={money} money0={money0}
              onRetry={chart.state === 'error' || chart.state === 'short' ? d.retryHistory : null} scene ranges={HERO_RANGES} compact />
          )} />
        <HeroActions label={t('invest.hero.actions')}
          primary={{ label: t('invest.hero.sum.trade'), icon: Plus, onClick: () => intent('trade') }}
          secondary={[{ key: 'more', label: t('invest.hero.more'), icon: MoreHorizontal, onClick: () => setMore(true), haspopup: 'dialog' }]} />
        <ChooserSheet open={more} onClose={() => setMore(false)} title={t('invest.hero.more.title')} options={moreOptions} />
        {hasHow && (
          <NoteFold label={t('invest.hoy.pvh.note.how')} testId="hoy-how">
            <p>{t(putExplainKey(dep))}</p>
            {annual?.ok && <p>{t('invest.dep.annualSub', { d: fmtMonthYear(annual.since) })}</p>}
            {annual && !annual.ok && annual.reason === 'short' && <p>{t('invest.dep.annualShort', { d: fmtMonthYear(annual.since) })}</p>}
            {contribLine && <p><Money>{contribLine}</Money></p>}
            {calcNotes.length > 0 && <p>{calcNotes.join(' ')}</p>}
          </NoteFold>
        )}
        <Freshness sample={pricesSample} fresh={fresh} hasCrypto={hasCrypto} hasStocks={hasStocks} />
        {banner}
        <CashNotes B={B?.usesCash ? B : null} />
        <HeroMix items={mixOf(rows, cashFree)} money={money0} parts={put?.parts} gain={dep.gain}
          onDividends={v3 ? () => intent('dividendos') : null} split={splitLink}
          sources={<GainSources split={split} sym={sym} money={money0} />} />
        <SceneAsk dep={dep} money={money} />
        <button type="button" className={s.rowLink} onClick={() => intent('posiciones')}>
          {t('invest.hero.sum.seePositions')}<ChevronRight size={18} aria-hidden="true" />
        </button>
        {(shows(view, 'stop') || shows(view, 'review')) && (
          <div className={s.top}>
            {shows(view, 'stop') && <RiskCard rs={rs} limit={limit} money={money} onTab={onTab} />}
            {shows(view, 'review') && <ReviewCard review={review} onOpen={openReview} onRetry={d.retryHistory} labelOf={(x) => ownTicker.get(x) || x} />}
          </div>
        )}
        {fxNotes}
        {showPlan && <TusReglasHoy items={oppItems} spyRows={spy} vix={vix} demo={demo} sample={fake || histSample} onSee={() => goOpp(false)} onRetry={d.retryHistory} v3={v3}
          title={t('invest.hero.plan.title')} countText={(met, total) => t(met === 1 ? 'invest.hero.plan.countOne' : 'invest.hero.plan.countMany', { n: met, m: total })}
          split={oppItems.length ? (
            <button type="button" className={s.link} onClick={() => goOpp(true)}>
              <Money>{oppFree > 0 ? t('invest.hoy.opp.split', { v: money(oppFree) }) : t('invest.hoy.opp.splitAny')}</Money><ChevronRight size={14} aria-hidden="true" />
            </button>
          ) : null} />}
        {/* Mercado › Noticias e índices (etapa 3, 17-dic-2026). */}
        <button type="button" className={s.rowLink} onClick={() => onTab('mercado')}>
          {t('invest.hero.sum.market')}<ChevronRight size={18} aria-hidden="true" />
        </button>
        {footer}
      </div>
    )
  }

  // Sin escena (no hay cifra de depositado): la cabecera completa del hub arriba.
  return (
    <div className={s.hoy}>
      {head}
      {sample && (
        <div className={s.sampleBar} role="note">
          <span><FlaskConical size={14} aria-hidden="true" />{t('invest.hoy.sample.note')}</span>
          <button type="button" className={s.btn} onClick={() => setSample(false)}>{t('invest.hoy.sample.exit')}</button>
        </div>
      )}
      {/* 1. Valor: la cabecera morada con sus dos enlaces. */}
      {dep
        ? (
          <DepositGain dep={dep} sub={bandSub} money={money} annual={annual?.ok ? annual.rate : null} onRegister={() => intent('deposit')} compact>
            {contribLine && <p className={s.bandSub}><Money>{contribLine}</Money></p>}
            {links}
          </DepositGain>
        )
        : <PutSummary summary={put} money={money} pct={pctFmt} currency={currency} />}
      {dep && (
        <div id="hoy-why" className={s.why} hidden={!whyOpen}>
          <p className={s.muted}>{t(putExplainKey(dep))}</p>
          {annual?.ok && <p className={s.muted}>{t('invest.dep.annualSub', { d: fmtMonthYear(annual.since) })}</p>}
          {annual && !annual.ok && annual.reason === 'short' && <p className={s.muted}>{t('invest.dep.annualShort', { d: fmtMonthYear(annual.since) })}</p>}
          <PutSummary summary={put} money={money} pct={pctFmt} currency={currency} detailsOnly />
        </div>
      )}
      <CashNotes B={B?.usesCash ? B : null} />
      {!dep && <ValueBand T={T} local={local} money={money} priced={T.priced > 0} showResult={shows(view, 'unrealized') || !put} links={links} />}
      <Freshness sample={pricesSample} fresh={fresh} hasCrypto={hasCrypto} hasStocks={hasStocks} />
      {banner}

      {/* 2. Tus posiciones. */}
      <TopPositions top={top} total={rows.filter(r => r.valueUsd != null).length} money={money} onOpen={onOpen} onTab={onTab} showRisk={shows(view, 'stop')}
        sparks={Object.keys(topSparks).length ? topSparks : null} rangeName={t(`invest.hoy.pvh.rangeName.${range}`)} />
      {(shows(view, 'stop') || shows(view, 'review')) && (
        <div className={s.top}>
          {shows(view, 'stop') && <RiskCard rs={rs} limit={limit} money={money} onTab={onTab} />}
          {shows(view, 'review') && <ReviewCard review={review} onOpen={openReview} onRetry={d.retryHistory} labelOf={(x) => ownTicker.get(x) || x} />}
        </div>
      )}

      {/* 3. Valor en el tiempo. */}
      {valueChart}

      {conv.excluded.length > 0 && (
        <p className={s.note} role="note"><AlertTriangle size={14} aria-hidden="true" />
          {t(conv.excluded.length === 1 ? 'invest.hoy.fx.exclOne' : 'invest.hoy.fx.exclMany', { n: conv.excluded.length, list: [...new Set(conv.excluded.map(h => h.ccy || '?'))].join(', ') })}
        </p>
      )}
      {Math.abs(T.fxEffect) >= 0.5 && <p className={s.note} role="note"><Money>{t('invest.hoy.fx.effect', { v: money(T.fxEffect, true) })}</Money></p>}
      {T.fxUnknown > 0 && <p className={s.note} role="note">{t(T.fxUnknown === 1 ? 'invest.hoy.fx.unknownOne' : 'invest.hoy.fx.unknownMany', { n: T.fxUnknown })}</p>}

      {/* 4. Tus reglas hoy, en una línea (el detalle se despliega). */}
      {showPlan && <TusReglasHoy items={oppItems} spyRows={spy} vix={vix} demo={demo} sample={fake || histSample} onSee={() => goOpp(false)} onRetry={d.retryHistory} v3={v3}
        split={oppItems.length ? (
          <button type="button" className={s.link} onClick={() => goOpp(true)}>
            <Money>{oppFree > 0 ? t('invest.hoy.opp.split', { v: money(oppFree) }) : t('invest.hoy.opp.splitAny')}</Money><ChevronRight size={14} aria-hidden="true" />
          </button>
        ) : null} />}

      {/* 5. Mercado: la cinta (Vista completa) y el contexto. */}
      {shows(view, 'strip') && <Strip market={d.market} sparks={d.sparks} sample={stripSample} pageSample={pricesSample} onTab={onTab} />}
      <ContextLine regime={regime} vix={vix} done={ctxDone} onTab={onTab} sample={ctxSample && !pricesSample} />
      {footer}
    </div>
  )
}
