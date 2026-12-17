// src/pages/Investments/hoy/SceneHero.jsx — piezas de Resumen con la escena.
// Rediseño del 17-dic-2026 (etapa 1, aprobado por Walter): la tarjeta morada
// es la común de Inversiones (hub/InvestHero.jsx) con "Tu dinero invertido
// hoy", la cifra con el efectivo y UNA oración ("+US$1.562 (+13 %) sobre lo
// que depositaste": Depositado y Ganancia unidos, sin cifras que se parten),
// y el gráfico de valor. Salen de la tarjeta la cinta del mercado (pasa a
// Mercado), la píldora "Al alza" y las 4 acciones redondas (una principal y
// "Más"). Aquí quedan:
//  · heroSentence: la oración de la tarjeta;
//  · HeroMix: "Cómo se reparte" en una torta (Donut) con su leyenda, y debajo
//    de dónde vino la ganancia en una línea ("del precio (+US$1.480) y de
//    dividendos (+US$82)") con "Ver dividendos" y "Repartir" el efectivo;
//  · SceneAsk: "Pregúntale a moyiq".
// Las cifras son las de DepositGain (utils/investDeposit.js): no hay cálculo nuevo.
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import Money from '../../../components/Money.jsx'
import Donut from '../../../components/charts/Donut.jsx'
import { useT } from '../../../i18n/useT.js'
import { fmtPct } from '../../../utils/index.js'
import s from './hoy.module.css'

const EPS = 0.005

// La oración de la tarjeta (17-dic-2026, vocabulario único): "Ganancia total"
// (desde que invertiste: precio, dividendos y ventas; frente a lo depositado
// o, sin depósitos, a lo pagado: lo explica "¿Cómo se calcula?") y "Hoy" (el
// cambio de hoy). Las mismas dos cifras con los mismos dos nombres en toda la
// app (utils/investAccount.js). Descriptiva, nunca qué hacer.
// → [{ k, v }] (una o dos partes) o null.
export function heroSentence(dep, money) {
  const parts = []
  if (dep && Number.isFinite(dep.gain)) {
    parts.push({ k: 'invest.hero.sum.gain', v: { v: money(dep.gain, true), pct: dep.pct != null && Number.isFinite(dep.pct) ? fmtPct(dep.pct, { signed: true }) : '—' } })
  }
  if (dep && dep.day != null && Number.isFinite(dep.day)) {
    parts.push({ k: 'invest.hero.sum.today', v: { v: money(dep.day, true), pct: fmtPct(dep.dayPct || 0, { signed: true }) } })
  }
  return parts.length ? parts : null
}

// Benchmark del 18-dic-2026, decisión 1 de Walter (reemplaza la P-02 / 9a):
// la frase principal es la Ganancia total desde que empezaste ("Desde que
// empezaste: +13,0 % (+US$1.562)", la misma cifra que la foto del Inicio,
// investAccount.snapshotFigures). Debajo, más chicos, el cambio del período
// del selector 1M · Este año · 1A · Todo ("En el último año: −2,0 %") y el de
// hoy. Sin el cambio del período (historial cargando, corto o con error) solo
// va el de hoy. Sin Ganancia total, la principal es lo que haya.
// period: { range, pct } o null. → { main: { k, v }, sub: [{ k, v }] } o null.
export function heroLines(dep, money, period = null) {
  const parts = heroSentence(dep, money)
  if (!parts) return null
  const gain = parts.find(x => x.k === 'invest.hero.sum.gain')
  const rest = parts.filter(x => x !== gain)
  const per = period && Number.isFinite(period.pct)
    ? [{ k: `invest.hero.period.${period.range}`, v: { pct: fmtPct(period.pct, { signed: true }) } }]
    : []
  if (gain) return { main: { k: 'invest.hero.sinceMain', v: gain.v }, sub: [...per, ...rest] }
  return { main: parts[0], sub: [...per, ...parts.slice(1)] }
}

// "Cómo se reparte": las posiciones más grandes, el resto en "Otros" y el
// efectivo sin invertir. Los colores son decorativos: la leyenda dice cada
// nombre y su porcentaje.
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

// De dónde vino la ganancia: las partes que pesan (precio, dividendos, dólar).
export function sourceParts(parts) {
  return parts ? [['price', parts.price], ['dividends', parts.dividends], ['fx', parts.fx]].filter(([, v]) => v != null && Math.abs(v) >= EPS) : []
}
const joinList = (items, lang) => {
  try { return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

// sources: "¿De dónde viene tu ganancia?" (GainSources) en lugar de la línea
// en US$; sin él, la línea de siempre.
export function HeroMix({ items, money, parts = null, gain = 0, onDividends = null, split = null, sources = null }) {
  const { t, lang } = useT()
  const list = sourceParts(parts)
  if (!items?.length && list.length < 2 && !sources) return null
  const name = (x) => (x.key === '_cash' ? t('invest.scene.mix.cash') : x.key === '_others' ? t('invest.scene.mix.others') : x.label)
  const slices = (items || []).map(x => ({ key: x.key, label: name(x), value: x.v, tone: x.tone, amount: <Money>{money(x.v)}</Money> }))
  const loc = lang || 'es'
  const srcText = !sources && list.length >= 2
    ? t(gain < -EPS ? 'invest.hero.src.loss' : 'invest.hero.src.gain', { list: joinList(list.map(([k, v]) => t(`invest.hero.src.${k}`, { v: money(v, true) })), loc) })
    : null
  return (
    <section className={s.card} aria-labelledby="hoy-mix-title" data-testid="hoy-mix">
      <h2 id="hoy-mix-title" className={s.cardTitle}>{t('invest.scene.mix.title')}</h2>
      {slices.length > 0 && <Donut slices={slices} pct={(f) => fmtPct(f, { decimals: 0 })} label={t('invest.scene.mix.title')} />}
      {srcText && <p className={s.srcLine}><Money>{srcText}</Money></p>}
      {sources}
      {(split || (onDividends && list.some(([k]) => k === 'dividends'))) && (
        <div className={s.cardLinks}>
          {onDividends && list.some(([k]) => k === 'dividends') && (
            <button type="button" className={s.link} onClick={onDividends}>{t('invest.scene.src.seeDividends')}<ChevronRight size={14} aria-hidden="true" /></button>
          )}
          {split}
        </div>
      )}
    </section>
  )
}

// "Pregúntale a moyiq": respuestas armadas por reglas con tus datos. Solo
// describen cómo va; nunca dicen qué comprar o vender (criterio legal:
// información educativa, no asesoría).
export function askAnswer(key, { dep, money }) {
  if (key === 'dollar') {
    if (!dep || dep.pct == null) return { k: 'invest.scene.ask.none' }
    if (dep.gain < -EPS) return { k: 'invest.scene.ask.dollar.no', v: { v: money(Math.abs(dep.gain)), pct: fmtPct(Math.abs(dep.pct)) } }
    if (dep.gain > EPS) return { k: 'invest.scene.ask.dollar.yes', v: { v: money(dep.gain), pct: fmtPct(dep.pct) } }
    return { k: 'invest.scene.ask.dollar.even' }
  }
  return { k: 'invest.scene.ask.none' }
}

// "¿Le gané al dólar guardado?" pide depósitos registrados: sin ellos no hay
// dinero puesto contra el cual comparar, y la sección no se muestra.
export const askKeys = (dep) => (dep?.basis === 'deposits' ? ['dollar'] : [])
export function SceneAsk({ dep, money }) {
  const { t } = useT()
  const [q, setQ] = useState(null)
  const a = q ? askAnswer(q, { dep, money }) : null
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
