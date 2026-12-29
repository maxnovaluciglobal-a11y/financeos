// src/pages/Reports/index.jsx — v1.5
import { Suspense, lazy, useMemo, useState } from 'react'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { pdf } from '@react-pdf/renderer'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { pricingUrl } from '../../utils/landingUrls.js'
import { KPI, Card, CardHeader, Alert, Empty, PageHeader } from '../../components/ui/index.jsx'
import NoteFold from '../../components/ui/NoteFold.jsx'
import { fmtMoney as fmtMoneyRaw, fmtPct, dateLocale, currentMonth, monthShortName, catName, subLabel, currencySymbol, fmtAxis, fmtSignedMoney, fmtPctPoints, localDateStr } from '../../utils/index.js'
import { ReportsDisclaimer } from '../../components/legal/MicroCopy.jsx'
import { pendingDebtMonthly } from '../../utils/personal.js'
import { effectiveBudgetLimits } from '../../utils/budgets.js'
import { useNetWorth } from '../../hooks/useNetWorth.js'
import { monthLabel } from '../shared/constants.js'
import MonthSelector from '../shared/MonthSelector.jsx'
import MoneyFlow from '../../components/charts/MoneyFlow.jsx'
import CategoryDonut from '../../components/charts/CategoryDonut.jsx'
import useSubscriptionMetrics from '../../hooks/useSubscriptionMetrics.js'
import ReportPDF from './ReportPDF.jsx'
import { evaluateCoach, calcCoachMetrics } from '../../data/coachRules.js'
import ProGate from '../../components/ui/ProGate.jsx'
import { usePlan } from '../../hooks/usePlan.js'
import Money, { useMoney } from '../../components/Money.jsx'
import {
  ComposedChart, LineChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  Area, ReferenceLine, ResponsiveContainer, Legend,
} from 'recharts'
import ChartTooltip, { AXIS_TICK, GRID, PREV_LINE } from '../../components/charts/ChartTooltip.jsx'
import { totalForMonth, cumulativeByDay, prevMonthKey } from '../../utils/chartSeries.js'
import { canShowWebCheckout } from '../../native/storePolicy.js'
import { sumAmounts, roundCents, savingGoal, meetsSavingGoal } from '../../utils/monthFigures.js'
import { monthPlan } from '../../utils/recurring.js'
import { reportOverBudget, reportFlow, spendingPlanRows } from './reportsModel.js'
import { monthLeft, monthSavingRate, savingRateText } from '../../utils/monthLeft.js'
import { saveBlob } from '../../native/saveFile.js'
import { wantsShareOfIncome, WANTS } from '../../core/finance/policy.js'
import { openQuickAdd } from '../../components/quickAddBus.js'
// «Tu año en moyiq» (2.5): del 1-dic al 31-ene, siempre a mano desde Reportes.
const YearStoryEntry = lazy(() => import('../../components/recap/YearStoryEntry.jsx'))

export default function Reports({ setPage }) {
  const { t, lang } = useT()
  const { incomes: _incAll, expenses: _expAll, budgets, debts: allDebts, subscriptions: allSubs, settings, recurring: rules, setAsides: ctxSetAsides } = useApp()
  const incomes = (_incAll || []).filter(r => !r?.inv)   // reporte personal: excluye inversión
  const expenses = (_expAll || []).filter(r => !r?.inv)
  const sym        = currencySymbol(settings.currency, settings.language)
  // Ocultar montos (T13): fmtMoney enmascara en pantalla; el PDF (ReportPDF.jsx)
  // usa su propio formateo y siempre lleva las cifras reales.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))
  const subMetrics = useSubscriptionMetrics()
  const { isPro }  = usePlan()
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfError, setPdfError] = useState(null)
  const activeMonth = settings.activeMonth || currentMonth()

  // Patrimonio neto (stock a HOY) — cálculo compartido con la página Patrimonio
  // Misma cifra que Patrimonio y Modo Asesor (lo registrado + Inversiones).
  const { nw } = useNetWorth()

  async function downloadPDF() {
    setPdfLoading(true)
    setPdfError(null)
    try {
      const data = {
        sym, month: activeMonth, monthLabel: monthLabel(activeMonth),
        totalIncome, totalExpense, totalSubs, totalDebt, balance, savingRate,
        savingGoalPct: goal * 100,
        necesidad, deseos, expByCat, trendData, overBudget,
        currency: settings.currency || 'CLP',
        netWorth: nw.hasData ? nw : null,
        generatedAt: new Date().toLocaleDateString(dateLocale(), { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }),
        lang,
      }
      const blob = await pdf(<ReportPDF data={data} />).toBlob()
      // AND-2: en la app nativa <a download> no guarda nada.
      await saveBlob(blob, `moyiq-${t('rpdf.filename').toLowerCase()}-${activeMonth}.pdf`)
    } catch (e) {
      console.error('PDF error:', e)
      setPdfError(t('adv.pdf.error'))
    } finally {
      setPdfLoading(false)
    }
  }

  const mIncomes    = useMemo(() => incomes.filter(r => r.date?.startsWith(activeMonth)), [incomes, activeMonth])
  const mExpenses   = useMemo(() => expenses.filter(r => r.date?.startsWith(activeMonth)), [expenses, activeMonth])

  const totalIncome  = useMemo(() => sumAmounts(mIncomes), [mIncomes])
  const totalExpense = useMemo(() => sumAmounts(mExpenses), [mExpenses])
  const totalSubs    = useMemo(() => (Array.isArray(allSubs)?allSubs:[]).filter(s=>s?.status==='active').reduce((s,sub) => {
    const amt=Number(sub.amount)||0, f=sub.frequency||'monthly'
    if(f==='annual'||f==='anual') return s+amt/12
    if(f==='quarterly') return s+amt/3
    if(f==='weekly') return s+amt*4.33
    return s+amt
  }, 0), [allSubs])
  // Solo deudas personales y sin duplicar cuotas ya registradas como gasto del mes
  const totalDebt    = useMemo(() => pendingDebtMonthly(allDebts, mExpenses), [allDebts, mExpenses])
  const balance      = roundCents(totalIncome - totalExpense)              // Balance neto = ingresos − gastos
  // ENG-N6: solo las suscripciones que faltan este mes; las ya cobradas son
  // gasto real y ya están en totalExpense.
  const plan         = useMemo(() => monthPlan(rules || [], activeMonth, { incomes: _incAll || [], expenses: _expAll || [], today: localDateStr() }), [rules, activeMonth, _incAll, _expAll])
  // "Te queda" del Inicio (QA I7): ingresos − gastos − apartado − fijos por
  // pagar (deudas, suscripciones y demás fijos del plan), la misma función.
  const month        = useMemo(() => monthLeft({ incomes, expenses, setAsides: ctxSetAsides, month: activeMonth, plan, today: localDateStr() }), [incomes, expenses, ctxSetAsides, activeMonth, plan])
  const flow         = useMemo(() => reportFlow(month), [month])
  const freeFlow     = month.left
  // La tasa de ahorro de toda la app (utils/monthLeft.js, QA I3).
  const savingRate   = useMemo(() => monthSavingRate({ incomes, expenses, setAsides: ctxSetAsides, month: activeMonth }), [incomes, expenses, ctxSetAsides, activeMonth])
  const necesidad    = useMemo(() => sumAmounts(mExpenses.filter(r=>r.type==='Necesidad')), [mExpenses])
  const deseos       = useMemo(() => sumAmounts(mExpenses.filter(r=>r.type==='Deseo')), [mExpenses])
  const expByCat     = useMemo(() => { const m={}; mExpenses.forEach(e=>{m[e.category]=(m[e.category]||0)+(Number(e.amount)||0)}); return m }, [mExpenses])
  // Límite EFECTIVO (con rollover si está activo) — mismo cálculo que la página
  // Presupuestos. Antes usaba b.limit crudo: con rollover activo, Presupuestos
  // podía decir "dentro del límite" mientras Reportes decía "excedido" para la
  // misma categoría el mismo mes.
  const effLimits    = useMemo(() => effectiveBudgetLimits({ budgets, expenses, activeMonth, settings }), [budgets, expenses, activeMonth, settings])
  const overBudget   = useMemo(() => reportOverBudget({ budgets, expByCat, limits: effLimits }), [budgets, expByCat, effLimits])
  // V-G2-F1: la meta de ahorro es la que eligió la persona (también un 0 %).
  const goal         = savingGoal(settings)
  const goalPts      = goal * 100
  const atGoal       = meetsSavingGoal(savingRate, goal)
  const neededToSave = Math.max(0, totalIncome*goal-Math.max(0,balance))

  const trendData = useMemo(() => {
    const months = []
    for (let i=5; i>=0; i--) {
      const base=new Date(); const d=new Date(base.getFullYear(), base.getMonth()-i, 1)
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
      const lbl=monthShortName(d.getMonth())
      const inc=incomes.filter(r=>r.date?.startsWith(key)).reduce((s,r)=>s+r.amount,0)
      const exp=expenses.filter(r=>r.date?.startsWith(key)).reduce((s,r)=>s+r.amount,0)
      // Período anterior (UI-M6): el mismo mes de la ventana de 6 meses previa.
      const pd=new Date(base.getFullYear(), base.getMonth()-i-6, 1)
      const pkey=`${pd.getFullYear()}-${String(pd.getMonth()+1).padStart(2,'0')}`
      const pinc=totalForMonth(incomes, pkey), pexp=totalForMonth(expenses, pkey)
      months.push({mes:lbl, Ingresos:inc, Gastos:exp, Ahorro:Math.max(0,inc-exp), GastosPrev:pexp, AhorroPrev:Math.max(0,pinc-pexp)})
    }
    return months
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomes, expenses, settings.language])

  const coachSignals = useMemo(() => {
    if (mIncomes.length === 0 && mExpenses.length === 0) return []
    const metrics = calcCoachMetrics({ incomes, expenses, budgets, debts: allDebts, goals: [], subs: allSubs, settings, plan })
    return evaluateCoach(metrics, t)
  }, [incomes, expenses, budgets, allDebts, allSubs, settings, mIncomes.length, mExpenses.length, t, plan])


  const axisStyle = AXIS_TICK
  const gridStyle = GRID
  const money = (v) => fmtMoney(v, sym)
  const hasPrevExp = trendData.some(d => d.GastosPrev > 0)
  const hasPrevSav = trendData.some(d => d.AhorroPrev > 0)
  // Gasto acumulado del mes contra el mes anterior (UI-M6, Tremor "from X").
  const cumData = cumulativeByDay(expenses, activeMonth)
  const cumHasData = cumData.some(d => (d.current || 0) > 0 || d.currentPrev > 0)
  const prevMonthName = monthLabel(prevMonthKey(activeMonth))

  return (
    <div className="stack">
      <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:8}}>
        <PageHeader title={t('reports.title')} sub={t('reports.sub', { month: monthLabel(activeMonth) })} />
        <MonthSelector incomes={incomes} expenses={expenses} />
        {pdfError && <Alert type="danger">{pdfError}</Alert>}
        {isPro ? (
          <button
            onClick={downloadPDF}
            disabled={pdfLoading}
            style={{
              marginLeft:'auto', display:'flex', alignItems:'center', gap:6,
              minHeight:44, padding:'7px 14px', borderRadius:'var(--r)', border:'.5px solid ' + (pdfLoading ? 'var(--brd2)' : 'var(--btn-primary-bg)'),
              // Primario de marca (tokens --btn-primary-*: morado con texto blanco).
              background: pdfLoading ? 'var(--sur2)' : 'var(--btn-primary-bg)', color: pdfLoading ? 'var(--th)' : 'var(--btn-primary-fg)',
              fontFamily:'var(--sans)', fontWeight:600, fontSize:'var(--t-subhead)', cursor: pdfLoading ? 'wait' : 'pointer',
              transition:'.2s', flexShrink:0,
            }}
          >
            {pdfLoading ? t('reports.pdf.generating') : t('reports.pdf.download')}
          </button>
        ) : canShowWebCheckout() ? (
          <a
            href={pricingUrl(lang)}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              marginLeft:'auto', display:'flex', alignItems:'center', gap:6,
              padding:'7px 14px', borderRadius:8, border:'.5px solid var(--amb)',
              background:'rgba(245,166,35,.08)', color:'var(--amb)',
              fontFamily: 'var(--num)', fontWeight:700, fontSize:'var(--t-footnote)',
              textDecoration:'none', flexShrink:0, whiteSpace:'nowrap',
            }}
          >
            <InlineIcon kind="pdf" size={13} />{t('reports.pdf.pro')}
          </a>
        ) : null}
      </div>
      <Suspense fallback={null}><YearStoryEntry /></Suspense>
      <div className="kpi-row" data-tour="rep-kpis">
        <KPI label={t('reports.kpi.balance')}  value={m(fmtSignedMoney(balance,sym))} color={balance>=0?'green':'red'} alert={balance<0 ? t('ui.state.overdrawn') : undefined} sub={(month.pendingFixed + month.setAside > 0) ? t('reports.kpi.afterFixed', { v: m(fmtSignedMoney(freeFlow,sym)) }) : t('reports.kpi.incMinusExp')} />
        <KPI label={t('reports.kpi.savingRate')}   value={savingRateText(savingRate, fmtPct, t)} color={atGoal?'green':savingRate>=0?'amber':'red'} sub={t('reports.kpi.goal', { pct: fmtPct(goal, { decimals: 0 }) })} />
        <KPI label={t('reports.kpi.income')}      value={fmtMoney(totalIncome,sym)} />
        <KPI label={t('reports.kpi.subs')} value={fmtMoney(totalSubs,sym)} sub={t('reports.kpi.subsSub')} />
        <KPI label={t('reports.kpi.expenses')}        value={fmtMoney(totalExpense,sym)} />
      </div>
      <div className="grid2">
        <Card data-tour="rep-flow">
          <CardHeader title={t('reports.chart.flow')} />
          <MoneyFlow flow={flow} sym={sym} />
        </Card>
        <Card>
          <CardHeader title={t('reports.chart.byCat')} />
          <CategoryDonut records={mExpenses} sym={sym} maxCategories={6} />
        </Card>
        <Card>
          <CardHeader title={t('reports.rule.title')} />
          {/* La regla, plegada (texto-ux P3): cada fila ya dice su máximo. */}
          <NoteFold label={t('reports.rule.how')} testId="reports-rule-how"><p>{t('reports.rule.sub')}</p></NoteFold>
          {totalIncome === 0 ? <Empty text={t('reports.rule.empty')} cta={t('empty.incomeCta')} onCta={() => openQuickAdd('income')} /> : (() => {
            // D1: plan de gasto consciente, la misma cuenta que el PDF (reportsModel.js).
            // QA I7: suma 100 % (las cuotas de deuda cuentan cuando se pagan, como gasto).
            const COLOR = { payFirst: 'var(--blu)', fixed: 'var(--grn)', guiltFree: 'var(--amb)' }
            const rules = spendingPlanRows({ income: totalIncome, spent: totalExpense, wants: deseos, savingsRate: goal })
              .map(r => ({ ...r, label: t(`reports.rule.${r.id}`), color: COLOR[r.id], max: r.limit * 100 }))
            return (
              <div style={{display:'flex',flexDirection:'column',gap:14}}>
                {rules.map(r => {
                  const actualPct = r.share * 100
                  const ok = r.ok
                  return (
                    <div key={r.label}>
                      <div style={{display:'flex',justifyContent:'space-between',marginBottom:4,fontSize:'var(--t-footnote)'}}>
                        <span style={{fontWeight:600}}>{r.label}</span>
                        <span style={{fontFamily: 'var(--sans)',color:ok?'var(--pos)':'var(--neg)',fontSize:'var(--t-footnote)'}}>{t(r.kind === 'min' ? 'reports.rule.minPct' : 'reports.rule.idealPct', { actual: fmtPct(actualPct / 100), max: fmtPct(r.max / 100, { decimals: 0 }), mark: '' }).trim()} <InlineIcon kind={ok ? 'ok' : 'alert'} size={12} /></span>
                      </div>
                      <div style={{height:8,background:'var(--sur3)',borderRadius:4,overflow:'hidden'}}>
                        <div style={{height:'100%',width:'100%',transform:`scaleX(${r.max > 0 ? Math.min(actualPct/r.max,1) : 1})`,transformOrigin:'left',background:ok?r.color:'var(--red)',borderRadius:4,transition:'transform .4s'}}/>
                      </div>
                      <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',marginTop:2,display:'flex',justifyContent:'space-between'}}>
                        <span><Money>{fmtMoney(r.actual,sym)}</Money></span><span>{t(r.kind === 'min' ? 'reports.rule.min' : 'reports.rule.ideal', { v: fmtMoney(r.ideal,sym) })}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
        </Card>
        <Card>
          <CardHeader title={t('reports.trend.title')} />
          {trendData.every(d=>d.Ingresos===0&&d.Gastos===0) ? <Empty text={t('reports.trend.empty')} /> : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <ComposedChart accessibilityLayer={false} data={trendData} barGap={4} barCategoryGap="30%">
                  <CartesianGrid {...gridStyle}/>
                  <XAxis dataKey="mes" tick={axisStyle} axisLine={false} tickLine={false}/>
                  <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={v=>m(fmtAxis(v))}/>
                  <RTooltip cursor={{ fill: 'var(--grn-tint)' }} content={<ChartTooltip format={money}/>}/>
                  <Legend iconType="square" iconSize={8} wrapperStyle={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--chart-axis)',paddingTop:8}}/>
                  <Bar dataKey="Ingresos" name={t('reports.trend.income')} fill="var(--chart-income)" radius={[2,2,0,0]}/>
                  <Bar dataKey="Gastos"   name={t('reports.trend.expenses')} fill="var(--chart-expense)" radius={[2,2,0,0]}/>
                  {hasPrevExp && <Line dataKey="GastosPrev" name={t('chart.expensesPrev')} type="monotone" legendType="plainline" {...PREV_LINE}/>}
                </ComposedChart>
              </ResponsiveContainer>
              {/* recharts no expone los datos del gráfico a un lector de pantalla —
                  esta tabla tiene la misma información, oculta solo visualmente. */}
              <div className="sr-only"><table>
                <caption>{t('reports.trend.title')}</caption>
                <thead><tr><th scope="col">{t('common.month')}</th><th scope="col">{t('reports.trend.income')}</th><th scope="col">{t('reports.trend.expenses')}</th></tr></thead>
                <tbody>{trendData.map(d => <tr key={d.mes}><th scope="row">{d.mes}</th><td><Money>{fmtMoney(d.Ingresos,sym)}</Money></td><td><Money>{fmtMoney(d.Gastos,sym)}</Money></td></tr>)}</tbody>
              </table></div>
            </>
          )}
        </Card>
      </div>
      {cumHasData && (
        <Card>
          <CardHeader title={t('reports.cum.title')} />
          <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily:'var(--sans)',marginTop:-6,marginBottom:10}}>{t('reports.cum.sub', { prev: prevMonthName })}</div>
          <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={180}>
            <LineChart accessibilityLayer={false} data={cumData}>
              <CartesianGrid {...gridStyle}/>
              <XAxis dataKey="day" tick={axisStyle} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18}/>
              <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={v=>m(fmtAxis(v))} width={48}/>
              <RTooltip content={<ChartTooltip format={money} labelFormat={(d) => t('reports.cum.day', { d })}/>}/>
              <Legend iconType="plainline" iconSize={14} wrapperStyle={{fontSize:'var(--t-footnote)',fontFamily:'var(--sans)',color:'var(--chart-axis)',paddingTop:8}}/>
              <Line dataKey="current" name={monthLabel(activeMonth)} type="monotone" stroke="var(--chart-expense)" strokeWidth={2} dot={false} connectNulls={false}/>
              <Line dataKey="currentPrev" name={prevMonthName} type="monotone" {...PREV_LINE}/>
            </LineChart>
          </ResponsiveContainer>
          </div>
          <div className="sr-only"><table>
            <caption>{t('reports.cum.title')}</caption>
            <thead><tr><th scope="col">{t('reports.cum.dayCol')}</th><th scope="col">{monthLabel(activeMonth)}</th><th scope="col">{prevMonthName}</th></tr></thead>
            <tbody>{cumData.filter(d => d.day % 5 === 0 || d.day === 1 || d.day === cumData.length).map(d => <tr key={d.day}><th scope="row">{d.day}</th><td>{d.current == null ? '—' : <Money>{fmtMoneyRaw(d.current,sym)}</Money>}</td><td><Money>{fmtMoneyRaw(d.currentPrev,sym)}</Money></td></tr>)}</tbody>
          </table></div>
        </Card>
      )}
      <Card>
        <CardHeader title={t('reports.savings.title')} />
        {trendData.every(d=>d.Ahorro===0) ? <Empty text={t('reports.savings.empty')} /> : (
          <>
            <ResponsiveContainer width="100%" height={160}>
              <ComposedChart accessibilityLayer={false} data={trendData}>
                <defs>
                  <linearGradient id="ahorroGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="var(--chart-net)" stopOpacity={0.16}/>
                    <stop offset="95%" stopColor="var(--chart-net)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridStyle}/>
                <XAxis dataKey="mes" tick={axisStyle} axisLine={false} tickLine={false}/>
                <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={v=>m(fmtAxis(v))}/>
                <RTooltip content={<ChartTooltip format={money}/>}/>
                <ReferenceLine y={0} stroke="var(--brd2)"/>
                <Area type="monotone" dataKey="Ahorro" name={t('reports.savings.series')} stroke="var(--chart-net)" strokeWidth={2} fill="url(#ahorroGrad)"/>
                {hasPrevSav && <Line dataKey="AhorroPrev" name={t('chart.savingsPrev')} type="monotone" {...PREV_LINE}/>}
              </ComposedChart>
            </ResponsiveContainer>
            <div className="sr-only"><table>
              <caption>{t('reports.savings.title')}</caption>
              <thead><tr><th scope="col">{t('common.month')}</th><th scope="col">{t('reports.savings.series')}</th></tr></thead>
              <tbody>{trendData.map(d => <tr key={d.mes}><th scope="row">{d.mes}</th><td><Money>{fmtMoney(d.Ahorro,sym)}</Money></td></tr>)}</tbody>
            </table></div>
          </>
        )}
      </Card>
      <Card data-tour="rep-reco">
        <CardHeader title={t('reports.reco.title')} />
        <div style={{display:'flex',flexDirection:'column',gap:8}}>
          {totalIncome===0
            ? <Alert type="info">{t('reports.reco.empty')}</Alert>
            : atGoal
              ? <Alert type="ok">{t('reports.reco.aboveGoal', { rate: savingRateText(savingRate, fmtPct, t), goal: fmtPctPoints(goalPts) })}</Alert>
              : <Alert type="warn">{balance<0 ? t('reports.reco.belowGoal.reduce', { rate: savingRateText(savingRate, fmtPct, t), goal: fmtPctPoints(goalPts), v: fmtMoney(-balance+totalIncome*goal,sym) }) : t('reports.reco.belowGoal.save', { rate: fmtPct(savingRate), goal: fmtPctPoints(goalPts), v: fmtMoney(neededToSave,sym) })}</Alert>
          }
          {overBudget.length>0
            ? <Alert type="danger">{t('reports.reco.overBudget', { cats: overBudget.map(b=>catName(b.category, lang)).join(', ') })}</Alert>
            : budgets.length>0 && <Alert type="ok">{t('reports.reco.budgetsOk')}</Alert>
          }
          {/* Sobre el INGRESO, como dice el texto (antes dividía por el gasto) y solo si pasa el máximo. */}
          {deseos>0 && wantsShareOfIncome({ wants: deseos, income: totalIncome }) > WANTS.maxIncomePct && <Alert type="warn">{t('reports.reco.wants', { v: fmtMoney(deseos,sym), pct: fmtPct(wantsShareOfIncome({ wants: deseos, income: totalIncome })) })}</Alert>}
        </div>
      </Card>
      {subMetrics.count > 0 && (
        <Card>
          <CardHeader title={t('reports.subs.title')} />
          <div style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)',marginBottom:12}}>{t('reports.subs.note')}</div>
          <div style={{display:'flex',gap:10,flexWrap:'wrap',marginBottom:12}}>
            {[
              {lb:t('reports.subs.monthly'),v:fmtMoney(subMetrics.monthly,sym)},
              {lb:t('reports.subs.annual'),  v:fmtMoney(subMetrics.annual,sym)},
              {lb:t('reports.subs.count'),     v:`${subMetrics.count}`},
              ...(subMetrics.monthlyIncome>0?[{lb:t('reports.subs.pctIncome'),v:fmtPct(subMetrics.pct)}]:[]),
            ].map(m=>(
              <div key={m.lb} style={{flex:'1 1 110px',background: 'var(--fill)',borderRadius:6,padding:'8px 10px',border: 0}}>
                <div style={{fontSize: 'var(--t-footnote)',fontFamily: 'var(--sans)', fontWeight: 600,color:'var(--th)',marginBottom:2}}>{m.lb}</div>
                <div style={{fontSize:'var(--t-headline)',fontWeight:700,fontFamily: 'var(--num)',color:'var(--tx)'}}>{m.v}</div>
              </div>
            ))}
          </div>
          {subMetrics.byCategory.length>0 && (
            <div style={{marginBottom:12}}>
              <div style={{fontSize: 'var(--t-footnote)',fontFamily: 'var(--sans)', fontWeight: 600,color:'var(--th)',marginBottom:7}}>{t('reports.subs.byCat')}</div>
              {subMetrics.byCategory.map(([cat,data])=>(
                <div key={cat} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',borderBottom:'.5px solid var(--brd)',fontSize:'var(--t-footnote)'}}>
                  <span style={{color:'var(--tm)'}}>{subLabel(cat, lang)}</span>
                  <span style={{fontFamily: 'var(--sans)',color:'var(--tx)'}}>{t(data.count === 1 ? 'reports.subs.perMonthCount.one' : 'reports.subs.perMonthCount.many', { v: fmtMoney(data.monthly,sym), n: data.count })}</span>
                </div>
              ))}
            </div>
          )}
          {subMetrics.alerts.map((a,i)=><Alert key={i} type={a.type==='duplicate'?'warn':'info'}>{a.msg}</Alert>)}
          <div style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)',marginTop:8}}>{t('reports.subs.disclaimer')}</div>
        </Card>
      )}
      {/* Resumen de patrimonio (stock a hoy) — el desglose vive en la página Patrimonio */}
      {nw.hasData && (
        <div style={{padding:'12px 16px',background: 'var(--box-bg)', boxShadow: 'var(--box-sh)',border: 0,borderRadius:'var(--r)',display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <div style={{flex:1,minWidth:200}}>
            <div style={{fontSize: 'var(--t-footnote)',fontFamily: 'var(--sans)', fontWeight: 600,color:'var(--th)',marginBottom:3}}>{t('reports.networth.title')}</div>
            <div className="num" style={{fontSize:'var(--t-title-2)',fontWeight:700,color: nw.netWorth >= 0 ? 'var(--pos)' : 'var(--neg)'}}>
              {nw.netWorth >= 0 ? '' : '−'}<Money>{fmtMoney(Math.abs(nw.netWorth), sym)}</Money>
            </div>
            <div style={{fontSize:'var(--t-footnote)',fontFamily: 'var(--sans)',color:'var(--th)',marginTop:2}}>{t('reports.networth.formula', { a: fmtMoney(nw.totalActivos, sym), p: fmtMoney(nw.totalPasivos, sym) })}</div>
          </div>
          {setPage && (
            <button onClick={() => setPage('networth')} style={{background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)',border: 0,borderRadius:7,padding:'6px 14px',minHeight:44,fontSize:'var(--t-footnote)',fontWeight:600,color:'var(--color-brand-text)',cursor:'pointer',fontFamily: 'var(--num)',whiteSpace:'nowrap',flexShrink:0}}>
              {t('reports.networth.detail')}
            </button>
          )}
        </div>
      )}

      {/* La lista completa de señales vive en la página Diagnóstico (evita duplicar información) */}
      {coachSignals.length > 0 && (
        <div style={{padding:'12px 16px',background: 'var(--box-bg)', boxShadow: 'var(--box-sh)',border: 0,borderRadius:'var(--r)',display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <span style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily:'var(--sans)',flex:1,minWidth:200,lineHeight:1.5}}><InlineIcon kind="diagnosis" size={13} />{t('reports.diag.linkText')}</span>
          {setPage && (
            <button onClick={() => setPage('coach')} style={{background: 'var(--ctl)', boxShadow: 'var(--ctl-edge)',border: 0,borderRadius:7,padding:'6px 14px',minHeight:44,fontSize:'var(--t-footnote)',fontWeight:600,color:'var(--color-brand-text)',cursor:'pointer',fontFamily: 'var(--num)',whiteSpace:'nowrap',flexShrink:0}}>
              {t('reports.diag.linkBtn')}
            </button>
          )}
        </div>
      )}
      <ReportsDisclaimer />
    </div>
  )
}
