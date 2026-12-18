// src/pages/Investments/planificar/Planificar.jsx — pestaña Planificar (F5).
// Dos partes (rediseño del 26-nov-2026, propuesta 9 de la auditoría del flujo
// de Inversiones): Tus tramos (oportunidades) y Aportes.
//  · Tus tramos: la tabla de distancias y el reparto (../oportunidades) y, al
//    pie, la calculadora "¿Cuánto puedo perder si sale mal?" plegada, con tu
//    regla de riesgo adentro (antes era su propia sub-pestaña).
//  · Aportes: el aporte, cómo lo repartes y, al pie, "¿Cuánto podrías tener?"
//    y los planes guardados, plegados (antes Planes guardados era otra
//    sub-pestaña).
// Lo que pedía una parte vieja cae en la nueva (normPlanSub): 'calc' abre
// Tus tramos con la calculadora desplegada; 'planes', Aportes con los planes.
// La regla va en los metadatos de la cuenta (invest_risk_rule, decisión de
// Walter del 20-nov-2026), 1 % por defecto; el capital, en profiles.capital
// (core/investData.js); los planes, en los metadatos de la cuenta
// (invest_plans, con topes). En el demo todo vive en memoria
// (demo/demoInvestBook.js). Nada de esto se guarda en el dispositivo: llevan
// tickers.
// Vista esencial: "¿Cuánto puedo perder si sale mal?" en palabras, el aporte
// mensual y el reparto de tu capital disponible; stop, R, límite por posición
// y la escalera de medias móviles, solo en Vista completa. "Repartir" en
// Resumen abre Aportes con el monto (investNav.queuePlanAporte).
// Fase 3 (uiFlags.investV3, 16-dic-2026): sin sub-pestañas. Una sola vista,
// "Repartir un monto" (Aportes.jsx con `v3`): el monto, cómo se reparte y el
// interruptor "Escalonar por medias", que muestra debajo los tramos de antes
// (Oportunidades con `ext`). Al pie, plegados: Objetivos (antes en Portafolio,
// ahora guardados en la cuenta), la calculadora con la regla de riesgo,
// "¿Cuánto podrías tener?" y los planes guardados. Lo que pedía una parte
// vieja abre lo suyo (normPlanArrival). El interruptor se recuerda en el
// dispositivo (STAGGER_KEY: un 0/1, sin tickers).
// Plantilla común de Inversiones (17-dic-2026): arriba, la tarjeta morada
// compacta (PlanHero: lo que tienes para invertir, libre · efectivo).
// Tarde del 17-dic-2026 (pedido de Walter: Planificar se alargaba unos
// 2.500 px a 375 px de ancho): las secciones apiladas pasan a sub-píldoras,
// como Portafolio: Repartir · Objetivos · Riesgo · Planes (n).
//  · Repartir: "Repartir un monto", Tus tramos (tabla), "Cómo lo repartes" y
//    "¿Cuánto podrías tener?".
//  · Objetivos: Tus objetivos y Ajustes para llegar (portfolio/Targets).
//  · Riesgo: Tu regla de riesgo y "¿Cuánto puedo perder si sale mal?".
//  · Planes: los planes guardados.
// Lo que pedía cada parte vieja abre su píldora y lleva el foco a lo suyo
// (pillOf + normPlanArrival): 'oportunidades' y 'aportes' → Repartir,
// 'calc' → Riesgo (la calculadora), 'capital' → Riesgo (el capital),
// 'objetivos' → Objetivos, 'planes' → Planes. Los paneles quedan montados
// (con `hidden`): lo escrito no se pierde al cambiar de píldora. La última
// píldora se recuerda en la sesión (investNav.rememberPlanPill: el historial
// y sessionStorage, solo el nombre de la píldora, sin tickers).
import { INVEST_ORIGIN } from '../../../core/investBridge.js'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../../context/AppContext.jsx'
import { makeFmt } from '../portfolio/format.js'
import { TradeSheet } from '../portfolio/sheets.jsx'
import { usePT } from '../portfolio/text.js'
import { usePortfolioBook } from '../portfolio/usePortfolioBook.js'
import { accountFigures } from '../../../utils/investAccount.js'
import { useTargets } from '../portfolio/targetsStore.js'
import { validateCapital, validateRiskRule } from '../../../core/investData.js'
import { amount, applyPlanChange, MAX_PLANS, newPlanId, normalizePlan, tradePlanFrom } from '../../../utils/investPlan.js'
import { shows } from '../../../utils/investView.js'
import { PLAN_PILLS, rememberPlanPill, savedPlanPill, takePlanQueue, tabKeyTarget } from '../../../utils/investNav.js'
import { investV3Here } from '../../../utils/uiFlags.js'
import Targets from '../portfolio/Targets.jsx'
import { queuePortIntent } from '../portfolio/intentQueue.js'
import Calculator, { ruleDecimals } from './Calculator.jsx'
import Aportes from './Aportes.jsx'
import Plans, { planLabel } from './Plans.jsx'
import Fold from './Fold.jsx'
import PlanHero from './PlanHero.jsx'
import { usePlanT } from './dict.js'
import s from './planificar.module.css'
import { takeOppQueue } from '../oportunidades/queue.js'
import { EduNotice } from '../esencial/ViewToggle.jsx'
import BadYearCard, { StopToolsHeading } from '../risk/BadYearCard.jsx'

// Oportunidades (Inversiones v2): su propio chunk, con sus textos.
const Oportunidades = lazy(() => import('../oportunidades/Oportunidades.jsx'))

export const PLAN_SUBS = ['oportunidades', 'aportes']
export const DEFAULT_PLAN_SUB = 'oportunidades'
// Partes de antes del 26-nov-2026 → la nueva y qué sección se despliega.
export function normPlanSub(sub) {
  if (sub === 'calc') return { sub: 'oportunidades', calc: true, plans: false }
  if (sub === 'planes') return { sub: 'aportes', calc: false, plans: true }
  return { sub: PLAN_SUBS.includes(sub) ? sub : DEFAULT_PLAN_SUB, calc: false, plans: false }
}

// Fase 3: lo que pedía cada parte vieja, en la vista única. stagger: true lo
// enciende, null deja el que estaba; focus: el monto recibe el foco al llegar.
export function normPlanArrival(sub, { usd = null, focus = null } = {}) {
  const out = { pill: pillOf(sub), stagger: null, calc: false, capital: false, plans: false, targets: false, focus: false }
  if (sub === 'oportunidades') { out.stagger = true; out.focus = focus === 'split' || Number(usd) > 0 }
  else if (sub === 'aportes') out.focus = Number(usd) > 0
  else if (sub === 'calc') out.calc = true
  else if (sub === 'capital') out.capital = true
  else if (sub === 'planes') out.plans = true
  else if (sub === 'objetivos') out.targets = true
  return out
}
// Sub-píldoras de la vista única (v3) y qué píldora abre cada destino,
// incluidos los nombres de las partes de antes. null: ninguno (se queda).
export { PLAN_PILLS }
export const DEFAULT_PLAN_PILL = 'repartir'
export function pillOf(sub) {
  if (sub === 'repartir' || sub === 'oportunidades' || sub === 'aportes') return 'repartir'
  if (sub === 'riesgo' || sub === 'calc' || sub === 'capital') return 'riesgo'
  if (sub === 'objetivos' || sub === 'planes') return sub
  return null
}
// Píldora al entrar: la pedida (Resumen, Portafolio, un plan) → la de esta
// sesión (investNav.savedPlanPill) → Repartir.
export function bootPlanPill(sub, saved = null) {
  return pillOf(sub) || (PLAN_PILLS.includes(saved) ? saved : DEFAULT_PLAN_PILL)
}

export const STAGGER_KEY = 'fos_invest_plan_stagger'
export function readStagger(storage) {
  // Apagado por defecto (17-dic-2026, Walter: sin plan por defecto, no es un
  // consejo). Solo '1' (encendido a mano) lo enciende.
  try { return storage?.getItem(STAGGER_KEY) === '1' } catch { return false }
}
const localStore = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null } }

const USD = { ccy: 'USD', rate: 1, fallback: false, missing: false }

export function RuleCard({ t, fmt, rule, capital, view, demo, onSaveRule, onSaveCapital, flat = false, capRef = null }) {
  const H = flat ? 'h3' : 'h2'
  const full = shows(view, 'riskR')
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ risk: '', limit: '' })
  const [errs, setErrs] = useState({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [cap, setCap] = useState('')
  const [capErr, setCapErr] = useState(null)
  const pct = (v) => fmt.pct(v / 100, { decimals: ruleDecimals(v) })

  // Riesgo sin elegir (17-dic-2026): el campo empieza vacío, sin 1 % supuesto.
  const hasRisk = rule.risk > 0
  function start() { setF({ risk: hasRisk ? String(rule.risk) : '', limit: rule.limit != null ? String(rule.limit) : '' }); setErrs({}); setMsg(null); setOpen(true) }
  async function save(e) {
    e.preventDefault()
    const v = validateRiskRule({ risk: f.risk, limit: full ? f.limit : rule.limit })
    if (!v.ok) { setErrs(v.fields); return }
    setBusy(true)
    const r = await onSaveRule(v.value)
    setBusy(false)
    if (r.ok) { setOpen(false); setMsg(demo ? 'plan.rule.savedDemo' : 'plan.rule.saved') } else setErrs({ form: 'save' })
  }
  async function saveCap(e) {
    e.preventDefault()
    if (String(cap).trim() === '') { setCapErr('required'); return }
    const v = validateCapital(amount(cap))
    if (!v.ok) { setCapErr('invalid'); return }
    setBusy(true)
    const r = await onSaveCapital(v.value)
    setBusy(false)
    if (r.ok) { setCap(''); setCapErr(null) } else setCapErr('save')
  }

  return (
    <section className={flat ? `${s.card} ${s.inner}` : s.card} aria-labelledby="plan-rule-title">
      <div className={s.between}>
        <H id="plan-rule-title" className={s.title}>{t('plan.rule.title')}</H>
        {!open && <button type="button" className={s.link} onClick={start}>{t(hasRisk ? 'plan.rule.edit' : 'plan.rule.choose')}</button>}
      </div>
      {!open && <p className={s.lead}>{full ? t('plan.rule.lineFull', { pct: hasRisk ? pct(rule.risk) : t('plan.rule.limitNone'), limit: rule.limit != null ? pct(rule.limit) : t('plan.rule.limitNone') }) : hasRisk ? t('plan.rule.line', { pct: pct(rule.risk) }) : t('plan.rule.lineNone')}</p>}
      {open && (
        <form className={s.wrap} onSubmit={save} noValidate>
          <div className={s.grid}>
            <label className={s.field}>
              <span className={s.fieldLabel}>{t('plan.rule.risk')}</span>
              <input className={s.input} value={f.risk} onChange={e => { setF({ ...f, risk: e.target.value }); setErrs({}) }} inputMode="decimal" autoComplete="off" placeholder={t('plan.rule.riskPh')} aria-invalid={!!errs.risk || undefined} aria-describedby="plan-rule-risk-help" />
              <span id="plan-rule-risk-help" className={s.help}>{t('plan.rule.riskHelp')}</span>
              {errs.risk && <span className={s.error}>{t(`plan.rule.err.${errs.risk}`)}</span>}
            </label>
            {full && (
              <label className={s.field}>
                <span className={s.fieldLabel}>{t('plan.rule.limit')}</span>
                <input className={s.input} value={f.limit} onChange={e => { setF({ ...f, limit: e.target.value }); setErrs({}) }} inputMode="decimal" autoComplete="off" placeholder={t('plan.rule.limitPh')} aria-invalid={!!errs.limit || undefined} aria-describedby="plan-rule-limit-help" />
                <span id="plan-rule-limit-help" className={s.help}>{t('plan.rule.limitHelp')}</span>
                {errs.limit && <span className={s.error}>{t(`plan.rule.err.${errs.limit}`)}</span>}
              </label>
            )}
          </div>
          {errs.form && <p className={s.error} role="alert">{t('plan.rule.err.save')}</p>}
          <p className={s.note}>{t('plan.rule.where')}</p>
          <div className={s.row}>
            <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={busy}>{t('plan.rule.save')}</button>
            <button type="button" className={s.btn} onClick={() => setOpen(false)}>{t('plan.rule.cancel')}</button>
          </div>
        </form>
      )}
      {msg && !open && <p className={s.ok} role="status">{t(msg)}</p>}

      {capital > 0 ? (
        <p className={s.note}>{t('plan.cap.line', { v: fmt.money(capital) })}</p>
      ) : (
        <form className={s.addRow} onSubmit={saveCap} noValidate>
          <p className={s.note} style={{ gridColumn: '1 / -1' }}>{t('plan.cap.none')}</p>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.cap.label')}</span>
            <input ref={capRef} className={s.input} value={cap} onChange={e => { setCap(e.target.value); setCapErr(null) }} inputMode="decimal" autoComplete="off" aria-invalid={!!capErr || undefined} />
          </label>
          <span />
          <button type="submit" className={s.btn} disabled={busy}>{t('plan.cap.save')}</button>
          {capErr && <p className={s.error} role="alert" style={{ gridColumn: '1 / -1' }}>{t(`plan.cap.err.${capErr}`)}</p>}
        </form>
      )}
    </section>
  )
}

export default function Planificar({ demo = false, view, onTab, onOpen }) {
  const { t, ready } = usePlanT()
  const { t: tp } = usePT()
  const app = useApp() || {}
  const settings = app.settings || {}
  const showToast = app.showToast
  const toast = useCallback((msg, type = 'ok', action = null) => showToast?.(msg, type, action), [showToast])
  const pb = usePortfolioBook({ demo })
  // "Para invertir": la cifra común (utils/investAccount.js), la misma de Resumen.
  const planOpsOk = pb.opsState === 'ready'
  const figures = useMemo(() => (pb.phase === 'ready' || pb.phase === 'refreshing'
    ? accountFigures({ holdings: pb.holdings, quotes: pb.market.quotes, rates: pb.rates.rates, ops: planOpsOk ? pb.ops : null, opsMissing: !planOpsOk })
    : null), [pb.phase, pb.holdings, pb.market.quotes, pb.rates.rates, pb.ops, planOpsOk])
  const fmt = useMemo(() => makeFmt({ disp: USD, currency: settings.currency, language: settings.language }), [settings.currency, settings.language])
  // Lo pedido desde Resumen: Oportunidades (queue.js) o Aportes (investNav).
  const [arrival] = useState(() => { const o = takeOppQueue(); const a = takePlanQueue(); return o || a })
  const [v3] = useState(investV3Here)
  const [boot] = useState(() => normPlanSub(arrival?.sub))
  const [arr] = useState(() => normPlanArrival(arrival?.sub, arrival || {}))
  const [sub, setSub] = useState(boot.sub)
  const [calcOpen, setCalcOpen] = useState(v3 ? arr.calc : boot.calc)
  const [plansOpen, setPlansOpen] = useState(v3 ? arr.plans : boot.plans)
  const [pill, setPillState] = useState(() => bootPlanPill(arrival?.sub, savedPlanPill()))
  const setPill = useCallback((p) => { setPillState(p); rememberPlanPill(p) }, [])
  const pillRefs = useRef({})
  const panels = useRef({})
  const capRef = useRef(null)
  const [stagger, setStaggerState] = useState(() => arr.stagger ?? readStagger(localStore()))
  const setStagger = useCallback((on) => {
    setStaggerState(on)
    try { localStore()?.setItem(STAGGER_KEY, on ? '1' : '0') } catch { /* modo privado: vale en esta visita */ }
  }, [])
  const [targets, setTargets] = useTargets()
  const refs = useRef({})
  const calcHead = useRef(null)
  const plansHead = useRef(null)
  const [rule, setRule] = useState(pb.rule)
  const ruleTouched = useRef(false)
  const [plans, setPlans] = useState({ phase: 'loading', list: [] })
  const [editing, setEditing] = useState(null) // { id, k, label, name, ts }
  const [calcSeed, setCalcSeed] = useState(null)
  const [apSeed, setApSeed] = useState(null)
  const [trade, setTrade] = useState(null)

  // La regla llega con el perfil; si la persona ya la cambió aquí, manda la suya.
  useEffect(() => { if (!ruleTouched.current) setRule(pb.rule) }, [pb.rule])

  const store = pb.store
  const plansSeq = useRef(0)
  // Devuelve cómo cancelarla (al desmontar). Solo cuenta la última carga.
  const loadPlans = useCallback(() => {
    const my = ++plansSeq.current
    let alive = true
    setPlans(p => (p.phase === 'ready' ? p : { phase: 'loading', list: [] }))
    Promise.resolve(store.getPlans ? store.getPlans() : { ok: true, data: [] }).then(r => {
      if (alive && my === plansSeq.current) setPlans({ phase: r.ok ? 'ready' : 'error', list: r.ok ? r.data : [] })
    })
    return () => { alive = false }
  }, [store])
  useEffect(() => loadPlans(), [loadPlans])

  const saveRule = useCallback(async (value) => {
    const r = store.setRiskRule ? await store.setRiskRule(value) : { ok: false }
    if (r.ok) { ruleTouched.current = true; setRule(r.data) }
    return r
  }, [store])
  const saveCapital = useCallback(async (usd) => {
    const r = await pb.setCapital(usd)
    if (r.ok) toast(t('plan.cap.saved'))
    return r
  }, [pb, toast, t])

  // Aplica un cambio puntual (upsert/remove/restore) y lo guarda en la cuenta;
  // devuelve true si quedó guardado. El store lo aplica sobre la lista fresca
  // de la cuenta (updatePlans), no sobre la que se cargó al abrir. Si la lista
  // no se pudo cargar, no se guarda: se perderían los planes que ya están.
  const persist = useCallback(async (change) => {
    if (plans.phase !== 'ready') {
      toast(t('plan.pl.err.notLoaded'), 'error', { label: t('plan.retry'), onAction: loadPlans })
      return false
    }
    let r
    if (store.updatePlans) r = await store.updatePlans(change)
    else {
      const next = applyPlanChange(plans.list, change)
      r = next.ok ? await store.savePlans(next.list) : { ok: false, error: next.error }
    }
    if (!r.ok) {
      const key = r.error === 'plans_full' || r.error === 'plans_too_big' ? `plan.pl.err.${r.error}` : 'plan.pl.err.save'
      toast(t(key, { n: MAX_PLANS }), 'error')
      return false
    }
    setPlans({ phase: 'ready', list: r.data })
    return true
  }, [store, toast, t, plans, loadPlans])

  async function savePlan(build, okKey, okVars, { asNew = false } = {}) {
    const keep = editing && !asNew ? editing : null
    const plan = build(keep)
    if (!plan) { toast(t('plan.pl.err.save'), 'error'); return }
    if (await persist({ op: 'upsert', plan })) {
      setEditing({ id: plan.id, k: plan.k, name: plan.name, ts: plan.ts, label: planLabel(plan, t, fmt) })
      toast(keep ? t('plan.pl.updated') : t(okKey, okVars))
    }
  }
  const saveTradePlan = (input, sized, opts) => savePlan((keep) => tradePlanFrom({ ...input, name: keep?.name || '' }, sized, { id: keep?.id, now: Date.now() }), 'plan.calc.planSaved', { t: input.ticker }, opts)
  const saveAportePlan = (input, opts) => savePlan((keep) => normalizePlan({ ...input, id: keep?.id || newPlanId(), k: 'aporte', ts: Date.now(), name: keep?.name || '' }), 'plan.ap.planSaved', {}, opts)

  function openPlan(p) {
    setEditing({ id: p.id, k: p.k, name: p.name, ts: p.ts, label: planLabel(p, t, fmt) })
    if (p.k === 'trade') { setCalcSeed({ ...p }); go('calc') } else { setApSeed({ ...p }); go('aportes', { top: true }) }
  }
  async function renamePlan(p, name) {
    const ok = await persist({ op: 'upsert', plan: { ...p, name: String(name || '').trim() } })
    if (ok && editing?.id === p.id) setEditing(e => ({ ...e, name, label: planLabel({ ...p, name }, t, fmt) }))
    return ok
  }
  async function deletePlan(p) {
    const index = plans.list.findIndex(x => x.id === p.id)
    if (index < 0) return
    if (!(await persist({ op: 'remove', id: p.id }))) return
    if (editing?.id === p.id) setEditing(null)
    toast(t('plan.pl.deleted'), 'ok', {
      label: t('plan.pl.undo'),
      onAction: () => persist({ op: 'restore', plan: p, index }),
    })
  }

  // Vista única: abre la píldora pedida y lleva el foco a lo suyo.
  function focusTarget(n, p, { top = false } = {}) {
    if (n.capital) return capRef.current || panels.current.riesgo
    if (n.calc) return calcHead.current
    if (p === 'objetivos' || p === 'planes' || p === 'riesgo') return panels.current[p]
    return top || n.pill === 'repartir' ? refs.current.v3 : null
  }
  function goV3(next, { top = false } = {}) {
    const n = normPlanArrival(next)
    if (n.stagger) setStagger(true)
    const p = n.pill || pill
    setPill(p)
    const run = () => {
      const el = focusTarget(n, p, { top })
      el?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
      el?.focus?.({ preventScroll: true })
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run)
  }
  function onPillKey(e) {
    const next = tabKeyTarget(e.key, pill, PLAN_PILLS)
    if (!next) return
    e.preventDefault()
    setPill(next)
    pillRefs.current[next]?.focus()
  }
  // go('calc') y go('planes') siguen valiendo: abren la sección en su parte.
  function go(next, { top = false } = {}) {
    if (v3) { goV3(next, { top }); return }
    const n = normPlanSub(next)
    setSub(n.sub)
    if (n.calc) setCalcOpen(true)
    if (n.plans) setPlansOpen(true)
    const target = n.calc ? calcHead : n.plans ? plansHead : null
    const run = () => {
      const el = target?.current || refs.current[n.sub]
      if (target?.current || top) el?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
      el?.focus?.({ preventScroll: !!(target?.current || top) })
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run)
  }
  function onSubKey(e) {
    const i = PLAN_SUBS.indexOf(sub)
    const next = e.key === 'ArrowRight' ? PLAN_SUBS[(i + 1) % PLAN_SUBS.length]
      : e.key === 'ArrowLeft' ? PLAN_SUBS[(i - 1 + PLAN_SUBS.length) % PLAN_SUBS.length]
        : e.key === 'Home' ? PLAN_SUBS[0] : e.key === 'End' ? PLAN_SUBS[PLAN_SUBS.length - 1] : null
    if (!next) return
    e.preventDefault()
    go(next)
  }
  function changeSub(raw) {
    const next = normPlanSub(raw).sub
    // Cambiar de parte a mano deja de editar el plan abierto si es de otro tipo.
    if (editing && ((next === 'oportunidades' && editing.k !== 'trade') || (next === 'aportes' && editing.k !== 'aporte'))) setEditing(null)
    setSub(next)
  }

  const loaded = ready && pb.phase !== 'loading' && pb.phase !== 'error'
  // Riesgo › concentración por sector: los mismos fundamentales que Portafolio
  // › Por sector, pedidos solo al abrir la píldora (mientras, el mapa fijo).
  const loadFundamentals = pb.loadFundamentals
  useEffect(() => { if (v3 && pill === 'riesgo' && pb.phase === 'ready' && loadFundamentals) loadFundamentals() }, [v3, pill, pb.phase, loadFundamentals])
  const arrivedScroll = useRef(false)
  useEffect(() => {
    if (!v3 || !loaded || arrivedScroll.current) return
    arrivedScroll.current = true
    const p = !arr.focus && arr.pill !== 'repartir' ? arr.pill : null
    const el = !p ? null : arr.capital ? (capRef.current || panels.current.riesgo) : arr.calc ? calcHead.current : panels.current[p]
    if (el) { el.scrollIntoView?.({ block: 'start' }); el.focus?.({ preventScroll: true }) }
  }, [v3, loaded, arr])

  async function recordTrade(form) {
    const r = await pb.recordTrade(form)
    if (!r.ok) return r
    setTrade(null)
    const tk = r.op.ticker
    if (r.effectFailed) toast(tp('pf.toast.effectFailed', { t: tk }), 'error')
    else if (r.effect.kind === 'create') toast(tp('pf.toast.created', { t: tk }))
    else if (r.effect.kind === 'lots') toast(tp('pf.toast.lots', { t: tk, n: r.effect.count }), 'error')
    else toast(tp('pf.toast.opSaved'))
    return r
  }

  if (!ready || pb.phase === 'loading') return <p className={s.note} role="status">{t('plan.loading')}</p>
  if (pb.phase === 'error') {
    return (
      <div className={s.card} role="alert">
        <p className={s.lead}>{t('plan.error')}</p>
        <div className={s.row}><button type="button" className={s.btn} onClick={pb.reload}>{t('plan.retry')}</button></div>
      </div>
    )
  }

  const knownTickers = [...new Set(pb.holdings.map(h => h.t))]
  const common = { pb, fmt, t, view, demo }
  const stopEditing = (k) => editing?.k === k && (
    <div className={s.row}><button type="button" className={s.link} onClick={() => setEditing(null)}>{t('plan.pl.stopEditing')}</button></div>
  )
  const full = shows(view, 'riskR')
  const sourcesFoot = (
    <p className={s.sourcesFoot}>
      <a href={`${INVEST_ORIGIN}/datos-y-licencias.html`} target="_blank" rel="noopener noreferrer" className={s.link}>{t('plan.sources')}</a>
    </p>
  )
  const tradeSheet = (
    <TradeSheet open={!!trade} onClose={() => setTrade(null)} prefill={trade} onSave={recordTrade}
      tickers={knownTickers} knownTickers={knownTickers} hasDeposits={pb.ops.some(o => o.type === 'deposit')} />
  )

  if (v3) {
    const arriveUsd = arrival?.usd > 0 ? arrival.usd : null
    const tgActions = { addPosition: () => { queuePortIntent('add'); onTab?.('portafolio') } }
    const pillLabel = (k) => (k === 'objetivos' ? t('plan.tg.title')
      : k === 'planes' ? (plans.phase === 'ready' ? t('plan.pill.planesN', { n: plans.list.length }) : t('plan.pill.planes'))
        : t(`plan.pill.${k}`))
    const panel = (k, children) => (
      <div role="tabpanel" id={`plan-panel-${k}`} aria-labelledby={`plan-tab-${k}`} hidden={pill !== k} tabIndex={-1}
        ref={el => { panels.current[k] = el }} className={`${s.wrap} ${s.panel}`}>
        {children}
      </div>
    )
    return (
      <div className={s.wrap}>
        <PlanHero pb={pb} fmt={fmt} t={t} figures={figures} onSetCapital={() => go('capital')} />
        <div role="tablist" aria-label={t('plan.subLabel')} className={s.subtabs} data-plan-pills="">
          {PLAN_PILLS.map(k => (
            <button key={k} ref={el => { pillRefs.current[k] = el }} type="button" role="tab" id={`plan-tab-${k}`}
              aria-selected={pill === k} aria-controls={`plan-panel-${k}`} tabIndex={pill === k ? 0 : -1}
              className={s.subtab} onClick={() => setPill(k)} onKeyDown={onPillKey}>
              {pillLabel(k)}
            </button>
          ))}
        </div>
        {demo && <p className={s.sampleShort} role="note">{t('plan.sample')}</p>}

        {panel('repartir', (
          // Destino de "Repartir" (Resumen) y de abrir un plan de aporte.
          <div ref={el => { refs.current.v3 = el }} tabIndex={-1} className={s.wrap} role="group" aria-labelledby="plan-ap-title">
            {stopEditing('aporte')}
            <Aportes {...common} capital={pb.capital} targets={targets} seed={apSeed} editing={editing?.k === 'aporte' ? editing : null}
              onSavePlan={saveAportePlan} onDeposit={(prefill) => setTrade(prefill)} onTab={onTab} arriveUsd={arriveUsd} arriveFree={arrival?.sub === 'oportunidades'} arriveCash={arrival?.from === 'cash'}
              v3 stagger={stagger} onStagger={setStagger} focusAmount={arr.focus} onGoTargets={() => go('objetivos')} onAddPosition={tgActions.addPosition}
              renderStagger={({ amount, alloc }) => (
                <Suspense fallback={<p className={s.note} role="status">{t('plan.loading')}</p>}>
                  <Oportunidades pb={pb} fmt={fmt} demo={demo} capital={pb.capital} targets={targets} onTab={onTab} onOpen={onOpen}
                    ext={{ amount, alloc }} />
                </Suspense>
              )} />
          </div>
        ))}
        {panel('objetivos', (
          <Targets pb={pb} fmt={fmt} t={tp} actions={tgActions} targets={targets} setTargets={setTargets} demo={demo} />
        ))}
        {panel('riesgo', (
          <>
            {/* Primero, el riesgo en dinero y en palabras (benchmark 18-dic-2026,
                Fase 1.7); la regla y la calculadora con stop siguen debajo.
                La cifra es "unos": sin decimales, en la moneda de la pantalla. */}
            <BadYearCard rows={pb.positions?.rows || []} cashUsd={figures?.cashUsd || 0} money={(v) => fmt.money(v).replace(/[.,]\d{2}$/, '')}
              fundamentals={pb.funds?.data} sectorName={(k) => tp(`pf.sector.${k}`)} id="plan-bad-year" />
            {(pb.positions?.rows || []).length > 0 && <StopToolsHeading />}
            <RuleCard t={t} fmt={fmt} rule={rule} capital={pb.capital} view={view} demo={demo} onSaveRule={saveRule} onSaveCapital={saveCapital} capRef={capRef} />
            {stopEditing('trade')}
            {/* Destino de "Calcular" y de abrir un plan de compra. */}
            <div ref={calcHead} tabIndex={-1} className={s.anchor}>
              <Calculator {...common} rule={rule} capital={pb.capital} seed={calcSeed} editing={editing?.k === 'trade' ? editing : null}
                onSavePlan={saveTradePlan} onAddToPortfolio={(prefill) => setTrade(prefill)} />
            </div>
          </>
        ))}
        {panel('planes', (
          <Plans plans={plans} fmt={fmt} t={t} demo={demo} rates={pb.rates.rates} v3
            onOpen={openPlan} onRename={renamePlan} onDelete={deletePlan} onGoCalc={() => go('calc')} onRetry={loadPlans} />
        ))}
        {/* Aviso legal una vez por pestaña: Repartir, Objetivos y Riesgo traen
            el suyo; Planes, el educativo (antes iba en el pie del hub). */}
        {pill === 'planes' && <EduNotice />}
        {sourcesFoot}
        {tradeSheet}
      </div>
    )
  }

  return (
    <div className={s.wrap}>
      {demo && <p className={s.sample}>{t('plan.sample')}</p>}
      <div role="tablist" aria-label={t('plan.subLabel')} className={s.subtabs}>
        {PLAN_SUBS.map(k => (
          <button key={k} ref={el => { refs.current[k] = el }} type="button" role="tab" id={`plan-sub-${k}`}
            aria-selected={sub === k} aria-controls={`plan-panel-${k}`} tabIndex={sub === k ? 0 : -1}
            className={s.subtab} onClick={() => changeSub(k)} onKeyDown={onSubKey}>
            {t(`plan.sub.${k}`)}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`plan-panel-${sub}`} aria-labelledby={`plan-sub-${sub}`} className={s.wrap}>
        {sub === 'oportunidades' && (
          <>
            <Suspense fallback={<p className={s.note} role="status">{t('plan.loading')}</p>}>
              <Oportunidades pb={pb} fmt={fmt} demo={demo} capital={pb.capital} targets={targets} arriveUsd={arrival?.sub === 'oportunidades' ? arrival.usd : null}
                focus={arrival?.sub === 'oportunidades' ? arrival.focus : null} onTab={onTab} onOpen={onOpen} onDeposit={(prefill) => setTrade(prefill)} />
            </Suspense>
            <Fold id="plan-calc" title={t(full ? 'plan.calc.titleFull' : 'plan.calc.title')} open={calcOpen} onToggle={() => setCalcOpen(o => !o)} headRef={calcHead}>
              <RuleCard t={t} fmt={fmt} rule={rule} capital={pb.capital} view={view} demo={demo} onSaveRule={saveRule} onSaveCapital={saveCapital} flat />
              {stopEditing('trade')}
              <Calculator {...common} rule={rule} capital={pb.capital} seed={calcSeed} editing={editing?.k === 'trade' ? editing : null}
                onSavePlan={saveTradePlan} onAddToPortfolio={(prefill) => setTrade(prefill)} embedded />
            </Fold>
          </>
        )}
        {sub === 'aportes' && (
          <>
            {stopEditing('aporte')}
            <Aportes {...common} capital={pb.capital} targets={targets} seed={apSeed} editing={editing?.k === 'aporte' ? editing : null}
              onSavePlan={saveAportePlan} onDeposit={(prefill) => setTrade(prefill)} onTab={onTab} onGoOpp={() => go('oportunidades')} arriveUsd={arrival?.sub === 'aportes' ? arrival.usd || null : null} arriveCash={arrival?.from === 'cash'} />
            <Fold id="plan-pl" title={t('plan.pl.title')} count={plans.phase === 'ready' ? plans.list.length : null} open={plansOpen} onToggle={() => setPlansOpen(o => !o)} headRef={plansHead}>
              <Plans plans={plans} fmt={fmt} t={t} demo={demo} rates={pb.rates.rates} embedded
                onOpen={openPlan} onRename={renamePlan} onDelete={deletePlan} onGoCalc={() => go('calc')} onRetry={loadPlans} />
            </Fold>
          </>
        )}
      </div>

      {/* Pie: fuentes y licencias, como en Resumen, Portafolio y Mercado. */}
      <p className={s.sourcesFoot}>
        <a href={`${INVEST_ORIGIN}/datos-y-licencias.html`} target="_blank" rel="noopener noreferrer" className={s.link}>{t('plan.sources')}</a>
      </p>

      <TradeSheet open={!!trade} onClose={() => setTrade(null)} prefill={trade} onSave={recordTrade}
        tickers={knownTickers} knownTickers={knownTickers} hasDeposits={pb.ops.some(o => o.type === 'deposit')} />
    </div>
  )
}
