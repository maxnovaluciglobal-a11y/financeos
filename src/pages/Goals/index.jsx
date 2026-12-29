// src/pages/Goals/index.jsx — v1.7 (R9: bolsas fijas, alta corta en hoja, aporte en hoja)
// Poda P2 (30-oct-2026): la meta de una bolsa fija ya no se repite como tarjeta
// en la lista; la tarjeta completa (editar, borrar, aportar, ajuste del fondo)
// se abre en una hoja desde la bolsa.
import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { KPI, Card, CardHeader, FormGroup, FormRow, Btn, Alert, PageHeader, EmptyState, EmptyChoices, EmptyChoice } from '../../components/ui/index.jsx'
import { monthsAheadFirstDay } from '../../utils/monthMath.js'
import { Flag, Pencil } from 'lucide-react'
import { interpolateParts } from '../../i18n/translate.js'
import { fmtMoney as fmtMoneyRaw, fmtPct, currentMonth, localMonthStr, localDateStr, prioLabel, currencySymbol, monthYearLabel, fmtPctPoints } from '../../utils/index.js'
import config from '../../config.js'
import { logRejection } from '../../utils/errorLog.js'
import { fixedBuckets, draftFromTemplate, buildGoal, applyContribution, toFullFormDate, isEmergencyGoal as isEmergencyFlagged, isGeneralGoal, availableMessageKey } from './goalFlow.js'
import { FixedBuckets, TemplateGrid, GoalFlowSheet, ContributionSheet, InvestOverlapNote, GOAL_ICONS } from './GoalSheets.jsx'
import { listedGoals } from './goalList.js'
import Sheet from '../../components/ui/Sheet.jsx'
import { GoalStage, BackgroundSheet } from './hero/GoalHero.jsx'
import { GoalHeroStringsGate } from './hero/strings.js'
import { monthGoalStatuses } from './goalStatus.js'
import { generateGoalSuggestions, totalMonthlyContribution } from '../../utils/goalSuggestions.js'
import { projectEndOfMonth } from '../../utils/projection.js'
import { monthLeft } from '../../utils/monthLeft.js'
import { monthPlan } from '../../utils/recurring.js'
import { isEmergencyGoalName } from '../../utils/emergencyGoal.js'
import Money, { useMoney } from '../../components/Money.jsx'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import { useInvestPortfolio } from '../../hooks/useInvestPortfolio.js'
import { portfolioInNetWorth } from '../../utils/investNetWorth.js'
import { EMERGENCY, emergencyTargetMonths } from '../../core/finance/policy.js'
import { emergencyMonthlyBase } from '../../core/finance/emergency.js'
import { takeGoalDraft } from '../../utils/goalDraft.js'

export default function Goals() {
  return <GoalHeroStringsGate><GoalsScreen /></GoalHeroStringsGate>
}

function GoalsScreen() {
  const { goals, addGoal, delGoal, updateGoal, incomes: _incAll, expenses: _expAll, setAsides, addSetAside, delSetAside, settings, deleteWithUndo, showToast, recurring } = useApp()
  const { t, lang } = useT()
  const incomes = (_incAll || []).filter(r => !r?.inv)   // "disponible para ahorrar" personal: excluye inversión
  const expenses = (_expAll || []).filter(r => !r?.inv)
  const [show, setShow]               = useState(false)
  const [f, setF]                     = useState({ name:'', target:'', saved:'', targetDate:'', priority:'Media', color:'#3C2282' })
  const [err, setErr]                 = useState('')
  const [flow, setFlow]               = useState(null)   // alta corta (R9): { step, draft }
  const [contribGoal, setContribGoal] = useState(null)   // aporte en hoja (R9)
  // Deshacer el alta: addGoal no devuelve el id, así que se busca por createdAt
  // en la lista vigente cuando se toca "Deshacer" (segundos después).
  const goalsRef = useRef(goals)
  useEffect(() => { goalsRef.current = goals }, [goals])
  const [showSuggest, setShowSuggest] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [editingId, setEditingId]     = useState(null)
  const [editForm, setEditForm]       = useState({})

  const sym              = currencySymbol(settings.currency, settings.language)
  // Ocultar montos (T13): fmtMoney enmascara cuando settings.hideAmounts está activo.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))
  const activeMonth      = settings.activeMonth || currentMonth()
  // I-17: si el portafolio suma al patrimonio, el "Ahorrado" que ya está
  // invertido se contaría dos veces. Hasta las metas vinculadas (F9), se avisa
  // al editar la meta, al crearla y al apartar.
  const { inv } = useInvestPortfolio()
  const investOverlap = portfolioInNetWorth(inv)

  // "Te queda este mes": la misma cuenta que el Inicio (utils/monthLeft.js, F-1).
  // Antes Metas sumaba por su cuenta ("Disponible este mes para ahorrar", I-16).
  // UX-N2: también descuenta los gastos fijos que faltan; el plan se arma igual
  // que en el Inicio (useHomeData), con las listas completas.
  const todayIso = localDateStr()
  const plan = useMemo(() => monthPlan(Array.isArray(recurring) ? recurring : [], activeMonth, { incomes: _incAll || [], expenses: _expAll || [], today: todayIso }),
    [recurring, activeMonth, _incAll, _expAll, todayIso])
  const month = useMemo(() => monthLeft({ incomes, expenses, setAsides, month: activeMonth, plan, today: todayIso }), [incomes, expenses, setAsides, activeMonth, plan, todayIso])
  const ingresoNetoGoals = month.income
  const gastoMensualGoals = month.spent
  const leftThisMonth = month.left

  // Base para la recomendación del fondo de emergencia. Misma base que el Coach y el IQ Score (core/finance/emergency.js).
  const emergencyBase = useMemo(() => {
    const { projExp } = projectEndOfMonth({ incomes, expenses, activeMonth })
    const base = emergencyMonthlyBase({ expenses, activeMonth, fallback: projExp })
    return base > 0 ? base : (gastoMensualGoals > 0 ? gastoMensualGoals : ingresoNetoGoals)
  }, [incomes, expenses, activeMonth, gastoMensualGoals, ingresoNetoGoals])
  const isEmergencyGoal = (g) => isEmergencyGoalName(g.name)
  const buckets = useMemo(() => fixedBuckets(goals, { emergencyBase }), [goals, emergencyBase])
  // Poda P2: la lista no repite las metas de las bolsas; su tarjeta va en una hoja.
  const listGoals = useMemo(() => listedGoals(goals, buckets), [goals, buckets])
  const [bucketGoalId, setBucketGoalId] = useState(null)
  const bucketGoal = bucketGoalId != null ? goals.find(g => g.id === bucketGoalId) || null : null
  // Fondo de la meta (horizonte o color): campo opcional, como el ícono.
  const [bgGoal, setBgGoal] = useState(null)
  const closeBg = useCallback(() => setBgGoal(null), [])
  function pickBackground(goal, bg) {
    setBgGoal(null)
    updateGoal({ ...goal, bg }).catch(logRejection('Goals:background'))
  }
  const closeBucketGoal = useCallback(() => { setBucketGoalId(null); setEditingId(null); setEditForm({}) }, [])

  const totalTarget = useMemo(() => goals.reduce((s,g) => s+g.target, 0), [goals])
  const totalSaved  = useMemo(() => goals.reduce((s,g) => s+g.saved, 0), [goals])
  // Estado por ritmo, no por porcentaje (UI-Q5): "A tiempo" / "Atrasada".
  // El ritmo suma de vuelta lo ya apartado a metas (paceBudget): aportar no
  // puede volver "Atrasada" una meta. La caja "Te queda" sigue en month.left.
  // D-07: la misma función que Modo Profesional, Diagnóstico y el IQ Score.
  const statuses = useMemo(() => monthGoalStatuses({ goals, incomes, expenses, setAsides, plan, activeMonth, today: todayIso }).statuses,
    [goals, incomes, expenses, setAsides, plan, activeMonth, todayIso])

  function openSuggestions() {
    // Gasto mensual = promedio (emergencyBase), no lo registrado a mitad de mes:
    // la misma base que la tarjeta de ajuste y la primera meta.
    setSuggestions(generateGoalSuggestions({ ingresoNeto:ingresoNetoGoals, gastoMensual:emergencyBase, existingGoals:goals, emergencyMonths: emergencyTargetMonths(settings) }, t))
    setShowSuggest(true)
  }

  async function createSuggestedGoals() {
    for (const s of suggestions.filter(s => s.selected && !s.alreadyExists)) {
      const targetDate = monthsAheadFirstDay(new Date(), s.monthsToGoal || 12)
      await addGoal({ name:s.name, target:s.target, saved:0, targetDate:localMonthStr(targetDate), priority:s.goalPriority, color:s.color })
    }
    setShowSuggest(false); setSuggestions([])
  }

  async function saveEdit(goal) {
    if (!editForm.name?.trim() || !editForm.target || Number(editForm.target) <= 0) return
    await updateGoal({ ...goal, name:editForm.name.trim(), target:Number(editForm.target), targetDate:editForm.targetDate||'', priority:editForm.priority||'Media' })
    setEditingId(null); setEditForm({})
  }

  async function submit() {
    if (!f.name.trim() || !f.target || Number(f.target) <= 0) { setErr(t('goals.err.required')); return }
    setErr('')
    await addGoal({ ...f, target:Number(f.target), saved:Number(f.saved)||0 })
    setF({ name:'', target:'', saved:'', targetDate:'', priority:'Media', color:'#3C2282' })
    setShow(false)
  }

  // ── R9: alta corta, bolsas fijas y aporte (patrones rial #40–#44) ─────────
  const fmtPlain = (n) => fmtMoney(n, sym)
  function openFlow(step = 0, draft = {}) { setFlow({ step, draft }) }
  // Meta pedida desde otra pantalla ("Todavía no invierto" en Inversiones,
  // utils/goalDraft.js): el alta corta abre en el monto, con el nombre escrito.
  useEffect(() => {
    const d = takeGoalDraft()
    if (d) setFlow({ step: 1, draft: { name: d.name, target: '', targetDate: '', priority: 'Media', icon: 'custom' } })
  }, [])
  // Estables: useDialogA11y re-corre (y mueve el foco) si cambia onClose.
  const closeFlow = useCallback(() => setFlow(null), [])
  const closeContrib = useCallback(() => setContribGoal(null), [])
  function pickTemplate(id) { setFlow({ step: 1, draft: draftFromTemplate(id, t, { emergencyBase }) }) }

  async function createGoal(draft) {
    const goal = buildGoal(draft)
    try { await addGoal(goal) } catch { return }   // addGoal ya avisó el error
    setFlow(null)
    showToast(t('goals.r9.toast.created', { name: goal.name }), 'ok', {
      label: t('common.undo'),
      onAction: () => {
        const g = (goalsRef.current || []).find(x => x.createdAt === goal.createdAt && x.name === goal.name)
        if (g) delGoal(g.id).catch(logRejection('Goals:undoCreate'))
      },
    })
  }

  // Bolsa fija: si existe, aporte (o ir a la tarjeta si ya está completa); si
  // no, el fondo de emergencia con monto calculable se crea de un toque y lo
  // demás abre el alta corta en el paso del monto.
  // Completa: abre su tarjeta en la hoja (antes se iba a la tarjeta de la lista).
  function onBucket(b) {
    if (b.goal) {
      if (b.goal.target > 0 && b.goal.saved >= b.goal.target) { setBucketGoalId(b.goal.id); return }
      setContribGoal(b.goal); return
    }
    const draft = draftFromTemplate(b.id, t, { emergencyBase })
    if (b.id === 'emergency' && b.suggested) { createGoal(draft); return }
    openFlow(1, draft)
  }

  // "Más opciones": el formulario completo de siempre, con lo ya escrito.
  function openFullForm(draft = {}) {
    setFlow(null); setErr('')
    setF({ name: draft.name || '', target: draft.target ? String(draft.target) : '', saved: '', targetDate: toFullFormDate(draft.targetDate), priority: draft.priority || 'Media', color: '#3C2282', ...(draft.icon ? { icon: draft.icon } : {}), ...(draft.kind ? { kind: draft.kind } : {}) })
    setShow(true)
    setTimeout(() => {
      const el = document.getElementById(draft.name ? (draft.target ? 'goal-new-submit' : 'goal-new-target') : 'goal-new-name')
      el?.scrollIntoView?.({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      el?.focus?.({ preventScroll: true })
    }, 0)
  }
  function openSuggestFromFlow() { setFlow(null); openSuggestions() }

  // "Agregar ahorro" es Apartar a esta meta (F-1): suma al Ahorrado y sale de
  // "Te queda" con el mismo registro que la hoja "+" (utils/setAside.js).
  async function confirmContribution(amount, method) {
    const prev = contribGoal
    const r = applyContribution(prev, amount, { method, date: localDateStr() })
    if (!r) return
    let rec = null
    try {
      if (addSetAside) rec = await addSetAside({ amount: r.added, date: localDateStr(), dest: 'goal', goalId: prev.id, description: prev.name, method })
      else await updateGoal(r.goal)
    } catch { return }
    // addSetAside da null si no guardó nada (monto que redondea a 0, meta que
    // ya no está): ni se cierra la hoja ni se dice "Agregado".
    if (addSetAside && !rec) { showToast(t('qa.setAside.noRoom'), 'error'); return }
    setContribGoal(null)
    const msg = r.done
      ? t('goals.r9.toast.addedDone', { v: fmtPlain(r.added) })
      : t('goals.r9.toast.added', { v: fmtPlain(r.added), r: fmtPlain(r.remaining) })
    const undo = rec?.id && delSetAside
      ? () => { Promise.resolve(delSetAside(rec.id)).catch(logRejection('Goals:undoContribution')) }
      : () => { Promise.resolve(updateGoal(prev)).catch(logRejection('Goals:undoContribution')) }
    showToast(msg, 'ok', { label: t('common.undo'), onAction: undo })
  }

  // Un solo primario Latón por pantalla (sistema-visual, regla 4; V2): "+ Nueva
  // meta" lo es mientras no haya un panel abierto con su propio primario (alta,
  // sugerencias, edición o aporte); ahí pasa a secundario. `data-screen-primary`
  // avisa al demo que esta pantalla ya tiene primario: sus CTA pasan a
  // secundarios (globals.css).
  const panelOpen = show || showSuggest || editingId != null
  const goalIcon = (g) => GOAL_ICONS[g.icon] || (isEmergencyFlagged(g) ? GOAL_ICONS.emergency : isGeneralGoal(g) ? GOAL_ICONS.general : null)

  // Detalle de una meta, en su hoja (el aporte y el borrado la cierran primero).
  function renderGoalCard(g) {
    const p    = g.target > 0 ? Math.min(g.saved/g.target, 1) : 0
    const done = g.saved >= g.target
    // Progreso en Navy (marca); verde solo al cumplirla. El porcentaje ya
    // no se pinta de rojo: el estado lo dice el ritmo, con ícono y palabra.
    const clr  = done ? 'var(--pos)' : 'var(--grn)'
    const st   = statuses[g.id]
    const isEditing = editingId === g.id
    const GIcon = goalIcon(g)
    return (
      <div key={g.id} style={{background:'var(--box-bg)',boxShadow:'var(--box-sh)',borderRadius:10,padding:'14px 16px',border: 0}}>
        {isEditing ? (
          <div style={{display:'flex',flexDirection:'column',gap:10}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
              <div style={{gridColumn:'1/-1'}}>
                <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:4}}>{t('goals.edit.name')}</div>
                <input type="text" value={editForm.name||''} onChange={e=>setEditForm(f=>({...f,name:e.target.value}))}
                  style={{width:'100%',padding:'6px 10px',fontSize:'var(--t-subhead)',borderRadius:6,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}/>
              </div>
              <div>
                <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:4}}>{t('goals.edit.target')}</div>
                <input type="number" inputMode="decimal" min="0" step="any" value={editForm.target||''} onChange={e=>setEditForm(f=>({...f,target:e.target.value}))}
                  style={{width:'100%',padding:'6px 10px',fontSize:'var(--t-subhead)',borderRadius:6,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}/>
              </div>
              <div>
                <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:4}}>{t('goals.edit.date')}</div>
                <input type="month" value={(editForm.targetDate||'').slice(0,7)} onChange={e=>setEditForm(f=>({...f,targetDate:e.target.value}))}
                  style={{width:'100%',padding:'6px 10px',fontSize:'var(--t-subhead)',borderRadius:6,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}/>
              </div>
              <div>
                <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:4}}>{t('goals.edit.priority')}</div>
                <SheetSelect value={editForm.priority||'Media'} onChange={e=>setEditForm(f=>({...f,priority:e.target.value}))}
                  style={{width:'100%',padding:'6px 10px',fontSize:'var(--t-subhead)',borderRadius:6,border:'0.5px solid var(--brd)',background:'var(--bg)',color:'var(--tx)',boxSizing:'border-box'}}>
                  {['Alta','Media','Baja'].map(p=><option key={p} value={p}>{prioLabel(p, lang)}</option>)}
                </SheetSelect>
              </div>
            </div>
            {investOverlap && <InvestOverlapNote t={t} />}
            <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
              <Btn variant="primary" size="xs" onClick={()=>saveEdit(g)}>{t('goals.edit.save')}</Btn>
              <Btn variant="ghost"   size="xs" onClick={()=>{setEditingId(null);setEditForm({})}}>{t('common.cancel')}</Btn>
              {/* F-22 (17-dic-2026): borrar va dentro de la edición, no como una X
                  siempre a la vista junto a la acción principal. Se puede deshacer. */}
              <Btn variant="danger" size="xs" style={{marginLeft:'auto'}}
                onClick={()=>{ setEditingId(null); setEditForm({}); closeBucketGoal(); deleteWithUndo('goals', g, t('common.deleted'), t('common.undo')) }}>
                {t('goals.card.delete')}
              </Btn>
            </div>
          </div>
        ) : (
          <>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:8}}>
              <div style={{flex:1,paddingRight:8}}>
                <div style={{fontSize:'var(--t-subhead)',fontWeight:600,color:'var(--tx)',marginBottom:2,display:'flex',alignItems:'center',gap:6}}>{GIcon && <GIcon size={14} strokeWidth={1.7} aria-hidden="true" style={{color:'var(--tm)',flexShrink:0}} />}{g.name}</div>
                <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
                  {g.priority && <span className="fos-tag">{t('goals.card.priority', { p: prioLabel(g.priority, lang) })}</span>}
                  {g.targetDate && <span style={{fontSize:'var(--t-footnote)',fontFamily:'var(--sans)',color:'var(--th)'}}>{t('goals.card.targetDate', { d: monthYearLabel(g.targetDate.slice(0,7)) })}</span>}
                  {st === 'done' && <span className="fos-state" style={{color:'var(--pos)'}}><SignalIcon kind="ok" size={13} />{t('goals.status.done')}</span>}
                  {st === 'onTrack' && <span className="fos-state" style={{color:'var(--pos)'}}><SignalIcon kind="ok" size={13} />{t('goals.status.onTrack')}</span>}
                  {st === 'behind' && <span className="fos-state" style={{color:'var(--warn)'}}><SignalIcon kind="alert" size={13} />{t('goals.status.behind')}</span>}
                </div>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:6,flexShrink:0}}>
                <span className="num" style={{fontSize:'var(--t-headline)',fontWeight:600,color:'var(--tx)'}}>{fmtPct(p, { decimals: 0 })}</span>
                <button onClick={()=>{setEditingId(g.id);setEditForm({name:g.name,target:g.target,targetDate:g.targetDate||'',priority:g.priority||'Media'})}}
                  style={{background:'none',border:'none',color:'var(--th)',fontSize:'var(--t-footnote)',cursor:'pointer',padding:'2px 5px',minWidth:44,minHeight:44}} title={t('goals.card.editTitle')} aria-label={t('goals.card.editTitle')}><Pencil size={14} strokeWidth={1.7} aria-hidden="true" /></button>
              </div>
            </div>
            <div role="progressbar" aria-valuenow={Math.round(p*100)} aria-valuemin={0} aria-valuemax={100} aria-label={g.name} style={{height:8,background:'var(--sur3)',borderRadius:4,overflow:'hidden',marginBottom:8}}>
              <div style={{height:'100%',width:'100%',transform:`scaleX(${p})`,transformOrigin:'left',background:clr,borderRadius:4,transition:'transform .4s'}}/>
            </div>
            {/* Ajuste de un toque a 3 meses de gasto, solo si el objetivo queda
                fuera del rango recomendado (3 a 6 meses, con 15 % de margen): el
                texto dice "puedes ampliarla a 6", así que 6 meses ya no se
                ofrece bajar. El ajuste no toca lo ahorrado (antes lo recortaba). */}
            {(() => {
              if (!isEmergencyGoal(g) || emergencyBase <= 0) return null
              const recommended = Math.round(emergencyBase * emergencyTargetMonths(settings))
              const extended = emergencyBase * EMERGENCY.independentMonths
              if (recommended <= 0 || (g.target >= recommended * 0.85 && g.target <= extended * 1.15)) return null
              return (
                <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',padding:'6px 10px',marginBottom:8,background:'rgba(245,166,35,.07)',border: 0,borderRadius:6}}>
                  <span style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--amb)',flex:1,minWidth:180}}>{t('goals.emergencyAdjust', { months: emergencyTargetMonths(settings), v: fmtMoney(recommended, sym) })}</span>
                  <button onClick={() => updateGoal({ ...g, target: recommended })}
                    style={{background:'none',border:'.5px solid var(--amb)',borderRadius:6,padding:'3px 10px',fontSize:'var(--t-footnote)',fontWeight:600,color:'var(--amb)',cursor:'pointer',fontFamily: 'var(--num)',whiteSpace:'nowrap'}}>
                    {t('goals.emergencyAdjustBtn')}
                  </button>
                </div>
              )
            })()}
            {/* flexWrap: con montos largos (Bs. en millones) la fila no entra en 375px; se reparte en líneas en vez de salirse de la tarjeta */}
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:'4px 8px'}}>
              <div style={{display:'flex',flexWrap:'wrap',gap:'2px 6px',alignItems:'baseline',minWidth:0}}>
                <span className="num" style={{fontSize:'var(--t-footnote)',color:'var(--tx)',fontWeight:600}}><Money>{fmtMoney(g.saved,sym)}</Money></span>
                <span style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)'}}>{t('goals.card.of', { v: fmtMoney(g.target,sym) })}</span>
                <span style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)'}}>{t('goals.card.remaining', { v: fmtMoney(g.target-g.saved,sym) })}</span>
              </div>
              {!done && <Btn variant="ghost" size="xs" onClick={()=>{ closeBucketGoal(); setContribGoal(g) }} aria-haspopup="dialog" style={{minHeight:44}}>{t('goals.card.addSaving')}</Btn>}
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="stack" data-screen-primary="">
      {/* Un solo subtítulo (UI-Q11): "goals.sub" repetía lo mismo que la intro. */}
      {/* Cada meta con su fondo y su avance; el detalle (editar, borrar) abre en la hoja. */}
      <GoalStage header={<PageHeader title={t('goals.title')} sub={t('goals.intro')} />}
        goals={listGoals} statuses={statuses} activeMonth={activeMonth} t={t} fmt={fmtPlain}
        onAdd={setContribGoal} onDetails={(g) => setBucketGoalId(g.id)} onBackground={setBgGoal} />
      {/* R9 (#41): las dos bolsas fijas, siempre visibles, como filas livianas. */}
      <FixedBuckets buckets={buckets} t={t} fmt={fmtPlain} onSelect={onBucket} onDetails={(b) => setBucketGoalId(b.goal.id)} />
      {/* Sin metas, cuatro ceros no dicen nada: la pregunta guiada va primero. */}
      {/* F-21 (17-dic-2026): una línea de resumen en lugar de 4 KPI, y
          "+ Nueva meta" arriba (antes iba después de los KPI y del disponible).
          "+ Nueva meta" abre la hoja con la cuadrícula (R9 #40). "Sugerir metas
          básicas" y el formulario completo siguen dentro de esa hoja. Sin metas,
          la cuadrícula va en el estado vacío y este botón no se repite. */}
      {goals.length > 0 && (
        <div style={{display:'flex',gap:'8px 12px',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between'}} data-tour="goals-new">
          <p style={{margin:0,fontSize:'var(--t-subhead)',color:'var(--tm)',lineHeight:1.45,flex:'1 1 200px'}} data-testid="goals-summary">
            {(() => {
              const nDone = goals.filter(g=>g.saved>=g.target).length
              return (
                <>
                  {interpolateParts(t(goals.length === 1 ? 'goals.summary.lineOne' : 'goals.summary.line', { n: goals.length }), {
                    saved: <strong key="s" className="num" style={{color:'var(--tx)'}}><Money>{fmtMoney(totalSaved,sym)}</Money></strong>,
                    target: <span key="t" className="num"><Money>{fmtMoney(totalTarget,sym)}</Money></span>,
                  })}
                  {nDone > 0 && <> · {t(nDone === 1 ? 'goals.summary.doneOne' : 'goals.summary.doneMany', { n: nDone })}</>}
                </>
              )
            })()}
          </p>
          <Btn variant={panelOpen ? 'ghost' : 'primary'} onClick={() => openFlow(0)} aria-haspopup="dialog">{t('goals.toggle.new')}</Btn>
        </div>
      )}
      {/* Te queda este mes: la misma cifra del Inicio (F-1). Es lo que puedes apartar. */}
      {(() => {
        const disponible = leftThisMonth
        if (ingresoNetoGoals <= 0) return null
        // Tres estados: positivo, cero (neutro, como en el Inicio) y negativo.
        const ok = disponible > 0
        const neg = disponible < 0
        return (
          <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', borderRadius:'var(--r)', background: neg ? 'var(--red-bg)' : 'var(--accent-bg)', border: 0, flexWrap:'wrap' }}>
            <span style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color:'var(--th)'}}>{neg ? t('home.kpi.short') : t('home.kpi.left')}</span>
            <span style={{ fontSize:'var(--t-headline)', fontWeight:700, fontFamily: 'var(--num)', color: ok ? 'var(--accent)' : neg ? 'var(--red)' : 'var(--th)', marginLeft:'auto' }}>
              {neg ? '−' : ''}<Money>{fmtMoney(Math.abs(disponible), sym)}</Money>
            </span>
            <span style={{ fontSize:'var(--t-footnote)', color: neg ? 'var(--red)' : 'var(--th)', width:'100%' }}>
              {t(availableMessageKey(month))}
              {month.setAsideGoals > 0 && <> {t('goals.available.setAside', { v: fmtMoney(month.setAsideGoals, sym) })}</>}
              {month.pendingFixed > 0 && <> {t('home.kpi.pendingFixed', { v: fmtMoney(month.pendingFixed, sym) })}.</>}
            </span>
          </div>
        )
      })()}

      {show && (
        <Card>
          <CardHeader title={t('goals.new')} />
          {err && <Alert type="danger">{err}</Alert>}
          <FormGroup label={t('goals.form.name')}><input id="goal-new-name" type="text" value={f.name} placeholder={t('goals.form.namePh')} onChange={e=>setF(p=>({...p,name:e.target.value}))} /></FormGroup>
          <FormRow>
            <FormGroup label={t('goals.form.target', { currency: settings.currency||'CLP' })}><input id="goal-new-target" type="number" inputMode="decimal" min="0" step="any" value={f.target} placeholder="0" onChange={e=>setF(p=>({...p,target:e.target.value}))} /></FormGroup>
            <FormGroup label={t('goals.form.saved')}><input type="number" inputMode="decimal" min="0" step="any" value={f.saved} placeholder="0" onChange={e=>setF(p=>({...p,saved:e.target.value}))} /></FormGroup>
          </FormRow>
          <FormRow>
            <FormGroup label={t('goals.form.date')}><input type="date" value={f.targetDate} onChange={e=>setF(p=>({...p,targetDate:e.target.value}))} /></FormGroup>
            <FormGroup label={t('goals.form.priority')}><SheetSelect value={f.priority} onChange={e=>setF(p=>({...p,priority:e.target.value}))}>{['Alta','Media','Baja'].map(p=><option key={p} value={p}>{prioLabel(p, lang)}</option>)}</SheetSelect></FormGroup>
          </FormRow>
          {investOverlap && <InvestOverlapNote t={t} style={{ marginBottom: 10 }} />}
          <div style={{display:'flex',gap:8}}>
            <Btn id="goal-new-submit" variant="primary" onClick={submit}>{t('goals.form.submit')}</Btn>
            <Btn variant="ghost"   onClick={() => setShow(false)}>{t('common.cancel')}</Btn>
          </div>
        </Card>
      )}

      {showSuggest && (
        <Card>
          <CardHeader title={t('goals.suggest.title')} />
          {ingresoNetoGoals > 0 ? (
            <>
              <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:14,padding:'8px 12px',background:'var(--sur2)',borderRadius:6}}>
                <span style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)'}}>{t('goals.suggest.basedOn', { month: activeMonth })}</span>
                <span style={{fontSize:'var(--t-subhead)',fontWeight:700,color:'var(--grn)',fontFamily: 'var(--num)'}}><Money>{fmtMoney(ingresoNetoGoals,sym)}</Money></span>
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:10,marginBottom:14}}>
                {suggestions.map((s,i) => (
                  <div key={s.id} style={{padding:'12px 14px',borderRadius:8,border:`0.5px solid ${s.selected&&!s.alreadyExists?'rgba(10,92,62,.25)':'var(--brd)'}`,background:s.alreadyExists?'var(--sur2)':s.selected?'rgba(10,92,62,.04)':'var(--bg)',opacity:s.alreadyExists?0.6:1,boxSizing:'border-box',width:'100%',overflow:'hidden'}}>
                    <div style={{display:'grid',gridTemplateColumns:'20px 1fr',gap:10,alignItems:'start'}}>
                      <input type="checkbox" checked={s.selected&&!s.alreadyExists} disabled={s.alreadyExists}
                        onChange={e=>setSuggestions(prev=>prev.map((x,j)=>j===i?{...x,selected:e.target.checked}:x))}
                        style={{marginTop:3,accentColor:'var(--grn)'}}/>
                      <div style={{minWidth:0}}>
                        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4,flexWrap:'wrap',gap:4}}>
                          <span style={{fontSize:'var(--t-subhead)',fontWeight:600,color:'var(--tx)'}}>{s.name}</span>
                          {s.alreadyExists && <span style={{fontSize:'var(--t-caption)',padding:'1px 6px',borderRadius:4,background:'var(--sur2)',color:'var(--th)',fontFamily: 'var(--sans)'}}>{t('goals.suggest.exists')}</span>}
                        </div>
                        <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:6,lineHeight:1.4}}>{s.description}</div>
                        <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:4}}>
                          <span style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--num)',color:'var(--grn)',fontWeight:600}}>{t('goals.suggest.target', { v: fmtMoney(s.target,sym) })}</span>
                          <span style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)'}}>{t('goals.suggest.monthly', { v: fmtMoney(s.monthlyContribution,sym) })}</span>
                          {s.monthsToGoal && <span style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)'}}>{t('goals.suggest.months', { n: s.monthsToGoal })}</span>}
                        </div>
                        <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily:'var(--sans)',fontStyle:'italic',lineHeight:1.45}}>{s.hint}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{padding:'10px 14px',background:'var(--sur2)',borderRadius:6,marginBottom:14}}>
                <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)'}}>
                  {t('goals.suggest.totalLine')} <span style={{color:'var(--grn)',fontWeight:700}}><Money>{fmtMoney(totalMonthlyContribution(suggestions),sym)}</Money>{t('goals.suggest.perMonthSuffix')}</span>
                  <span style={{marginLeft:8,color:'var(--th)'}}>{t('goals.suggest.pctIncome', { pct: fmtPctPoints(ingresoNetoGoals>0?((totalMonthlyContribution(suggestions)/ingresoNetoGoals)*100).toFixed(0):0) })}</span>
                </div>
              </div>
              <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:12,lineHeight:1.5}}>
                <InlineIcon kind="info" size={12} />{t('goals.suggest.disclaimer')}
              </div>
              <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                <Btn variant="primary" onClick={createSuggestedGoals} disabled={suggestions.filter(s=>s.selected&&!s.alreadyExists).length===0}>{t('goals.suggest.create')}</Btn>
                <Btn variant="ghost" onClick={()=>{setShowSuggest(false);setSuggestions([])}}>{t('common.cancel')}</Btn>
              </div>
            </>
          ) : (
            <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',padding:'12px 0'}}>
              <InlineIcon kind="alert" size={13} />{t('goals.suggest.noIncome', { month: activeMonth })}
            </div>
          )}
        </Card>
      )}

      {goals.length === 0 && !show && (
        <div data-tour="goals-new">
          <EmptyState icon={Flag} preview="goals" title={t('goals.first.title')} text={t('goals.first.text')}
            secondary={{ label: t('goals.r9.suggestLink'), onClick: openSuggestions }}>
            <TemplateGrid t={t} onPick={pickTemplate} />
          </EmptyState>
        </div>
      )}

      <BackgroundSheet goal={bgGoal} onClose={closeBg} onPick={pickBackground} t={t} />
      {/* Detalle de una meta: el de siempre, para las bolsas y para las del carrusel. */}
      <Sheet open={!!bucketGoal} onClose={closeBucketGoal} ariaLabel={bucketGoal ? bucketGoal.name : ''} maxWidth={480}>
        {bucketGoal && (
          <>
            <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--display)', fontSize: 'var(--t-title-2)', fontWeight: 700, color: 'var(--tx)' }}>{t('goals.p2.bucketSheet')}</h2>
            {renderGoalCard(bucketGoal)}
          </>
        )}
      </Sheet>
      <GoalFlowSheet flow={flow} setFlow={setFlow} onClose={closeFlow} onPickTemplate={pickTemplate}
        onCreate={createGoal} onMore={openFullForm} onSuggest={openSuggestFromFlow}
        t={t} fmt={fmtPlain} currency={settings.currency || 'CLP'} activeMonth={activeMonth} />
      {contribGoal && (
        <ContributionSheet key={contribGoal.id} goal={contribGoal} onClose={closeContrib} onConfirm={confirmContribution}
          t={t} lang={lang} fmt={fmtPlain} currency={settings.currency || 'CLP'}
          methods={config.paymentMethods} lastPaymentMethod={settings.lastPaymentMethod} investOverlap={investOverlap} />
      )}
    </div>
  )
}
