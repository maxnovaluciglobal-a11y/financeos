// src/pages/Investments/hoy/SceneHero.jsx — escena de Resumen (14-dic-2026,
// prototipo "Inversiones con escena" aprobado por Walter; uiFlags.investScene).
// Lo mismo que la escena del Inicio, para el portafolio: el valor en grande,
// la variación de hoy y la ganancia en una línea, un veredicto en una píldora
// (descriptivo: cuánto vale frente a lo que se puso, nunca qué hacer), el
// gráfico montaña con su lupa (ValueChart con `scene`: el mismo SVG accesible,
// la línea de lo invertido y el índice opcional) y 4 acciones redondas.
// Las cifras son las de DepositGain (utils/investDeposit.js): no hay cálculo nuevo.
import { useState } from 'react'
import { ArrowLeftRight, Bell, ChevronRight, Plus, Upload } from 'lucide-react'
import Money from '../../../components/Money.jsx'
import { useT } from '../../../i18n/useT.js'
import { fmtPct } from '../../../utils/index.js'
import s from './hoy.module.css'

const EPS = 0.005

// Veredicto de la píldora: dirección y contra qué se compara.
export function sceneVerdict(dep) {
  if (!dep || dep.pct == null || !Number.isFinite(dep.pct)) return null
  const dir = dep.pct > EPS / 100 && dep.gain > EPS ? 'up' : dep.pct < -EPS / 100 && dep.gain < -EPS ? 'down' : 'flat'
  const base = dep.basis === 'cost' ? 'cost' : dep.basis === 'purchases' ? 'paid' : 'put'
  return { dir, base, pct: Math.abs(dep.pct) }
}

export default function SceneHero({ dep, sub, money, tools = null, links = null, ticker = null, onTrade, onDeposit, onAlert, onImport, children }) {
  const { t } = useT()
  if (!dep) return null
  const v = sceneVerdict(dep)
  const actions = [
    { key: 'trade', Ic: Plus, run: onTrade },
    { key: 'deposit', Ic: ArrowLeftRight, run: onDeposit },
    { key: 'alert', Ic: Bell, run: onAlert },
    { key: 'import', Ic: Upload, run: onImport },
  ].filter(a => a.run)
  return (
    <section className={`${s.band} ${s.scene}`} aria-labelledby="hoy-scene-label" data-tour="inv-scene">
      <div className={s.sceneHead}>
        <span id="hoy-scene-label" className={s.bandLabel}>{t('invest.hoy.band.label')}</span>
        {tools && <span className={s.sceneTools}>{tools}</span>}
      </div>
      <div className={s.bandValue}><Money>{money(dep.value)}</Money></div>
      {sub && <div className={s.bandSub}>{sub}</div>}
      {/* Solo el día: la ganancia ya está en la píldora y en la tarjeta Ganancia
          (15-dic-2026, salía tres veces). */}
      {dep.day != null && (
        <p className={s.sceneLine}>
          <span><Money>{t('invest.scene.today', { v: money(dep.day, true), pct: dep.dayPct != null ? fmtPct(dep.dayPct, { signed: true }) : '' })}</Money></span>
        </p>
      )}
      {/* El mercado en una línea que rota (SceneTicker, 15-dic-2026). */}
      {ticker}
      {v && (
        <p className={s.scenePill}>
          <span className={s.scenePillKey}>{t(`invest.scene.verdict.${v.dir}`)}</span>
          <span className={s.scenePillText}>{t(`invest.scene.verdict.${v.dir}.${v.base}`, { pct: fmtPct(v.pct) })}</span>
        </p>
      )}
      {/* Las 4 acciones antes del gráfico (15-dic-2026): debajo quedaban en el
          px 1026 de 844, fuera de la primera pantalla. */}
      {actions.length > 0 && (
        <div className={s.sceneActs} role="group" aria-label={t('invest.scene.act.label')}>
          {actions.map(a => {
            const Icon = a.Ic
            return (
              <button key={a.key} type="button" className={s.sceneAct} onClick={a.run}>
                <span className={s.sceneActIc} aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></span>
                {t(`invest.scene.act.${a.key}`)}
              </button>
            )
          })}
        </div>
      )}
      {children}
      {links}
    </section>
  )
}

// "Cómo se reparte": una barra apilada con las posiciones más grandes, el
// resto en "Otros" y el efectivo sin invertir. Los colores son decorativos:
// la lista de abajo dice cada nombre y su porcentaje.
const MIX_TOP = 4
export function mixOf(rows, cash = 0) {
  const priced = (rows || []).filter(r => r.valueUsd != null && r.valueUsd > 0).slice().sort((a, b) => b.valueUsd - a.valueUsd)
  const items = priced.slice(0, MIX_TOP).map(r => ({ key: r.t, label: r.t, v: r.valueUsd }))
  const rest = priced.slice(MIX_TOP).reduce((a, r) => a + r.valueUsd, 0)
  if (rest > 0) items.push({ key: '_others', label: null, v: rest })
  if (cash > 0.5) items.push({ key: '_cash', label: null, v: cash })
  const total = items.reduce((a, x) => a + x.v, 0)
  if (!(total > 0) || items.length < 2) return []
  return items.map((x, i) => ({ ...x, share: x.v / total, tone: x.key === '_cash' ? 'cash' : x.key === '_others' ? 'others' : String(i) }))
}

export function SceneMix({ items, money }) {
  const { t } = useT()
  if (!items?.length) return null
  const name = (x) => (x.key === '_cash' ? t('invest.scene.mix.cash') : x.key === '_others' ? t('invest.scene.mix.others') : x.label)
  return (
    <section className={s.card} aria-labelledby="hoy-mix-title">
      <h2 id="hoy-mix-title" className={s.cardTitle}>{t('invest.scene.mix.title')}</h2>
      <div className={s.mixBar} aria-hidden="true">
        {items.map(x => <span key={x.key} className={s.mixSeg} data-tone={x.tone} style={{ flexGrow: x.share }} />)}
      </div>
      <ul className={s.mixList}>
        {items.map(x => (
          <li key={x.key} className={s.mixItem}>
            <span className={s.mixDot} data-tone={x.tone} aria-hidden="true" />
            <span className={s.mixName}>{name(x)}</span>
            <span className={s.mixPct}>{fmtPct(x.share)}</span>
            <span className={s.mixVal}><Money>{money(x.v)}</Money></span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Depositado y Ganancia debajo de la escena (espejo de Ingresos y Gastos del
// Inicio). Las dos abren la explicación de cómo se calculan (#hoy-why).
export function SceneCards({ dep, money, open, onToggle, whyId }) {
  const { t } = useT()
  if (!dep) return null
  const lost = dep.gain < -EPS
  const putKey = dep.basis === 'deposits' ? 'invest.dep.deposited' : dep.basis === 'purchases' ? 'invest.dep.paid' : 'invest.dep.cost'
  const tone = lost ? 'down' : dep.gain > EPS ? 'up' : undefined
  const card = (label, value, sub, dataTone) => (
    <button type="button" className={s.sceneCard} aria-expanded={open} aria-controls={whyId} onClick={onToggle}>
      <span className={s.sceneCardLabel}>{label}</span>
      <span className={s.sceneCardValue} data-tone={dataTone}><Money>{value}</Money></span>
      {sub && <span className={s.sceneCardSub}>{sub}</span>}
    </button>
  )
  return (
    <div className={s.sceneCards}>
      {card(t(putKey), money(dep.deposited), t('invest.scene.cards.how'))}
      {card(t(lost ? 'invest.dep.loss' : 'invest.dep.gain'), lost ? money(Math.abs(dep.gain)) : money(dep.gain, true),
        dep.pct != null ? t(dep.basis === 'cost' ? 'invest.dep.gainSubCost' : 'invest.dep.gainSub', { pct: fmtPct(dep.pct, { signed: true }) }) : null, tone)}
    </div>
  )
}

// "De dónde viene la ganancia": precio, dividendos y dólar en barras. Solo
// con 2 partes o más (si todo es precio, no aporta nada). Fase 3
// (uiFlags.investV3): con dividendos, `onDividends` agrega "Ver dividendos",
// que abre Portafolio › Dividendos (lo cobrado y la proyección).
export function SceneSources({ parts, money, onDividends = null }) {
  const { t } = useT()
  const list = parts ? [['price', parts.price], ['dividends', parts.dividends], ['fx', parts.fx]].filter(([, v]) => v != null && Math.abs(v) >= EPS) : []
  if (list.length < 2) return null
  const max = Math.max(...list.map(([, v]) => Math.abs(v)))
  return (
    <section className={s.card} aria-labelledby="hoy-src-title">
      <h2 id="hoy-src-title" className={s.cardTitle}>{t('invest.scene.src.title')}</h2>
      <dl className={s.srcList}>
        {list.map(([k, v]) => (
          <div key={k} className={s.srcItem}>
            <dt className={s.srcName}>{t(`invest.scene.src.${k}`)}</dt>
            <dd className={s.srcVal} data-tone={v < 0 ? 'down' : 'up'}><Money>{money(v, true)}</Money></dd>
            <span className={s.srcTrack} aria-hidden="true"><span className={s.srcBar} data-tone={v < 0 ? 'down' : 'up'} style={{ width: `${Math.max(2, (Math.abs(v) / max) * 100)}%` }} /></span>
          </div>
        ))}
      </dl>
      {onDividends && list.some(([k]) => k === 'dividends') && (
        <button type="button" className={s.link} onClick={onDividends}>{t('invest.scene.src.seeDividends')}<ChevronRight size={14} aria-hidden="true" /></button>
      )}
    </section>
  )
}

// "Pregúntale a moyiq sobre tu portafolio": respuestas armadas por reglas con
// tus datos. Solo describen (qué pesa, cómo va, qué se movió); nunca dicen qué
// comprar o vender (criterio legal: información educativa, no asesoría).
export function askAnswer(key, { dep, rows, total, money }) {
  const priced = (rows || []).filter(r => r.valueUsd != null && r.valueUsd > 0)
  if (key === 'weight') {
    const top = priced.slice().sort((a, b) => b.valueUsd - a.valueUsd)[0]
    if (!top || !(total > 0)) return { k: 'invest.scene.ask.none' }
    return { k: 'invest.scene.ask.weight.a', v: { t: top.t, pct: fmtPct(top.valueUsd / total), v: money(top.valueUsd) } }
  }
  if (key === 'dollar') {
    if (!dep || dep.pct == null) return { k: 'invest.scene.ask.none' }
    if (dep.gain < -EPS) return { k: 'invest.scene.ask.dollar.no', v: { v: money(Math.abs(dep.gain)), pct: fmtPct(Math.abs(dep.pct)) } }
    if (dep.gain > EPS) return { k: 'invest.scene.ask.dollar.yes', v: { v: money(dep.gain), pct: fmtPct(dep.pct) } }
    return { k: 'invest.scene.ask.dollar.even' }
  }
  if (key === 'today') {
    if (!dep || dep.day == null) return { k: 'invest.scene.ask.today.none' }
    const mover = priced.filter(r => r.dayUsd != null && Math.abs(r.dayUsd) >= EPS).sort((a, b) => Math.abs(b.dayUsd) - Math.abs(a.dayUsd))[0]
    const base = { v: money(dep.day, true), pct: dep.dayPct != null ? fmtPct(dep.dayPct, { signed: true }) : '' }
    return mover
      ? { k: 'invest.scene.ask.today.a', v: { ...base, t: mover.t, tv: money(mover.dayUsd, true) } }
      : { k: 'invest.scene.ask.today.flat', v: base }
  }
  return { k: 'invest.scene.ask.none' }
}

// Solo lo que no está a la vista (15-dic-2026): "qué pesa más" ya es la
// primera barra de "Cómo se reparte" y "qué se movió hoy", la línea Hoy de la
// escena. "¿Le gané al dólar guardado?" pide depósitos registrados: sin ellos
// no hay dinero puesto contra el cual comparar, y la sección no se muestra.
export const askKeys = (dep) => (dep?.basis === 'deposits' ? ['dollar'] : [])
export function SceneAsk({ dep, rows, total, money }) {
  const { t } = useT()
  const [q, setQ] = useState(null)
  const a = q ? askAnswer(q, { dep, rows, total, money }) : null
  if (!askKeys(dep).length) return null
  return (
    <section className={s.card} aria-labelledby="hoy-ask-title">
      <h2 id="hoy-ask-title" className={s.cardTitle}>{t('invest.scene.ask.title')}</h2>
      <div className={s.chips} role="group" aria-label={t('invest.scene.ask.title')}>
        {askKeys(dep).map(k => (
          <button key={k} type="button" className={s.chip} aria-pressed={q === k} onClick={() => setQ(q === k ? null : k)}>{t(`invest.scene.ask.${k}`)}</button>
        ))}
      </div>
      <p className={s.askAnswer} aria-live="polite">{a ? <Money>{t(a.k, a.v)}</Money> : null}</p>
      <p className={s.muted}>{t('invest.scene.ask.note')}</p>
    </section>
  )
}
