// src/pages/Investments/planificar/Aportes.jsx — Planificar › Aportes (F5).
// Invest: renderCapital (app/index.html:8496-8598), CAP_LADDERS, repartoPorDesvio,
// capImportFromPortfolio y la cadencia (inventario 04 §2 y §C6-C10).
// Vista esencial: el aporte mensual o tu capital sin invertir como monto, cómo
// se reparte entre tus símbolos (a mano, parejo entre tus posiciones o hacia
// tus objetivos sin vender) y "¿Cuánto podrías tener?" con un rendimiento
// supuesto que eliges tú. Repartir el capital no es un indicador técnico.
// La escalera por tramos sobre las medias de 20, 50, 100 y 200 días vive solo
// en Planificar › Oportunidades (decisión de Walter del 24-nov-2026): aquí, un
// enlace "Repartir por tramos según tus medias →" en las dos vistas.
// 26-nov-2026: una sola tarjeta "Cómo lo repartes" (símbolos, reparto, guardar
// y el enlace a Tus tramos), sin la regla de riesgo (está en la calculadora de
// Tus tramos) y "¿Cuánto podrías tener?" plegada.
// Fase 3 (uiFlags.investV3, prop `v3`): esta tarjeta ES "Repartir un monto",
// la única vista de Planificar. Un monto, cómo se reparte y el interruptor
// "Escalonar por medias": encendido, debajo van los tramos (renderStagger, que
// arma Oportunidades con este monto y este reparto). Sin reparto escrito,
// arranca según tus objetivos o parejo entre tus posiciones (como Tus tramos).
// Tarde del 17-dic-2026 (Planificar › Repartir, más corta): el título queda
// solo para lector de pantalla (la píldora ya dice "Repartir"), los atajos del
// monto van en píldoras cortas ("Libre: US$…"), "Cada cuánto aportas" pasa a
// "¿Cuánto podrías tener?" (es del aporte que se repite) y "Cómo lo repartes"
// muestra una línea con el reparto y "Cambiar", que abre los controles.
// 18-dic-2026 (Walter): apenas hay monto, "3 formas de repartir" (SplitWays:
// mantener tu mezcla, partes iguales, acercarte a tus objetivos) con los
// montos ya calculados sobre tus posiciones. Nada viene elegido: el reparto
// arranca vacío también con objetivos, y tocar una forma la aplica aquí. El
// reparto a mano ("Escribir mi reparto", "Partir de: Mis objetivos") sigue.
import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import Money, { useMoney } from '../../../components/Money.jsx'
import { num } from '../../../utils/investTrade.js'
import { rebalanceBase } from '../../../utils/investRebalance.js'
import {
  CADENCES, DEFAULT_PROJ, addAlloc, allocByDrift, allocReady, allocSaveable, equalAlloc,
  amount as amountOf, pctSum, perContribution, projectContributions, splitAmount,
} from '../../../utils/investPlan.js'
import { rememberPortTab, tabKeyTarget } from '../../../utils/investNav.js'
import { moneyLocale } from '../../../utils/index.js'
import { APORTE_EVENT, readAporte } from '../hoy/aporteStore.js'
import Fold from './Fold.jsx'
import { readLadder } from '../reglas/rulePrefs.js'
import { splitWays } from '../../../utils/investSplitWays.js'
import SplitWays from './SplitWays.jsx'
import HypoTag from '../legal/HypoTag.jsx'
import s from './planificar.module.css'

const readKey = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const safeStore = { setItem: (k, v) => { try { localStorage.setItem(k, v) } catch { /* modo privado: queda en el historial */ } } }

// Grupo de opciones con el patrón ARIA de radios: una sola parada de Tab (la
// opción elegida) y las flechas, Inicio y Fin cambian la opción y el foco.
export function segKeyTarget(key, current, values) {
  const k = key === 'ArrowDown' ? 'ArrowRight' : key === 'ArrowUp' ? 'ArrowLeft' : key
  return tabKeyTarget(k, values.includes(current) ? current : values[0], values)
}

function Segs({ label, id, value, options, onChange }) {
  const refs = useRef({})
  const values = options.map(o => o.value)
  const sel = values.includes(value) ? value : values[0]
  function onKey(e) {
    const next = segKeyTarget(e.key, value, values)
    if (next == null) return
    e.preventDefault()
    onChange(next)
    refs.current[next]?.focus()
  }
  return (
    <div className={s.field}>
      <span className={s.fieldLabel} id={id}>{label}</span>
      <div className={s.segs} role="radiogroup" aria-labelledby={id}>
        {options.map(o => (
          <button key={o.value} ref={el => { refs.current[o.value] = el }} type="button" role="radio" aria-checked={value === o.value}
            tabIndex={sel === o.value ? 0 : -1} className={s.seg} onClick={() => onChange(o.value)} onKeyDown={onKey}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

// Interruptor con su etiqueta visible (patrón de Ajustes: role="switch").
export function StaggerSwitch({ t, on, onChange }) {
  return (
    <div className={s.switchRow}>
      <span id="plan-stagger-l" className={s.switchLabel}>{t('plan.v3.stagger')}</span>
      <button type="button" role="switch" aria-checked={!!on} aria-labelledby="plan-stagger-l" aria-describedby="plan-stagger-help"
        className={s.switchBtn} onClick={() => onChange(!on)}>
        <span className={s.switchTrack} aria-hidden="true"><span className={s.switchKnob} /></span>
      </button>
    </div>
  )
}

// Reparto de partida en la vista única: siempre vacío.
// 17-dic-2026 (Walter): sin 25/25/25/25 que la persona no eligió. 18-dic-2026
// (Walter): tampoco "hacia tus objetivos" por defecto; las 3 formas de
// repartir se muestran sin ninguna elegida y la persona toca la suya.
export function startAlloc() {
  return []
}

// "¿Cuánto podrías tener?" proyecta un aporte que se repite cada mes. Si el
// monto salió de "Usar lo libre de tu capital" o de tu efectivo, es un reparto
// único (plan.ap.fromCapitalNote) y la proyección no se muestra: diría "Si
// aportas … al mes" sobre algo que no es mensual (decisión de Walter,
// 17-dic-2026). Con el monto escrito a mano, el aporte del mes o un plan
// guardado, se sigue mostrando.
export const ONE_OFF_SOURCES = ['capital', 'cash']
export const showsProjection = (source) => !ONE_OFF_SOURCES.includes(source)

export default function Aportes({ pb, fmt, t, capital, targets, seed, editing, onSavePlan, onDeposit, onTab, onGoOpp = null, arriveUsd = null,
  v3 = false, stagger = false, onStagger = null, renderStagger = null, onGoTargets = null, focusAmount = false, arriveFree = false, arriveCash = false,
  onAddPosition = null }) {
  const { m } = useMoney()
  const amountRef = useRef(null)
  // Lo libre del capital que trae Resumen (arriveFree) ya llega fijado desde
  // el primer render (antes lo ponía el efecto de montaje, que sigue igual).
  const arrivesFree = arriveFree && arriveUsd > 0 && !seed
  // "Repartir lo sin invertir" (Resumen) trae tu efectivo: origen 'cash', no
  // un aporte del mes ni un depósito nuevo (I-05).
  const arrivesCash = !arrivesFree && arriveCash && arriveUsd > 0 && !seed
  const [monthly, setMonthly] = useState(() => (arrivesFree || arrivesCash ? String(arriveUsd) : ''))
  const [amountErr, setAmountErr] = useState(null)
  const [source, setSource] = useState(() => (arrivesFree ? 'capital' : arrivesCash ? 'cash' : null)) // 'month' | 'capital' | 'cash' | null
  const [cad, setCad] = useState('monthly')
  const [alloc, setAlloc] = useState([])
  const [add, setAdd] = useState({ t: '', p: '', err: null })
  const [preset, setPreset] = useState(null) // mensaje del último "Partir de"
  // La escalera de un plan guardado se conserva tal cual (ya no se elige aquí).
  const [lad, setLad] = useState('half200')
  const [proj, setProj] = useState({ years: String(DEFAULT_PROJ.years), rate: String(DEFAULT_PROJ.rate), initial: '' })
  // El monto que trae "Repartir" de Resumen manda sobre el guardado (en el
  // ejemplo no se guarda: solo viaja así).
  // Fase 3: "Repartir US$… libres de tu capital" (Tus reglas hoy) trae lo
  // libre del capital, no el aporte del mes (arriveFree).
  const [monthAporte, setMonthAporte] = useState(() => (arriveCash ? null : (arriveFree ? null : arriveUsd) || readAporte(readKey)))
  const [projOpen, setProjOpen] = useState(false)
  // Vista única: los controles del reparto, plegados detrás de "Cambiar".
  const [allocOpen, setAllocOpen] = useState(false)

  // El aporte del mes que Resumen pasa a Planificar (hoy/aporteStore.js).
  useEffect(() => {
    const on = (e) => { const v = Number(e?.detail?.usd); if (v > 0) { setMonthAporte(v); setMonthly(String(v)); setSource('month') } }
    window.addEventListener(APORTE_EVENT, on)
    return () => window.removeEventListener(APORTE_EVENT, on)
  }, [])
  // Al entrar, si llegó un aporte desde Resumen y no hay monto escrito, se usa.
  useEffect(() => {
    if (arriveFree && arriveUsd > 0 && !seed) { setMonthly(String(arriveUsd)); setSource('capital'); return }
    if (arriveCash && arriveUsd > 0 && !seed) { setMonthly(String(arriveUsd)); setSource('cash'); return }
    if (monthAporte && monthly === '' && !seed) { setMonthly(String(monthAporte)); setSource('month') }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- solo al montar

  useEffect(() => {
    if (!seed) return
    setMonthly(String(seed.m)); setSource(null); setCad(seed.cad); setLad(seed.lad)
    setAlloc(seed.alloc.map(a => ({ ...a })))
    setProj(p => ({ ...p, years: String(seed.yrs), rate: String(seed.rate) }))
    setPreset(null)
  }, [seed])

  const amount = amountOf(monthly)
  const base = useMemo(() => rebalanceBase(pb.positions.rows), [pb.positions.rows])
  // "3 formas de repartir" sobre tus posiciones de hoy (ninguna elegida).
  const ways = useMemo(() => splitWays(pb.positions.rows, amount, targets), [pb.positions.rows, amount, targets])
  function pickWay(w) { setAlloc(w.alloc.map(a => ({ ...a }))); setPreset(null); setAllocOpen(false) }
  // Llegada desde Resumen ("Repartir"): el foco va al monto.
  useEffect(() => {
    if (!v3 || !focusAmount) return
    const el = amountRef.current
    el?.scrollIntoView?.({ block: 'center' })
    el?.focus?.({ preventScroll: true })
  }, [v3, focusAmount])
  const invested = pb.positions.totals?.cost || 0
  const free = capital > 0 ? Math.max(0, capital - invested) : null
  const cash = pb.ledger?.usesCash && pb.ledger.cash > 0 ? pb.ledger.cash : null
  const portValue = pb.positions.totals?.value || 0

  // Atajos cortos: sin ",00" cuando el monto es entero.
  const short = (v) => fmt.money(v).replace(/[.,]00$/, '')
  function pickAmount(v, src) { setMonthly(String(Math.round(v * 100) / 100)); setSource(src); setAmountErr(null) }
  function onAmount(e) {
    setMonthly(e.target.value); setSource(null)
    const v = amountOf(e.target.value)
    setAmountErr(e.target.value === '' ? null : v > 0 ? null : 'amount_invalid')
  }
  function addRow(e) {
    e?.preventDefault?.()
    const r = addAlloc(alloc, add.t, add.p)
    if (!r.ok) { setAdd(a => ({ ...a, err: r.error })); return }
    setAlloc(r.alloc); setAdd({ t: '', p: '', err: null }); setPreset(null)
  }
  function setPct(tk, v) { setAlloc(list => list.map(a => (a.t === tk ? { ...a, p: v === '' ? '' : num(v) } : a))) }
  function fromTargets() {
    if (!targets) { setPreset('noTargets'); return }
    const next = allocByDrift(base, targets)
    if (!next.length) { setPreset('zeroTargets'); return }
    setAlloc(next); setPreset('targetsOk')
  }
  function fromEqual() { setAlloc(equalAlloc(base.map(b => b.t))); setPreset(null) }

  const cleanAlloc = alloc.filter(a => Number(a.p) > 0)
  const split = splitAmount(amount, cleanAlloc)
  const sum = pctSum(cleanAlloc)
  const pctTxt = (p) => `${Number(p).toLocaleString(moneyLocale(), { maximumFractionDigits: 1 })} %`

  const pr = projectContributions({ monthly: amount, years: num(proj.years), rate: num(proj.rate), initial: proj.initial === '' ? 0 : amountOf(proj.initial) })
  const prErr = !pr.ok ? Object.entries(pr.fields).find(([k]) => k !== 'monthly' || amount > 0 || monthly !== '') : null

  const perOne = cad !== 'monthly' ? perContribution(amount, cad) : null
  // Solo se guarda lo que se va a ver igual al reabrir: proyección válida
  // (años y rendimiento) y cada % del reparto dentro de las reglas.
  const projShown = showsProjection(source)
  // Proyección oculta (monto único): no bloquea guardar por algo que no se ve.
  const projBad = projShown && !pr.ok && (pr.fields.years || pr.fields.rate)
  const saveBlock = projBad ? 'proj' : !allocSaveable(cleanAlloc) ? 'alloc' : null
  const planInput = { m: amount, cad, lad: v3 && stagger ? readLadder() : lad, alloc: cleanAlloc, yrs: num(proj.years), rate: num(proj.rate) }
  const cadence = (
    <>
      <Segs label={t('plan.ap.cad.label')} id="plan-ap-cad" value={cad} onChange={setCad}
        options={CADENCES.map(c => ({ value: c, label: t(`plan.ap.cad.${c}`) }))} />
      {perOne > 0 && <p className={s.note}>{t('plan.ap.cad.note', { v: m(fmt.money(perOne)) })}</p>}
    </>
  )
  // Vista única: sin símbolos, los controles quedan abiertos (hay que escribirlos).
  // Con posiciones, el reparto a mano queda detrás de "Escribir mi reparto"
  // (las 3 formas van primero); sin posiciones, abierto como antes.
  const editorOpen = !v3 || allocOpen || (alloc.length === 0 && ways.empty)
  const allocLine = cleanAlloc.map(a => `${a.t}\u00A0${pctTxt(a.p).replace(' ', '\u00A0')}`).join(' · ')
  const goTargets = v3 && onGoTargets ? onGoTargets : onTab ? () => { rememberPortTab('objetivos', safeStore); onTab('portafolio') } : null

  return (
    <>
      <section className={s.card} aria-labelledby="plan-ap-title">
        <h2 id="plan-ap-title" className={v3 ? s.srOnly : s.title}>{t(v3 ? 'plan.v3.title' : 'plan.ap.title')}</h2>
        {editing && <p className={s.editing}>{t('plan.pl.editing', { name: editing.label })}</p>}

        <label className={s.field}>
          <span className={s.fieldLabel}>{t(v3 ? 'plan.v3.amount' : 'plan.ap.amount')}</span>
          <input ref={amountRef} className={s.input} value={monthly} onChange={onAmount} inputMode="decimal" autoComplete="off" aria-invalid={!!amountErr || undefined} aria-describedby={amountErr ? 'plan-ap-amount-err' : undefined} />
        </label>
        {amountErr && <p id="plan-ap-amount-err" className={s.error}>{t(`plan.ap.err.${amountErr}`)}</p>}
        {v3 ? (
          (monthAporte > 0 || free > 0 || cash > 0) && (
            <div className={s.chips}>
              {monthAporte > 0 && <button type="button" className={s.pick} aria-pressed={source === 'month'} aria-label={t('plan.ap.fromMonth', { v: m(fmt.money(monthAporte)) })} onClick={() => pickAmount(monthAporte, 'month')}>{t('plan.ap.fromMonthShort', { v: m(short(monthAporte)) })}</button>}
              {free > 0 && <button type="button" className={s.pick} aria-pressed={source === 'capital'} aria-label={t('plan.ap.fromCapital', { v: m(fmt.money(free)) })} onClick={() => pickAmount(free, 'capital')}>{t('plan.ap.fromCapitalShort', { v: m(short(free)) })}</button>}
              {cash > 0 && <button type="button" className={s.pick} aria-pressed={source === 'cash'} aria-label={t('plan.ap.fromCash', { v: m(fmt.money(cash)) })} onClick={() => pickAmount(cash, 'cash')}>{t('plan.ap.fromCashShort', { v: m(short(cash)) })}</button>}
            </div>
          )
        ) : (
          <div className={s.row}>
            {monthAporte > 0 && <button type="button" className={s.link} onClick={() => pickAmount(monthAporte, 'month')}>{t('plan.ap.fromMonth', { v: m(fmt.money(monthAporte)) })}</button>}
            {free > 0 && <button type="button" className={s.link} onClick={() => pickAmount(free, 'capital')}>{t('plan.ap.fromCapital', { v: m(fmt.money(free)) })}</button>}
            {cash > 0 && <button type="button" className={s.link} onClick={() => pickAmount(cash, 'cash')}>{t('plan.ap.fromCash', { v: m(fmt.money(cash)) })}</button>}
          </div>
        )}
        {source === 'capital' && <p className={s.note}>{t('plan.ap.fromCapitalNote', { v: m(fmt.money(amount)) })}</p>}
        {v3 && onStagger && (
          <>
            <StaggerSwitch t={t} on={stagger} onChange={onStagger} />
            <p id="plan-stagger-help" className={s.note}>{t('plan.v3.staggerHelp')}</p>
          </>
        )}

        {!v3 && cadence}
      </section>

      {v3 && <SplitWays t={t} fmt={fmt} m={m} data={ways} amount={amount} alloc={cleanAlloc} onPick={pickWay}
        onGoTargets={onGoTargets} onAddPosition={onAddPosition} />}

      {/* Con "Escalonar" encendido, la tabla de tramos va justo debajo del
          monto (como "Tus tramos" antes): se ve sin bajar hasta el reparto. */}
      {v3 && stagger && renderStagger && renderStagger({ amount: amount > 0 ? amount : null, alloc: cleanAlloc })}

      <section className={s.card} aria-labelledby="plan-alloc-title">
        <div className={s.between}>
          <h2 id="plan-alloc-title" className={s.title}>{t('plan.ap.alloc.title')}</h2>
          {cleanAlloc.length > 0 && <span className={allocReady(cleanAlloc) ? s.ok : s.error} aria-live="polite">{allocReady(cleanAlloc) ? t('plan.ap.alloc.sumOk') : t('plan.ap.alloc.sumBad', { sum: pctTxt(sum) })}</span>}
        </div>
        {v3 && alloc.length > 0 && (
          <div className={s.setRow}>
            <p className={s.setTxt} id="plan-alloc-sum">{allocLine || t('plan.ap.alloc.none')}</p>
            <button type="button" className={s.link} aria-expanded={allocOpen} aria-controls="plan-alloc-edit" aria-describedby="plan-alloc-sum"
              onClick={() => setAllocOpen(o => !o)}>{t(allocOpen ? 'plan.ap.alloc.close' : 'plan.ap.alloc.change')}</button>
          </div>
        )}
        {v3 && alloc.length === 0 && !ways.empty && (
          <div className={s.setRow}>
            <p className={s.setTxt} id="plan-alloc-sum">{t(amount > 0 ? 'plan.ways.manualHint' : 'plan.ways.manualHintNoAmount')}</p>
            <button type="button" className={s.link} aria-expanded={allocOpen} aria-controls="plan-alloc-edit"
              onClick={() => setAllocOpen(o => !o)}>{t(allocOpen ? 'plan.ap.alloc.close' : 'plan.ways.manual')}</button>
          </div>
        )}
        <div id="plan-alloc-edit" className={s.wrap} hidden={!editorOpen}>
        {base.length > 0 && (
          <div className={s.row}>
            <span className={s.note}>{t('plan.ap.alloc.from')}</span>
            <button type="button" className={s.chip} onClick={fromTargets}>{t('plan.ap.alloc.fromTargets')}</button>
            <button type="button" className={s.chip} onClick={fromEqual}>{t('plan.ap.alloc.fromEqual')}</button>
          </div>
        )}
        {preset && (
          <div className={s.row} aria-live="polite">
            <p className={preset === 'targetsOk' ? s.ok : s.note}>{t(v3 && preset === 'noTargets' ? 'plan.v3.noTargets' : `plan.ap.alloc.${preset}`)}</p>
            {preset === 'noTargets' && goTargets && <button type="button" className={s.link} onClick={goTargets}>{t('plan.ap.alloc.goTargets')}</button>}
          </div>
        )}
        {alloc.length === 0 ? <p className={s.note}>{t('plan.ap.alloc.empty')}</p> : (
          <ul className={s.allocList}>
            {alloc.map(a => (
              <li key={a.t} className={s.allocRow}>
                <span className={s.allocTicker}>{a.t}</span>
                <input className={s.input} value={a.p === '' ? '' : String(a.p)} onChange={e => setPct(a.t, e.target.value)} inputMode="decimal" aria-label={t('plan.ap.alloc.pctOf', { t: a.t })} />
                <button type="button" className={s.iconBtn} onClick={() => setAlloc(list => list.filter(x => x.t !== a.t))} aria-label={t('plan.ap.alloc.remove', { t: a.t })}><X size={18} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
        <form className={s.addRow} onSubmit={addRow}>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.ap.alloc.ticker')}</span>
            <input className={s.input} value={add.t} onChange={e => setAdd({ ...add, t: e.target.value.toUpperCase(), err: null })} maxLength={15} autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-invalid={add.err?.startsWith('ticker') || undefined} />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.ap.alloc.pct')}</span>
            <input className={s.input} value={add.p} onChange={e => setAdd({ ...add, p: e.target.value, err: null })} inputMode="decimal" autoComplete="off" aria-invalid={add.err === 'pct_range' || undefined} />
          </label>
          <button type="submit" className={s.btn}>{t('plan.ap.alloc.add')}</button>
        </form>
        {add.err && <p className={s.error} role="alert">{t(`plan.ap.alloc.err.${add.err}`)}</p>}
        </div>

        {v3 && stagger && renderStagger ? null : <div className={s.wrap} aria-live="polite">
          {!split.ok ? (
            alloc.length > 0 && <p className={s.note}>{split.error === 'sum' ? t('plan.ap.res.sum', { sum: pctTxt(sum) }) : t('plan.ap.res.none')}</p>
          ) : (
            <>
              <h3 className={s.subTitle}>{t('plan.ap.res.title', { v: m(fmt.money(split.total)) })}<HypoTag /></h3>
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead><tr><th scope="col">{t('plan.ap.res.col.ticker')}</th><th scope="col">{t('plan.ap.res.col.pct')}</th><th scope="col">{t('plan.ap.res.col.amount')}</th></tr></thead>
                  <tbody>{split.rows.map(r => <tr key={r.t}><th scope="row">{r.t}</th><td>{pctTxt(r.p)}</td><td><Money>{fmt.money(r.amount)}</Money></td></tr>)}</tbody>
                  <tfoot><tr><td colSpan={2}>{t('plan.ap.res.total')}</td><td><Money>{fmt.money(split.total)}</Money></td></tr></tfoot>
                </table>
              </div>
            </>
          )}
        </div>}
        {split.ok && (
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!!saveBlock} aria-describedby={saveBlock ? 'plan-ap-save-block' : undefined} onClick={() => onSavePlan(planInput)}>{editing ? t('plan.pl.update') : t('plan.ap.savePlan')}</button>
            {editing && <button type="button" className={s.btn} disabled={!!saveBlock} aria-describedby={saveBlock ? 'plan-ap-save-block' : undefined} onClick={() => onSavePlan(planInput, { asNew: true })}>{t('plan.pl.saveNew')}</button>}
            {/* Tu efectivo ya está depositado: registrarlo otra vez lo contaría dos veces (I-05). */}
            {source !== 'cash' && <button type="button" className={s.btn} onClick={() => onDeposit({ type: 'deposit', amount: String(amount), currency: 'USD', source: source === 'month' ? 'moyiq' : null })}>{t('plan.ap.deposit')}</button>}
          </div>
        )}
        {split.ok && saveBlock && <p id="plan-ap-save-block" className={s.error}>{t(`plan.ap.saveBlock.${saveBlock}`)}</p>}
        {v3 ? null : onGoOpp
          ? <button type="button" className={s.link} onClick={onGoOpp}>{t('plan.ap.ladderHint')}</button>
          : <p className={s.note}>{t('plan.ap.ladderHint')}</p>}
        <p className={s.note}>{t('plan.ap.foot')}</p>
      </section>

      {projShown && <Fold id="plan-proj" title={t('plan.proj.title')} open={projOpen} onToggle={() => setProjOpen(o => !o)}>
        {v3 && cadence}
        <div className={s.grid}>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.proj.years')}</span>
            <input className={s.input} value={proj.years} onChange={e => setProj({ ...proj, years: e.target.value })} inputMode="numeric" autoComplete="off" aria-invalid={prErr?.[0] === 'years' || undefined} />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.proj.rate')}</span>
            <input className={s.input} value={proj.rate} onChange={e => setProj({ ...proj, rate: e.target.value })} inputMode="decimal" autoComplete="off" aria-invalid={prErr?.[0] === 'rate' || undefined} aria-describedby="plan-proj-rate-help" />
            <span id="plan-proj-rate-help" className={s.help}>{t('plan.proj.rateHelp')}</span>
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.proj.initial')}</span>
            <input className={s.input} value={proj.initial} onChange={e => setProj({ ...proj, initial: e.target.value })} inputMode="decimal" autoComplete="off" placeholder="0" aria-invalid={prErr?.[0] === 'initial' || undefined} />
          </label>
        </div>
        {portValue > 0 && <button type="button" className={s.link} onClick={() => setProj({ ...proj, initial: String(Math.round(portValue)) })}>{t('plan.proj.useValue', { v: m(fmt.money(portValue)) })}</button>}
        <div aria-live="polite">
          {pr.ok ? (
            <div className={s.result}>
              <p className={s.resultText}>{t('plan.proj.result', { m: m(fmt.money(pr.monthly)), y: pr.years, r: fmt.pct(pr.rate / 100, { decimals: Number.isInteger(pr.rate) ? 0 : 1 }), v: m(fmt.money(pr.value)) })}<HypoTag /></p>
              <p className={s.resultText2}>{t('plan.proj.bad', { r: fmt.pct(pr.bad.rate / 100, { decimals: Number.isInteger(pr.bad.rate) ? 0 : 1 }), v: m(fmt.money(pr.bad.value)) })}</p>
              <div className={s.stats}>
                <div className={s.stat}><span className={s.resultLabel}>{t('plan.proj.put')}</span><span className={s.statValue}><Money>{fmt.money(pr.put)}</Money></span></div>
                <div className={s.stat}><span className={s.resultLabel}>{t(pr.growth < 0 ? 'plan.proj.growthNeg' : 'plan.proj.growth')}</span><span className={s.statValue}><Money>{fmt.money(Math.abs(pr.growth))}</Money></span></div>
              </div>
              {pr.byYear.length > 1 && (
                <p className={s.resultText2}>{pr.byYear.filter(y => y.year === 1 || y.year % 5 === 0 || y.year === pr.years).map(y => t('plan.proj.byYear', { y: y.year, v: m(fmt.money(y.value)) })).join(' · ')}</p>
              )}
            </div>
          ) : prErr ? <p className={s.error}>{t(`plan.proj.err.${prErr[1]}`)}</p> : null}
        </div>
        <p className={s.warn} role="note">{t('plan.proj.warn')}</p>
      </Fold>}
    </>
  )
}
