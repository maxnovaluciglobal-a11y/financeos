// src/pages/Debts/index.jsx — v1.6
// D2 (30-oct-2026): selector "Debo · Me deben" (patrón rial). "Me deben" vive
// en Receivables.jsx; aquí queda la pestaña "Debo" de siempre. V2: un solo
// botón Latón por pantalla (el de alta, o "Registrar deuda" con el formulario
// abierto); las acciones de cada tarjeta son secundarias.
import { useState, useMemo, useEffect, useCallback, lazy, Suspense } from 'react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { KPI, Card, CardHeader, FormGroup, FormRow, Btn, Alert, Badge, ProgressBar, PageHeader, SegmentedControl, EmptyState } from '../../components/ui/index.jsx'
import Receivables from './Receivables.jsx'
import { fmtMoney as fmtMoneyRaw, fmtDayMonth, fmtPct, fmtPctPoints, DEBT_TYPES, moneyLocale, dateLocale, localDateStr, currencySymbol } from '../../utils/index.js'
import DebtProgressList from '../../components/charts/DebtProgressList.jsx'
import { loadIndicadores } from '../../utils/indicadores.js'
import ProGate from '../../components/ui/ProGate.jsx'
import Money, { useMoney } from '../../components/Money.jsx'
import { applyDebtPayment, monthlyRate, nextPaymentAmount } from '../../utils/debtPayment.js'
import { monthPlan } from '../../utils/recurring.js'
import { debtRuleId, debtDueInfo } from '../../utils/recurringSources.js'
import { logRejection } from '../../utils/errorLog.js'
import { Building2, Check, Ellipsis, X } from 'lucide-react'
import Sheet from '../../components/ui/Sheet.jsx'
import { personalDebts } from '../../utils/personal.js'
import { minPaymentCoversInterest } from '../../core/finance/policy.js'
import { monthsAheadFirstDay } from '../../utils/monthMath.js'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import NoteFold from '../../components/ui/NoteFold.jsx'

// Vista por tarjeta de crédito (24-nov-2026): su propio trozo, con sus textos.
const CardsView = lazy(() => import('../../components/ahead/CardsView.jsx'))
// Compras con tarjeta en cuotas (benchmark Fase 2, 2.3): lo que falta de cada una.
const InstallmentPlans = lazy(() => import('../../components/fx/InstallmentPlans.jsx'))

// ── Calculadora Avalanche / Snowball ─────────────────────────────────────────
function calcPayoffPlan(debts, extraPayment, method) {
  if (!debts.length) return { months: 0, totalInterest: 0, order: [] }
  let pool = debts
    .filter(d => d.balance > 0 && d.minPayment > 0)
    .map(d => ({ ...d, balance: Number(d.balance), minPayment: Number(d.minPayment), rate: Number(d.rate) || 0 }))

  // Ordenar según método
  if (method === 'avalanche') pool.sort((a, b) => b.rate - a.rate)
  else pool.sort((a, b) => a.balance - b.balance) // snowball

  let months = 0
  let totalInterest = 0
  const maxMonths = 600

  while (pool.some(d => d.balance > 0) && months < maxMonths) {
    months++
    // Aplicar interés mensual
    pool = pool.map(d => {
      if (d.balance <= 0) return d
      const interest = d.balance * monthlyRate(d)
      totalInterest += interest
      return { ...d, balance: d.balance + interest }
    })
    // Pagar mínimos
    pool = pool.map(d => {
      if (d.balance <= 0) return d
      const pay = Math.min(d.minPayment, d.balance)
      return { ...d, balance: Math.max(0, d.balance - pay) }
    })
    // Bola de nieve real: el pago mínimo de las deudas YA saldadas se libera y
    // se suma al pago extra que ataca la siguiente deuda activa (sin esto, el
    // tiempo de pago se sobreestimaba ~2×).
    const freedMinimums = pool.filter(d => d.balance <= 0).reduce((s, d) => s + (Number(d.minPayment) || 0), 0)
    let extra = extraPayment + freedMinimums
    for (let i = 0; i < pool.length && extra > 0; i++) {
      if (pool[i].balance > 0) {
        const pay = Math.min(extra, pool[i].balance)
        pool[i] = { ...pool[i], balance: Math.max(0, pool[i].balance - pay) }
        extra -= pay
      }
    }
  }

  return { months, totalInterest: Math.round(totalInterest) }
}

function DebtPayoffSimulator({ debts, sym }) {
  // Ocultar montos (T13): fmtMoney enmascara cuando settings.hideAmounts está activo.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))
  const { t } = useT()
  const [method, setMethod]   = useState('avalanche')
  const [extra, setExtra]     = useState(0)
  // Resumen de la prueba sin tarjeta (días 10 y 13): abrió el simulador (solo se
  // monta con Pro, dentro de ProGate).
  useEffect(() => { import('../../core/proTrial.js').then(m => m.markTrialFeatureUsed('debtSim')).catch(logRejection('Debts:trialUse')) }, [])
  const activeDebts = debts.filter(d => d.balance > 0 && d.minPayment > 0)
  // D4: deudas cuyo mínimo no alcanza a cubrir el interés del mes (nunca bajan).
  const notCovering = activeDebts.filter(d => !minPaymentCoversInterest(d))

  const base     = useMemo(() => calcPayoffPlan(activeDebts, 0, method), [activeDebts, method])
  const withExtra = useMemo(() => calcPayoffPlan(activeDebts, Number(extra)||0, method), [activeDebts, extra, method])

  const monthsSaved    = base.months - withExtra.months
  const interestSaved  = base.totalInterest - withExtra.totalInterest

  // M3 (QA): el resto de meses también lleva plural ("4 years 3 months").
  const monthsWord = n => (n !== 1 ? t('debts.sim.months') : t('debts.sim.month'))
  const fmtMonths = m => m >= 600 ? t('debts.sim.never') : m > 12 ? `${Math.floor(m/12)} ${Math.floor(m/12)>1?t('debts.sim.years'):t('debts.sim.year')}${m%12?` ${m%12} ${monthsWord(m%12)}`:''}` : `${m} ${monthsWord(m)}`

  if (!activeDebts.length) return null

  return (
    <Card>
      <CardHeader title={t('debts.sim.title')} />
      <p style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:16,marginTop:-4,lineHeight:1.6}}>
        {t('debts.sim.intro')}
      </p>

      {/* Selector de método */}
      <div style={{display:'flex',gap:8,marginBottom:16,flexWrap:'wrap'}}>
        {[
          { id:'avalanche', label:t('debts.sim.avalanche'), desc:t('debts.sim.avalancheDesc') },
          { id:'snowball',  label:t('debts.sim.snowball'),  desc:t('debts.sim.snowballDesc') },
        ].map(m => (
          <button key={m.id} onClick={() => setMethod(m.id)} style={{
            flex:1, minWidth:160, padding:'10px 14px', borderRadius:8, cursor:'pointer', textAlign:'left',
            border: method===m.id ? '1.5px solid var(--grn)' : '.5px solid var(--brd)',
            background: method===m.id ? 'rgba(10,92,62,.06)' : 'var(--sur)',
          }}>
            <div style={{fontSize:'var(--t-footnote)',fontWeight:600,color: method===m.id ? 'var(--grn)' : 'var(--tx)',fontFamily: 'var(--num)'}}>{m.label}</div>
            <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily:'var(--sans)',marginTop:3,lineHeight:1.45}}>{m.desc}</div>
          </button>
        ))}
      </div>

      {/* Input pago extra */}
      <div style={{marginBottom:16}}>
        <label htmlFor="debt-extra-payment" style={{fontSize: 'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)', fontWeight: 600,display:'block',marginBottom:4}}>
          {t('debts.sim.extraLabel', { sym })}
        </label>
        <input
          id="debt-extra-payment"
          type="number" inputMode="decimal" min="0" value={extra}
          onChange={e => setExtra(e.target.value)}
          placeholder={t('debts.sim.extraPh')}
          style={{width:'100%',maxWidth:240,padding:'7px 10px',borderRadius:7,border:'.5px solid var(--brd)',background:'var(--sur)',color:'var(--tx)',fontFamily: 'var(--sans)',fontSize:'var(--t-callout)'}}
        />
      </div>

      {notCovering.length > 0 && withExtra.months >= 600 && (
        <div role="note" style={{marginBottom:12,padding:'10px 14px',borderRadius:8,background:'var(--warn-bg)',fontSize:'var(--t-footnote)',fontFamily:'var(--sans)',color:'var(--tx)',lineHeight:1.55}}>
          {t(notCovering.length === 1 ? 'debts.sim.notCovering.one' : 'debts.sim.notCovering.many', { names: notCovering.map(d => d.creditor).join(', ') })}
        </div>
      )}

      {/* Resultados */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12,marginBottom:12}}>
        <div style={{padding:'12px 14px',borderRadius:8,background: 'var(--box-bg)', boxShadow: 'var(--box-sh)',border: 0}}>
          <div style={{fontSize: 'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)', fontWeight: 600,marginBottom:4}}>{t('debts.sim.freeIn')}</div>
          <div style={{fontSize:'var(--t-headline)',fontWeight:700,color:'var(--tx)',fontFamily: 'var(--num)'}}>{fmtMonths(withExtra.months)}</div>
          {monthsSaved > 0 && <div style={{fontSize:'var(--t-footnote)',color:'var(--pos)',fontFamily: 'var(--sans)',marginTop:3}}>{t('debts.sim.earlier', { t: fmtMonths(monthsSaved) })}</div>}
        </div>
        <div style={{padding:'12px 14px',borderRadius:8,background: 'var(--box-bg)', boxShadow: 'var(--box-sh)',border: 0}}>
          <div style={{fontSize: 'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)', fontWeight: 600,marginBottom:4}}>{t('debts.sim.totalInterest')}</div>
          <div style={{fontSize:'var(--t-headline)',fontWeight:700,color:'var(--red)',fontFamily: 'var(--num)'}}><Money>{fmtMoney(withExtra.totalInterest,sym)}</Money></div>
          {interestSaved > 0 && <div style={{fontSize:'var(--t-footnote)',color:'var(--pos)',fontFamily: 'var(--sans)',marginTop:3}}>{t('debts.sim.saved', { v: fmtMoney(interestSaved,sym) })}</div>}
        </div>
        {(Number(extra)||0) > 0 && monthsSaved > 0 && (
          <div style={{padding:'12px 14px',borderRadius:8,background:'rgba(10,92,62,.06)',border: 0}}>
            <div style={{fontSize: 'var(--t-footnote)',color:'var(--pos)',fontFamily: 'var(--sans)', fontWeight: 600,marginBottom:4}}>{t('debts.sim.withExtra', { v: m(fmtMoneyRaw(Number(extra), sym)) })}</div>
            <div style={{fontSize:'var(--t-subhead)',fontWeight:700,color:'var(--pos)',fontFamily: 'var(--num)'}}>{t('debts.sim.youSave', { v: fmtMoney(interestSaved,sym) })}</div>
            <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginTop:3}}>{t('debts.sim.inLess', { t: fmtMonths(monthsSaved) })}</div>
          </div>
        )}
      </div>

      {/* Orden de pago */}
      <div style={{marginTop:4}}>
        <div style={{fontSize: 'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)', fontWeight: 600,marginBottom:8}}>
          {t('debts.sim.order', { m: method === 'avalanche' ? t('debts.sim.avalanche') : t('debts.sim.snowball') })}
        </div>
        {[...activeDebts]
          .sort((a,b) => method==='avalanche' ? (Number(b.rate)||0)-(Number(a.rate)||0) : Number(a.balance)-Number(b.balance))
          .map((d,i) => (
            <div key={d.id} style={{display:'flex',alignItems:'center',gap:10,padding:'7px 0',borderTop:i>0?'.5px solid var(--brd)':'none'}}>
              <div style={{width:20,height:20,borderRadius:'50%',background:i===0?'var(--grn)':'var(--brd)',color:i===0?'#fff':'var(--th)',fontSize:'var(--t-footnote)',fontFamily: 'var(--num)',fontWeight:700,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>{i+1}</div>
              <div style={{flex:1,fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--tx)'}}>{d.creditor}</div>
              <div style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)'}}><Money>{fmtMoney(d.balance,sym)}</Money></div>
              {Number(d.rate) > 0 && <Badge color="red">{t('chart.debt.rate', { rate: fmtPctPoints(d.rate) })}</Badge>}
            </div>
          ))
        }
      </div>
      <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginTop:12,lineHeight:1.6}}>
        {t('debts.sim.disclaimer')}
      </div>
    </Card>
  )
}

export default function Debts() {
  const { debts, receivables = [], addDebt, updateDebt, addExpense, addIncome, incomes, expenses, settings, deleteWithUndo, recurring, confirmOccurrences, showToast } = useApp()
  const { t } = useT()
  // F-04: la cuota vencida del mes es el "próximo pago" hasta que se confirma
  // (plan del mes en curso de las reglas de deudas).
  const dueToday = localDateStr()
  const duePlan = useMemo(() => monthPlan((recurring || []).filter(r => r?.source === 'debt'), dueToday.slice(0, 7), { incomes, expenses, today: dueToday }),
    [recurring, incomes, expenses, dueToday])
  const dueOf = useCallback((d) => debtDueInfo(d, { plan: duePlan, today: dueToday }), [duePlan, dueToday])
  const dueText = (d) => {
    const due = dueOf(d)
    if (!due) return ''
    return t(due.overdue ? 'debts.card.pendingSince' : 'debts.card.due', { d: fmtDayMonth(due.date).replace(/ /g, '\u00a0') })
  }
  // "Debo" por defecto; si solo hay "Me deben", se abre en esa pestaña.
  const [dir, setDir]               = useState(() => (debts.length === 0 && receivables.length > 0 ? 'owed' : 'owe'))
  const [show, setShow]             = useState(false)
  const [f, setF]                   = useState({ creditor:'', debtType:'Tarjeta', initial:'', balance:'', minPayment:'', dueDate:'', rate:'', totalInstallments:'', paidInstallments:'', project:'', ufDebt:false })
  const [err, setErr]               = useState('')
  const [confirmPay, setConfirmPay] = useState(null)
  const [payMsg, setPayMsg]         = useState(null)
  const [linkingId, setLinkingId]   = useState(null)
  // F-22 (17-dic-2026): tipo y borrar van en una hoja "Más opciones" por deuda,
  // no como selector en el título y una ✕ siempre a la vista.
  const [menuId, setMenuId]         = useState(null)
  const [linkValue, setLinkValue]   = useState('')

  // Vista previa CLP en vivo para montos ingresados en UF
  const ufPreview = (v) => {
    const n = Number(v)
    if (!f.ufDebt || !ufValue || !n) return null
    return <div style={{fontSize:'var(--t-footnote)',color:'var(--tm)',fontFamily: 'var(--sans)',marginTop:3}}>≈ ${Math.round(n*ufValue).toLocaleString(moneyLocale())} CLP</div>
  }
  const sym = currencySymbol(settings.currency, settings.language)
  // Ocultar montos (T13): fmtMoney enmascara cuando settings.hideAmounts está activo.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))
  const isChile = (settings.country || 'CL') === 'CL'

  // ── Deudas en UF (Chile): la fuente de verdad es el monto en UF; el CLP se
  // revalúa automáticamente con la UF del día para que TODOS los cálculos de la
  // app (patrimonio, disponible, asesor) sigan funcionando en pesos sin cambios.
  const [ufValue, setUfValue] = useState(0)
  const [ufIsFallback, setUfIsFallback] = useState(false)
  useEffect(() => {
    if (!isChile) return
    loadIndicadores().then(ind => {
      if (ind?.uf > 0) { setUfValue(ind.uf); setUfIsFallback(ind.source !== 'api') }
    }).catch(logRejection('Debts:197'))
  }, [isChile])

  // Revaluación silenciosa: si el CLP guardado difiere >0.5% de ufBalance × UF de hoy, actualizar
  useEffect(() => {
    if (!ufValue || !updateDebt) return
    debts.filter(d => Number(d.ufBalance) > 0).forEach(d => {
      const clp = Math.round(d.ufBalance * ufValue)
      if (Math.abs((d.balance || 0) - clp) / clp > 0.005) {
        updateDebt({ ...d,
          balance: clp,
          initial: d.ufInitial > 0 ? Math.round(d.ufInitial * ufValue) : d.initial,
          minPayment: d.ufMinPayment > 0 ? Math.round(d.ufMinPayment * ufValue) : d.minPayment,
        })
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- revalue only when the UF arrives or a debt is added/removed; depending on debts (new array after each updateDebt) and updateDebt would re-run this write loop after its own updates
  }, [ufValue, debts.length])

  const totalBalance = useMemo(() => debts.reduce((s,d) => s+d.balance, 0), [debts])
  // Cuotas del ámbito personal con saldo, como el IQ Score, el Coach y el
  // Asesor (personalDebts): sin las hipotecas de propiedades de inversión ni
  // deudas ya saldadas (auditoría de reglas 08-dic-2026, inconsistencia 11).
  const totalMin     = useMemo(() => personalDebts(debts).filter(d => (Number(d.balance) || 0) > 0).reduce((s,d) => s+(Number(d.minPayment)||0), 0), [debts])
  const totalPaid    = useMemo(() => debts.reduce((s,d) => s+Math.max(0,(Number(d.initial)||Number(d.balance)||0)-Number(d.balance||0)), 0), [debts])
  const knownProjects = useMemo(() => {
    const set = new Set()
    ;[...(incomes||[]), ...(expenses||[])].forEach(r => { const k=(r?.project||'').trim(); if(k) set.add(k) })
    return [...set].sort()
  }, [incomes, expenses])

  async function handleRegisterPayment(d) {
    // La cuota de la deuda es un movimiento fijo (unificación 08-oct-2026): si
    // la de este mes está prevista, "Registrar pago" la CONFIRMA — mismo gasto y
    // misma baja de saldo de siempre (utils/debtPayment.js), y además deja de
    // figurar como previsto pendiente. Sin cuota prevista (ya pagada este mes,
    // o un pago extra) sigue el camino de antes.
    const todayIso = localDateStr()
    const rule = (recurring || []).find(r => r.id === debtRuleId(d.id))
    const occ = rule && confirmOccurrences
      ? monthPlan([rule], todayIso.slice(0, 7), { incomes, expenses, today: todayIso }).find(o => o.status === 'pending')
      : null
    if (occ) {
      const res = await confirmOccurrences([{ rule, date: occ.date }])
      const paid = res?.records?.[0]?.amount
      setConfirmPay(null)
      if (paid > 0) {
        setPayMsg({ id: d.id, text: t('debts.card.paidMsg', { amt: m(fmtMoneyRaw(paid, sym)) }) })
        setTimeout(() => setPayMsg(null), 3000)
      }
      return
    }
    const todayStr = localDateStr()
    const { debt: paidDebt, amount: monto } = applyDebtPayment(d, undefined, { ufValue, month: todayStr.slice(0, 7) })
    if (monto <= 0) return
    await updateDebt(paidDebt)
    await addExpense({
      date: todayStr,
      description: t('debts.payment.desc', { creditor: d.creditor }),
      amount: monto,
      category: 'Deudas',
      notes: t('debts.payment.note', { n: paidDebt.paidInstallments }),
    })
    setConfirmPay(null)
    setPayMsg({id:d.id, text:t('debts.card.paidMsg', { amt: m(fmtMoneyRaw(monto, sym)) })})
    setTimeout(() => setPayMsg(null), 3000)
  }

  async function submit() {
    if (!f.creditor.trim() || !f.balance || Number(f.balance) <= 0) { setErr(t('debts.err.required')); return }
    const init = Number(f.initial) || Number(f.balance)
    if (Number(f.balance) > init) { setErr(t('debts.err.balance')); return }
    setErr('')
    if (f.ufDebt && ufValue > 0) {
      // Montos ingresados en UF → guardar UF como fuente de verdad + CLP del día
      await addDebt({...f,
        ufInitial: init, ufBalance: Number(f.balance), ufMinPayment: Number(f.minPayment)||0,
        initial: Math.round(init * ufValue), balance: Math.round(Number(f.balance) * ufValue),
        minPayment: Math.round((Number(f.minPayment)||0) * ufValue),
        rate:Number(f.rate)||0, totalInstallments:Number(f.totalInstallments)||0, paidInstallments:Number(f.paidInstallments)||0})
    } else {
      await addDebt({...f, initial:init, balance:Number(f.balance), minPayment:Number(f.minPayment)||0, rate:Number(f.rate)||0, totalInstallments:Number(f.totalInstallments)||0, paidInstallments:Number(f.paidInstallments)||0})
    }
    setF({creditor:'',debtType:'Tarjeta',initial:'',balance:'',minPayment:'',dueDate:'',rate:'',totalInstallments:'',paidInstallments:'',project:'',ufDebt:false})
    setShow(false)
  }

  return (
    <div className="stack">
      <PageHeader title={t('debts.title')} sub={t('debts.sub')} />
      {/* F-23: el mismo control segmentado que Movimientos y Pagos fijos. */}
      <div data-tour="debt-direction">
        <SegmentedControl idBase="debts" label={t('debts.dir.label')} value={dir} onChange={setDir}
          options={[{ value: 'owe', label: t('debts.dir.owe') }, { value: 'owed', label: t('debts.dir.owed') }]} />
      </div>
      <div role="tabpanel" id={`debts-panel-${dir}`} aria-labelledby={`debts-tab-${dir}`} className="stack">
      {dir === 'owed' ? (
        <Receivables receivables={receivables} incomes={incomes} addDebt={addDebt} updateDebt={updateDebt} addIncome={addIncome}
          deleteWithUndo={deleteWithUndo} settings={settings} sym={sym} />
      ) : (<>
      <div className="kpi-row" data-tour="debt-kpis">
        <KPI label={t('debts.kpi.total')}       value={fmtMoney(totalBalance,sym)} />
        <KPI label={t('debts.kpi.minPay')} value={fmtMoney(totalMin,sym)} />
        <KPI label={t('debts.kpi.active')}    value={debts.length} />
        <KPI label={t('debts.kpi.paid')}      value={fmtMoney(totalPaid,sym)} color="green" />
      </div>
      {debts.some(d => (d.debtType || 'Tarjeta') === 'Tarjeta') && (
        <Suspense fallback={null}>
          <CardsView debts={debts} rules={recurring} incomes={incomes} expenses={expenses} sym={sym} updateDebt={updateDebt} showToast={showToast} />
        </Suspense>
      )}
      {(expenses || []).some(e => e?.inst) && (
        <Suspense fallback={null}>
          <InstallmentPlans expenses={expenses} sym={sym} />
        </Suspense>
      )}
      <div data-tour="debt-new"><Btn variant={show ? 'ghost' : 'primary'} onClick={() => setShow(s => !s)} aria-expanded={show}>{show ? t('debts.toggle.close') : t('debts.toggle.new')}</Btn></div>
      {show && (
        <Card>
          <CardHeader title={t('debts.new')} />
          {err && <Alert type="danger">{err}</Alert>}
          {isChile && ufValue > 0 && (
            <label style={{ display:'flex', alignItems:'flex-start', gap:8, fontSize:'var(--t-footnote)', color:'var(--tm)', cursor:'pointer', margin:'0 0 10px', lineHeight:1.4 }}>
              <input type="checkbox" checked={!!f.ufDebt} onChange={e => setF(p=>({...p, ufDebt:e.target.checked}))} style={{ width:16, height:16, flexShrink:0, marginTop:1 }} />
              <span style={{ minWidth:0 }}>{t('debts.uf.check')} <span style={{ fontSize:'var(--t-footnote)', color: ufIsFallback ? 'var(--amb)' : 'var(--th)', fontFamily: 'var(--sans)' }}>({t('debts.uf.rate', { v: '$'+Math.round(ufValue).toLocaleString(moneyLocale()) })}{ufIsFallback ? ' · ' + t('debts.uf.stale') : ''})</span></span>
            </label>
          )}
          <FormRow>
            <FormGroup label={t('debts.form.creditor')}><input type="text" value={f.creditor} placeholder={t('debts.form.creditorPh')} onChange={e => setF(p=>({...p,creditor:e.target.value}))} /></FormGroup>
            <FormGroup label={t('debts.form.type')}><SheetSelect value={f.debtType} onChange={e => setF(p=>({...p,debtType:e.target.value}))}>{DEBT_TYPES.map(tp => <option key={tp} value={tp}>{t('debts.type.'+tp)}</option>)}</SheetSelect></FormGroup>
          </FormRow>
          <FormRow>
            <FormGroup label={t('debts.form.balance', { currency: f.ufDebt ? 'UF' : (settings.currency||'CLP') })}><input type="number" inputMode="decimal" min="0" step="0.01" value={f.balance} placeholder={f.ufDebt ? 'ej. 2500.50' : '0'} onChange={e => setF(p=>({...p,balance:e.target.value}))} />{ufPreview(f.balance)}</FormGroup>
            <FormGroup label={f.ufDebt ? t('debts.form.initial') + ' (UF)' : t('debts.form.initial')}><input type="number" inputMode="decimal" min="0" step="0.01" value={f.initial} placeholder={f.ufDebt ? 'ej. 3000' : t('debts.form.initialPh')} onChange={e => setF(p=>({...p,initial:e.target.value}))} />{ufPreview(f.initial)}</FormGroup>
          </FormRow>
          <FormRow>
            <FormGroup label={f.ufDebt ? t('debts.form.minPay') + ' (UF)' : t('debts.form.minPay')}><input type="number" inputMode="decimal" min="0" step="0.01" value={f.minPayment} placeholder={f.ufDebt ? 'ej. 7.55' : '0'} onChange={e => setF(p=>({...p,minPayment:e.target.value}))} />{ufPreview(f.minPayment)}</FormGroup>
          </FormRow>
          <div style={{marginTop:8,marginBottom:8}}>
            <button type="button" onClick={() => setF(p=>({...p,_showExtra:!p._showExtra}))} aria-expanded={!!f._showExtra}
              style={{background:'none',border:'none',color:'var(--color-brand-text)',fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',cursor:'pointer',padding:0}}>
              {f._showExtra ? t('debts.form.less') : t('debts.form.more')}
            </button>
          </div>
          {f._showExtra && (
            <>
              <FormRow>
                <FormGroup label={t('debts.form.dueDate')}><input type="date" value={f.dueDate} onChange={e => setF(p=>({...p,dueDate:e.target.value}))} /></FormGroup>
                <FormGroup label={t('debts.form.rate')}><input type="number" inputMode="decimal" min="0" max="200" value={f.rate} placeholder="0" onChange={e => setF(p=>({...p,rate:e.target.value}))} /></FormGroup>
              </FormRow>
              <FormRow>
                <FormGroup label={t('debts.form.totalInst')}><input type="number" inputMode="decimal" min="0" value={f.totalInstallments} placeholder={t('debts.form.totalInstPh')} onChange={e => setF(p=>({...p,totalInstallments:e.target.value}))} /></FormGroup>
                <FormGroup label={t('debts.form.paidInst')}><input type="number" inputMode="decimal" min="0" value={f.paidInstallments} placeholder={t('debts.form.paidInstPh')} onChange={e => setF(p=>({...p,paidInstallments:e.target.value}))} /></FormGroup>
              </FormRow>
              <FormRow>
                <FormGroup label={t('debts.projectLabel')}>
                  <input type="text" list="fnos-debt-projects" value={f.project} placeholder={t('debts.projectPlaceholder')} onChange={e => setF(p=>({...p,project:e.target.value}))} />
                  {/* eslint-disable-next-line jsx-a11y/control-has-associated-label -- datalist suggestion: per HTML an option without text is labelled by its value, which is the project name itself */}
                  <datalist id="fnos-debt-projects">{knownProjects.map(n => <option key={n} value={n} />)}</datalist>
                </FormGroup>
              </FormRow>
            </>
          )}
          <div style={{display:'flex',gap:8}}>
            <Btn variant="primary" onClick={submit}>{t('debts.form.submit')}</Btn>
            <Btn variant="ghost" onClick={() => setShow(false)}>{t('common.cancel')}</Btn>
          </div>
        </Card>
      )}
      {debts.length === 0 && !show && (
        <EmptyState preview="debts" title={t('debts.empty')} cta={t('debts.emptyBtn')} onCta={() => setShow(true)} />
      )}
      {debts.map(d => {
        const paid      = Math.max(0, d.initial - d.balance)
        const prog      = d.initial > 0 ? paid/d.initial : 0
        const totalInst = Number(d.totalInstallments)||0
        const paidInst  = Number(d.paidInstallments)||0
        const pendInst  = totalInst > 0 ? Math.max(0,totalInst-paidInst) : 0
        const instProg  = totalInst > 0 ? paidInst/totalInst : 0
        // Meses restantes considerando el interés (coincide con el simulador).
        // Si el pago mínimo no cubre el interés, la deuda no se amortiza → null.
        const monthsLeft = (() => {
          if (d.minPayment > 0 && d.balance > 0) {
            const r = monthlyRate(d)
            if (r <= 0) return Math.ceil(d.balance / d.minPayment)
            if (d.minPayment <= d.balance * r) return null  // no converge
            return Math.ceil(-Math.log(1 - (r * d.balance) / d.minPayment) / Math.log(1 + r))
          }
          return pendInst > 0 ? pendInst : 0
        })()
        // Meses calendario reales, no monthsLeft*30 días — ese redondeo se
        // acumulaba hasta ~9 meses de error en deudas largas (600 meses).
        const finDate   = monthsLeft > 0
          ? monthsAheadFirstDay(new Date(), monthsLeft).toLocaleDateString(dateLocale(),{month:'short',year:'numeric'})
          : null
        return (
          <Card key={d.id}>
            <div style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:'4px 8px',marginBottom:6}}>
              <div style={{fontSize:'var(--t-subhead)',fontWeight:600,color:'var(--tx)',display:'flex',alignItems:'center',gap:6,minWidth:0,flex:'1 1 220px'}}>
                <span className="fos-tag" style={{ flexShrink: 0 }}>{t('debts.type.'+(d.debtType || 'Tarjeta'))}</span>
                <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.creditor}</span>
              </div>
              <div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap',justifyContent:'flex-end',marginLeft:'auto'}}>
                {d.rate > 0 && <Badge color="red">{t('chart.debt.rate', { rate: fmtPctPoints(d.rate) })}</Badge>}
                {Number(d.ufBalance) > 0 && <Badge color="amber">UF</Badge>}
                {(d.project||'').trim() && <Badge color="green"><Building2 size={11} strokeWidth={1.7} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 3 }} />{d.project}</Badge>}
                {d.balance > 0 && d.minPayment > 0 && confirmPay !== d.id && (
                  <button onClick={() => setConfirmPay(d.id)}
                    style={{fontSize:'var(--t-footnote)',padding:'2px 12px',minHeight:44,borderRadius:8,border:0,whiteSpace:'nowrap',background:'rgba(10,92,62,.08)',color:'var(--grn)',cursor:'pointer',fontFamily:'var(--sans)',fontWeight:600}}>
                    {t('debts.card.payBtn')}
                  </button>
                )}
                {d.balance <= 0 && <span style={{fontSize:'var(--t-caption)',padding:'2px 8px',borderRadius:4,background:'var(--pos-bg)',color:'var(--pos)',fontFamily: 'var(--sans)'}}>{t('debts.card.settled')}</span>}
                <button type="button" onClick={() => setMenuId(d.id)} aria-haspopup="dialog" aria-label={t('debts.menu.open', { name: d.creditor })} title={t('debts.menu.open', { name: d.creditor })}
                  style={{background:'none',border:'none',color:'var(--tm)',cursor:'pointer',minWidth:44,minHeight:44,display:'inline-flex',alignItems:'center',justifyContent:'center',borderRadius:'var(--r-pill)'}}>
                  <Ellipsis size={18} strokeWidth={1.7} aria-hidden="true" />
                </button>
              </div>
            </div>
            {confirmPay === d.id && (
              <div style={{display:'flex',alignItems:'center',gap:10,padding:'8px 12px',marginBottom:8,background:'rgba(10,92,62,.06)',borderRadius:6,border: 0,flexWrap:'wrap'}}>
                <span style={{fontSize:'var(--t-footnote)',color:'var(--tx)',fontFamily: 'var(--sans)',flex:1}}>
                  {t('debts.card.confirmPay', { amt: m(fmtMoneyRaw(nextPaymentAmount(d), sym)), creditor: d.creditor })}
                </span>
                <div style={{display:'flex',gap:6}}>
                  <Btn variant="ghost" size="sm" onClick={() => handleRegisterPayment(d)} style={{color:'var(--tx)',fontWeight:600,borderColor:'var(--tm)'}}>{t('debts.card.confirm')}</Btn>
                  <Btn variant="ghost" size="sm" onClick={() => setConfirmPay(null)}>{t('common.cancel')}</Btn>
                </div>
              </div>
            )}
            {payMsg?.id === d.id && (
              <div style={{fontSize:'var(--t-footnote)',color:'var(--pos)',fontFamily: 'var(--sans)',marginBottom:6,padding:'4px 8px',background:'var(--pos-bg)',borderRadius:4}}>{payMsg.text}</div>
            )}
            {!(d.project||'').trim() && knownProjects.length > 0 && (
              linkingId === d.id ? (
                <div style={{marginBottom:8,padding:'8px 10px',background: 'var(--fill)',border: 0,borderRadius:6}}>
                  <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:6,lineHeight:1.5}}>{t('debts.linkProjectHint')}</div>
                  <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                    <input type="text" list="fnos-debt-projects" value={linkValue} placeholder={t('debts.projectPlaceholder')}
                      onChange={e=>setLinkValue(e.target.value)}
                      style={{flex:1,minWidth:160,padding:'5px 9px',fontSize:'var(--t-footnote)',borderRadius:6,border:'.5px solid var(--brd2)',background:'var(--bg)',color:'var(--tx)'}}/>
                    <Btn variant="ghost" size="sm" style={{color:'var(--tx)',fontWeight:600,borderColor:'var(--tm)'}} aria-label={t('debts.card.confirmLink')} onClick={async()=>{ if(linkValue.trim()){ await updateDebt({...d, project:linkValue.trim()}); setLinkingId(null); setLinkValue('') } }}><Check size={16} strokeWidth={2} aria-hidden="true" /></Btn>
                    <Btn variant="ghost" size="sm" aria-label={t('common.cancel')} onClick={()=>{setLinkingId(null);setLinkValue('')}}><X size={16} strokeWidth={1.8} aria-hidden="true" /></Btn>
                  </div>
                </div>
              ) : (
                <button onClick={()=>{setLinkingId(d.id);setLinkValue('')}}
                  style={{marginBottom:8,background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)',border: 0,borderRadius:6,padding:'4px 10px',fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--tx)',cursor:'pointer'}}>
                  {t('debts.linkProject')}
                </button>
              )
            )}
            <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginBottom:8}}>
              {Number(d.ufBalance) > 0
                ? <>{t('debts.uf.balance', { uf: m(d.ufBalance.toLocaleString(moneyLocale(), { maximumFractionDigits: 2 })), clp: fmtMoney(d.balance,sym) })}{d.ufMinPayment > 0 ? t('debts.uf.installment', { uf: m(d.ufMinPayment.toLocaleString(moneyLocale(), { maximumFractionDigits: 2 })), clp: fmtMoney(d.minPayment,sym) }) : ''}{dueText(d)}</>
                : <>{t('debts.card.balance', { v: fmtMoney(d.balance,sym) })}{d.minPayment ? t('debts.card.installment', { v: fmtMoney(d.minPayment,sym) }) : ''}{dueText(d)}</>
              }
            </div>
            <div style={{marginBottom:8}}>
              <div style={{display:'flex',justifyContent:'space-between',fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)',marginBottom:3}}>
                <span>{t('debts.card.progressAmt')}</span><span>{t('debts.card.paidPct', { pct: fmtPct(prog) })}</span>
              </div>
              <ProgressBar value={paid} max={d.initial} color="green" height={5} label={`${t('debts.card.progressAmt')}: ${t('debts.card.paidPct', { pct: fmtPct(prog) })}`}/>
              <div style={{display:'flex',justifyContent:'space-between',marginTop:3,fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)'}}>
                <span>{t('debts.card.paidLb', { v: fmtMoney(paid,sym) })}{Number(d.ufInitial) > 0 && Number(d.ufBalance) >= 0 ? ' · ' + t('debts.uf.paid', { uf: m((d.ufInitial - d.ufBalance).toLocaleString(moneyLocale(), { maximumFractionDigits: 2 })) }) : ''}</span><span>{t('debts.card.initialLb', { v: fmtMoney(d.initial,sym) })}</span>
              </div>
            </div>
            {totalInst > 0 && (
              <div style={{marginBottom:8}}>
                <div style={{display:'flex',justifyContent:'space-between',fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)',marginBottom:3}}>
                  <span>{t('debts.card.installments')}</span><span>{paidInst}/{totalInst}</span>
                </div>
                <div style={{height:5,background:'var(--brd)',borderRadius:3,overflow:'hidden'}}>
                  <div style={{height:'100%',width:`${Math.min(instProg*100,100)}%`,background:'var(--pos)',borderRadius:3,transition:'.3s'}}/>
                </div>
                <div style={{display:'flex',justifyContent:'space-between',marginTop:3,fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)'}}>
                  <span style={{color:'var(--pos)'}}>{t('debts.card.instPaid', { n: paidInst })}</span>
                  <span style={{color:'var(--amb)'}}>{t('debts.card.instPending', { n: pendInst })}</span>
                </div>
              </div>
            )}
            {/* D4: el mínimo no cubre el interés; antes la tarjeta no decía nada. */}
            {monthsLeft === null && (
              <div style={{marginTop:6,padding:'8px 10px',borderRadius:6,background:'var(--warn-bg)',fontSize:'var(--t-footnote)',fontFamily:'var(--sans)',color:'var(--tx)',lineHeight:1.5}}>
                {t('debts.card.minNotInterest')}
              </div>
            )}
            {monthsLeft > 0 && (
              <div style={{marginTop:6,padding:'8px 10px',borderRadius:6,background:'var(--accent-bg)',border: 0,display:'flex',gap:16,flexWrap:'wrap'}}>
                <div><div style={{fontSize: 'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)', fontWeight: 600,marginBottom:2}}>{t('debts.card.monthsLeft')}</div><div style={{fontSize:'var(--t-headline)',fontWeight:700,color:'var(--tx)',fontFamily: 'var(--num)'}}>{monthsLeft}</div></div>
                {finDate && <div><div style={{fontSize: 'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)', fontWeight: 600,marginBottom:2}}>{t('debts.card.estEnd')}</div><div style={{fontSize:'var(--t-headline)',fontWeight:700,color:'var(--tx)',fontFamily: 'var(--num)'}}>{finDate}</div></div>}
              </div>
            )}
          </Card>
        )
      })}
      {debts.length > 0 && <ProGate featureKey="debts.sim.proFeature"><DebtPayoffSimulator debts={debts} sym={sym} /></ProGate>}
      {/* Barrido 30-nov: el resumen repite las cifras de las tarjetas de arriba; queda plegado. */}
      {debts.length > 0 && <NoteFold label={t('debts.progressFold')}><DebtProgressList debts={debts} sym={sym} dueOf={dueOf} /></NoteFold>}
      </>)}
      </div>

      {(() => {
        const md = menuId ? debts.find(x => x.id === menuId) : null
        return (
          <Sheet open={!!md} onClose={() => setMenuId(null)} ariaLabel={md ? t('debts.menu.title', { name: md.creditor }) : ''}>
            {md && (
              <>
                <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--display)', fontSize: 'var(--t-title-2)', fontWeight: 600, color: 'var(--tx)', overflowWrap: 'break-word' }}>{md.creditor}</h2>
                <FormGroup label={t('debts.form.type')}>
                  <SheetSelect value={md.debtType || 'Tarjeta'} onChange={e => updateDebt({ ...md, debtType: e.target.value })}>
                    {DEBT_TYPES.map(tp => <option key={tp} value={tp}>{t('debts.type.'+tp)}</option>)}
                  </SheetSelect>
                </FormGroup>
                <Btn variant="ghost" style={{ color: 'var(--neg)', marginTop: 8 }}
                  onClick={() => { setMenuId(null); deleteWithUndo('debts', md, t('common.deleted'), t('common.undo')) }}>
                  {t('debts.card.delete')}
                </Btn>
              </>
            )}
          </Sheet>
        )
      })()}
    </div>
  )
}
