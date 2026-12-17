// src/pages/CashFlow/index.jsx
// Proyección de flujo de caja — 30/60/90 días
// Basado en transacciones recurrentes detectadas + saldo actual

import { isNativeApp } from '../../native/platform.js'
import NoteFold from '../../components/ui/NoteFold.jsx'
import { useMemo } from 'react'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { KPI, Card, CardHeader, Alert, Empty, ProgressBar, PageHeader } from '../../components/ui/index.jsx'
import ProGate from '../../components/ui/ProGate.jsx'
import { fmtMoney, fmtSignedMoney, fmtAxis, fmtPct, currentMonth, monthShortName, catName, currencySymbol, localDateStr, monthYearLongLabel } from '../../utils/index.js'
import { projectEndOfMonth } from '../../utils/projection.js'
import { recurringMonthlyTotals, monthPlan, pendingTotals } from '../../utils/recurring.js'
import { freqText } from '../../components/recurring/labels.js'
import Money, { useMoney } from '../../components/Money.jsx'
import { eomBudgetPace } from '../../utils/budgets.js'
import { fixedShareOfIncome } from '../../utils/monthClose.js'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, Legend,
} from 'recharts'
import ChartTooltip, { AXIS_TICK } from '../../components/charts/ChartTooltip.jsx'

export default function CashFlow({ setPage }) {
  const { t, lang } = useT()
  const { incomes: _incAll, expenses: _expAll, budgets, settings, recurring } = useApp()
  const incomes = (_incAll || []).filter(r => !r?.inv)   // proyección personal: excluye inversión
  const expenses = (_expAll || []).filter(r => !r?.inv)
  const sym = currencySymbol(settings.currency, settings.language)
  const { m: mm } = useMoney()

  // ── Movimientos fijos (reglas) ────────────────────────────────────────────
  // BUG FIX (08-oct-2026): antes se sumaban TODOS los registros históricos
  // marcados como recurrentes — con 6 meses de sueldo cargados, el ingreso
  // recurrente salía ×6. Ahora sale de las reglas vigentes (una vez cada una,
  // en su equivalente mensual), excluyendo las de inversión/propiedades.
  const recMonthly = useMemo(() => recurringMonthlyTotals(recurring || [], { today: localDateStr(), personalOnly: true }), [recurring])
  const recurringInc = recMonthly.incomeRules
  const recurringExp = recMonthly.expenseRules
  const monthlyRecInc = recMonthly.income
  const monthlyRecExp = recMonthly.expense

  // ── Saldo actual del mes activo ───────────────────────────────────────────
  const activeMonth = settings.activeMonth || currentMonth()
  const curInc  = incomes.filter(r => r.date?.startsWith(activeMonth)).reduce((s, r) => s + r.amount, 0)
  const curExp  = expenses.filter(r => r.date?.startsWith(activeMonth)).reduce((s, r) => s + r.amount, 0)

  // ── Estimación mensual REALISTA: promedio de los últimos meses con datos ──────
  // Incluye TODOS los movimientos (recurrentes + únicos/variables), porque los
  // gastos "Único" de un mes normalmente se repiten con variaciones el mes siguiente.
  const monthsWithData = useMemo(() => {
    const set = new Set()
    incomes.forEach(r => r.date && set.add(r.date.slice(0, 7)))
    expenses.forEach(r => r.date && set.add(r.date.slice(0, 7)))
    return [...set].sort()
  }, [incomes, expenses])

  const monthlyEstimate = useMemo(() => {
    const nowMonth = activeMonth
    // Preferimos meses COMPLETOS (distintos del mes en curso); si no hay, usamos lo que haya
    let months = monthsWithData.filter(m => m < nowMonth)
    let partial = false
    if (months.length === 0) { months = monthsWithData.slice(); partial = true }
    const last = months.slice(-3) // últimos 3 meses
    const sumMonth = (arr, m) => arr.filter(r => r.date?.startsWith(m)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
    const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0
    return {
      avgInc: avg(last.map(m => sumMonth(incomes, m))),
      avgExp: avg(last.map(m => sumMonth(expenses, m))),
      monthsUsed: last.length,
      partial,
    }
  }, [incomes, expenses, monthsWithData, activeMonth])

  const monthlyNetFlow = monthlyEstimate.avgInc - monthlyEstimate.avgExp

  // ── Proyección fin de mes ─────────────────────────────────────────────────
  // Límite EFECTIVO (con rollover si está activo) — mismo cálculo que la página
  // Presupuestos. Antes sumaba b.limit crudo: con rollover activo, el "ritmo de
  // gasto" se calculaba contra un presupuesto más chico del que el usuario
  // realmente tenía disponible ese mes.
  const todayIso = localDateStr()
  const monthPlanCur = useMemo(
    () => monthPlan(recurring || [], activeMonth, { incomes: _incAll || [], expenses: _expAll || [], today: todayIso }),
    [recurring, activeMonth, _incAll, _expAll, todayIso])
  const pendingSum = useMemo(() => pendingTotals(monthPlanCur), [monthPlanCur])
  const eomProjection = useMemo(() => {
    // Núcleo compartido con el Dashboard (mismos números en ambas vistas)
    const core = projectEndOfMonth({ incomes, expenses, activeMonth, pending: pendingSum, plan: monthPlanCur })
    // Solo las categorías con presupuesto, igual que Presupuestos (A1, 16-dic).
    const bp = eomBudgetPace({ budgets, expenses, activeMonth, settings, pctElapsed: core.pctElapsed, curExp: core.curExp, projExp: core.projExp })
    return { ...core, pctMonthElapsed: core.pctElapsed, ...bp }
  }, [incomes, expenses, activeMonth, budgets, settings, pendingSum, monthPlanCur])

  // ── Proyección 6 meses hacia adelante ────────────────────────────────────
  // FIN-10 (auditoría 360): el mes activo cierra en su saldo PROYECTADO (con lo
  // que falta gastar y los fijos pendientes), no en el saldo parcial de hoy; los
  // meses siguientes suman el flujo neto promedio desde ahí.
  const startBal = eomProjection.projBal
  const projectionData = useMemo(() => {
    const result = []
    let balance = startBal
    const [ay, am] = activeMonth.split('-').map(Number)

    for (let i = 0; i < 6; i++) {
      const d = new Date(ay, am - 1 + i, 1)
      const label = monthShortName(d.getMonth()) + ' ' + d.getFullYear().toString().slice(2)
      if (i === 0) {
        // Mes actual = DATO. Sirve de puente: aparece en ambas series para que
        // la línea real (sólida) y la estimada (punteada) se conecten.
        result.push({ mes: label, Balance: balance, BalanceReal: balance, BalanceEst: balance, Ingresos: monthlyEstimate.avgInc, Gastos: monthlyEstimate.avgExp, actual: true })
      } else {
        balance += monthlyNetFlow
        result.push({ mes: label, Balance: balance, BalanceReal: null, BalanceEst: balance, Ingresos: monthlyEstimate.avgInc, Gastos: monthlyEstimate.avgExp })
      }
    }
    return result
    // settings.language: el nombre del mes cambia con el idioma
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startBal, activeMonth, monthlyEstimate, monthlyNetFlow, settings.language])

  // ── Hitos de 30/60/90 días ────────────────────────────────────────────────
  const bal30  = startBal + monthlyNetFlow
  const bal60  = startBal + monthlyNetFlow * 2
  const bal90  = startBal + monthlyNetFlow * 3
  const trend  = monthlyNetFlow > 0 ? 'positivo' : monthlyNetFlow < 0 ? 'negativo' : 'neutro'

  const axisStyle = AXIS_TICK
  const gridStyle = { stroke: 'var(--chart-grid)', strokeDasharray: '3 3' }

  const hasData = monthsWithData.length > 0

  return (
    <ProGate feature={t('cf.proGateFeature')}>
    <div className="stack">
      <PageHeader
        title={t('cf.title')}
        sub={t('cf.sub')}
      />

      {/* Antes este aviso vivía en el disclaimer de letra chica al pie de la
          página — alguien que escanea (no lee párrafos largos) nunca lo veía,
          y es el único aviso de toda la pantalla cuyo costo de ignorarlo es
          perder datos de verdad. */}
      {/* El modo incógnito es del navegador: no aplica en la app de tienda (I11). */}
      {!isNativeApp() && <Alert type="warning">{t('cf.incognitoWarning')}</Alert>}

      {!hasData && (
        <Alert type="info">
          <div style={{ marginBottom: setPage ? 10 : 0 }}>
            <strong>{t('cf.empty.strong')}</strong>{t('cf.empty.text')}
          </div>
          {setPage && (
            <button onClick={() => setPage('movements')}
              style={{ background:'var(--btn-primary-bg)', color:'var(--btn-primary-fg)', border:'none', borderRadius:7, padding:'7px 14px', fontSize:'var(--t-footnote)', fontWeight:700, fontFamily: 'var(--num)', cursor:'pointer' }}>
              {t('cf.empty.btn')}
            </button>
          )}
        </Alert>
      )}

      {hasData && (monthlyEstimate.partial || monthlyEstimate.monthsUsed < 2) && (
        <Alert type="warn">
          {t('cf.partial.text', { src: monthlyEstimate.partial ? t('cf.partial.currentOnly') : t(monthlyEstimate.monthsUsed === 1 ? 'cf.partial.nMonths.one' : 'cf.partial.nMonths.many', { n: monthlyEstimate.monthsUsed }) })}
        </Alert>
      )}

      {/* ── Proyección fin de mes ── */}
      {(curInc > 0 || curExp > 0) && (() => {
        const { today, daysInMonth, daysLeft, dailyExp, projInc, projExp, projBal, totalBudget, budgetSpent, projBudgeted, pctMonthElapsed, pctBudgetUsed, pace } = eomProjection
        const paceColor = pace === null ? 'var(--th)' : pace > 0.08 ? 'var(--red)' : pace > 0 ? 'var(--amb)' : 'var(--pos)'
        const paceLabel = pace === null ? '—' : pace > 0.08 ? t('cf.pace.fast') : pace > 0 ? t('cf.pace.high') : t('cf.pace.ok')
        const barPct    = Math.min(pctMonthElapsed * 100, 100)
        const budgetBarPct = pctBudgetUsed !== null ? Math.min(pctBudgetUsed * 100, 100) : null
        return (
          <Card data-tour="cf-eom">
            <CardHeader title={t('cf.eom.title', { month: monthYearLongLabel(activeMonth) })} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 16 }}>
              {[
                { label: t('cf.eom.day'), value: t('cf.eom.dayValue', { d: today, n: daysInMonth }), sub: t('cf.eom.daysLeft', { n: daysLeft }), color: 'var(--tx)' },
                { label: t('cf.eom.dailyExp'), value: fmtSignedMoney(dailyExp, sym), sub: t('cf.eom.avgToDate'), color: 'var(--red)' },
                { label: t('cf.eom.projInc'), value: fmtSignedMoney(projInc, sym), sub: '', color: 'var(--pos)' },
                { label: t('cf.eom.projExp'), value: fmtSignedMoney(projExp, sym), sub: '', color: 'var(--red)' },
                { label: t('cf.eom.projBal'), value: fmtSignedMoney(projBal, sym), sub: projBal >= 0 ? '' : t('cf.eom.deficit'), color: projBal >= 0 ? 'var(--pos)' : 'var(--neg)' },
              ].map(k => (
                <div key={k.label} style={{ background: 'var(--fill)', borderRadius: 8, padding: '10px 12px', border: 0 }}>
                  <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 4 }}>{k.label}</div>
                  {/* nowrap: con letra grande el "−" quedaba solo en un renglón (ronda 3). */}
                  <div style={{ fontSize: 'var(--t-headline)', fontWeight: 700, fontFamily: 'var(--num)', color: k.color, marginBottom: 2, whiteSpace: 'nowrap' }}>{k.value}</div>
                  <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{k.sub}</div>
                </div>
              ))}
            </div>
            {/* Una sola vez para las dos proyecciones (antes, bajo cada cifra). */}
            <p style={{ margin: '-6px 0 14px', fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('cf.eom.projNote')}</p>

            {/* Barras de progreso */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 4 }}>
                  <span>{t('cf.eom.monthElapsed')}</span>
                  <span>{barPct.toFixed(0)}%</span>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: 'var(--brd2)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${barPct}%`, background: 'var(--pos)', borderRadius: 3, transition: '.3s' }} />
                </div>
              </div>
              {budgetBarPct !== null && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 4 }}>
                    <span>{t('cf.eom.budgetUsed')}</span>
                    <span style={{ color: paceColor }}>{fmtPct(pctBudgetUsed, { decimals: 0 })} · {paceLabel}</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: 'var(--brd2)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${budgetBarPct}%`, background: paceColor, borderRadius: 3, transition: '.3s' }} />
                  </div>
                  <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 4 }}>
                    {t('cf.eom.budgetLine', { total: fmtMoney(totalBudget, sym), spent: fmtSignedMoney(budgetSpent, sym) })}
                  </div>
                </div>
              )}
            </div>

            {/* Alerta de ritmo */}
            {pace !== null && pace > 0.08 && (
              <div style={{ marginTop: 12, padding: '8px 12px', background: 'rgba(255,77,106,.07)', border: 0, borderRadius: 8, fontSize: 'var(--t-footnote)', color: 'var(--red)', fontFamily: 'var(--sans)' }}>
                {/* D-03: el ritmo es el % de los presupuestos usado contra el % del mes transcurrido; la diferencia son puntos, no %. */}
                <InlineIcon kind="alert" size={13} />{t('cf.alert.over', { used: fmtPct(pctBudgetUsed, { decimals: 0 }), elapsed: fmtPct(pctMonthElapsed, { decimals: 0 }), pts: Math.round(pace * 100), proj: fmtSignedMoney(projExp, sym), overBudget: totalBudget > 0 ? t('cf.alert.overBudgetPart', { v: fmtSignedMoney(projBudgeted - totalBudget, sym) }) : '' })}
              </div>
            )}
            {pace !== null && pace <= 0 && curExp > 0 && Math.round(Math.abs(pace) * 100) >= 2 && (
              <div style={{ marginTop: 12, padding: '8px 12px', background: 'var(--pos-bg)', border: 0, borderRadius: 8, fontSize: 'var(--t-footnote)', color: 'var(--pos)', fontFamily: 'var(--sans)' }}>
                {t('cf.alert.under', { pts: Math.round(Math.abs(pace) * 100) })}
              </div>
            )}
          </Card>
        )
      })()}

      {/* KPIs de proyección */}
      <div className="kpi-row" data-tour="cf-kpis">
        <KPI label={t('cf.kpi.netFlow')}
          value={fmtSignedMoney(monthlyNetFlow, sym)}
          color={monthlyNetFlow > 0 ? 'green' : monthlyNetFlow < 0 ? 'red' : 'default'}
          sub={trend === 'positivo' ? t('cf.kpi.trendUp') : trend === 'negativo' ? t('cf.kpi.trendDown') : t('cf.kpi.trendFlat')} />
        <KPI label={t('cf.kpi.bal30')}  value={fmtSignedMoney(bal30, sym)}  color={bal30 > 0 ? 'green' : 'red'} />
        <KPI label={t('cf.kpi.bal60')}  value={fmtSignedMoney(bal60, sym)}  color={bal60 > 0 ? 'green' : 'red'} />
        <KPI label={t('cf.kpi.bal90')}  value={fmtSignedMoney(bal90, sym)}  color={bal90 > 0 ? 'green' : 'red'} />
      </div>

      {/* Gráfico de proyección */}
      <Card data-tour="cf-chart">
        <CardHeader title={t('cf.chart.title')} />
        {!hasData
          ? <Empty text={t('cf.chart.empty')} cta={setPage ? t('empty.importCta') : undefined} onCta={() => setPage?.('import')} />
          : (
            <>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart accessibilityLayer={false} data={projectionData}>
                <defs>
                  <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="var(--chart-net)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="var(--chart-net)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="balGradNeg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="var(--red)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="var(--red)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridStyle} />
                <XAxis dataKey="mes" tick={axisStyle} axisLine={false} tickLine={false} />
                <YAxis tick={axisStyle} axisLine={false} tickLine={false}
                  tickFormatter={(v) => mm(fmtAxis(v))} />
                <Tooltip content={<ChartTooltip format={(v) => mm(fmtMoney(v, sym))} />} />
                {/* Zona estimada: todo lo que va del 2º mes en adelante es proyección */}
                {projectionData.length > 1 && (
                  <ReferenceArea x1={projectionData[1].mes} x2={projectionData[projectionData.length-1].mes}
                    fill="var(--th)" fillOpacity={0.06} strokeOpacity={0}
                    label={{ value: t('cf.chart.estimate'), position: 'insideTopRight', fontSize: 11, fill: 'var(--th)', fontFamily: 'var(--sans)' }} />
                )}
                <ReferenceLine y={0} stroke="var(--red)" strokeDasharray="4 2" strokeWidth={1.5} />
                {/* Real = sólido con relleno */}
                <Area type="monotone" dataKey="BalanceReal" name={t('cf.chart.series')} connectNulls={false}
                  stroke={monthlyNetFlow >= 0 ? 'var(--chart-net)' : 'var(--neg)'} strokeWidth={2.5}
                  fill={monthlyNetFlow >= 0 ? 'url(#balGrad)' : 'url(#balGradNeg)'} />
                {/* Estimado = punteado, sin relleno (comunica incertidumbre, no inventa bandas) */}
                <Area type="monotone" dataKey="BalanceEst" name={t('cf.chart.estimate')} connectNulls={false}
                  stroke={monthlyNetFlow >= 0 ? 'var(--chart-net)' : 'var(--neg)'} strokeWidth={2}
                  strokeDasharray="5 4" strokeOpacity={0.75} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
            {/* recharts no expone los datos a un lector de pantalla — misma
                información que el gráfico, oculta solo visualmente. */}
            <div className="sr-only"><table>
              <caption>{t('cf.chart.title')}</caption>
              <thead><tr><th scope="col">{t('common.month')}</th><th scope="col">{t('cf.chart.series')}{projectionData.some(d=>!d.actual) ? ` / ${t('cf.chart.estimate')}` : ''}</th></tr></thead>
              <tbody>{projectionData.map(d => <tr key={d.mes}><th scope="row">{d.mes}{d.actual ? '' : ` (${t('cf.chart.estimate')})`}</th><td>{fmtMoney(d.Balance, sym)}</td></tr>)}</tbody>
            </table></div>
            </>
          )
        }
      </Card>

      {/* Detalle de recurrentes */}
      <div className="grid2">

        <Card>
          <CardHeader title={t('cf.recInc.title', { n: recurringInc.length })} />
          {recurringInc.length === 0
            ? <Empty text={t('cf.recInc.empty')} />
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {recurringInc.map(({ rule: r, monthly: mensual, amount }) => (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '0.5px solid var(--brd)' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{r.description}</div>
                        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{freqText(r, t)} · {catName(r.category, lang)}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--pos)' }}>+<Money>{t('cf.rec.perMonth', { v: fmtMoney(mensual, sym) })}</Money></div>
                        {/* Solo si no es mensual: con frecuencia mensual repetía la misma cifra (M1, 16-dic). */}
                        {Math.round(amount * 100) !== Math.round(mensual * 100) && <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}><Money>{t('cf.rec.original', { v: fmtMoney(amount, sym) })}</Money></div>}
                      </div>
                    </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 'var(--t-footnote)', fontWeight: 600, borderTop: '0.5px solid var(--brd2)', marginTop: 2 }}>
                  <span>{t('cf.rec.totalMonthly')}</span>
                  <span style={{ color: 'var(--pos)', fontFamily: 'var(--sans)' }}>+{fmtMoney(monthlyRecInc, sym)}</span>
                </div>
              </div>
            )
          }
        </Card>

        <Card>
          <CardHeader title={t('cf.recExp.title', { n: recurringExp.length })} />
          {recurringExp.length === 0
            ? <Empty text={t('cf.recExp.empty')} />
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {recurringExp.map(({ rule: r, monthly: mensual, amount }) => (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '0.5px solid var(--brd)' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{r.description}</div>
                        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{freqText(r, t)} · {catName(r.category, lang)}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--red)' }}>−<Money>{t('cf.rec.perMonth', { v: fmtMoney(mensual, sym) })}</Money></div>
                        {/* Solo si no es mensual: con frecuencia mensual repetía la misma cifra (M1, 16-dic). */}
                        {Math.round(amount * 100) !== Math.round(mensual * 100) && <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}><Money>{t('cf.rec.original', { v: fmtMoney(amount, sym) })}</Money></div>}
                      </div>
                    </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 'var(--t-footnote)', fontWeight: 600, borderTop: '0.5px solid var(--brd2)', marginTop: 2 }}>
                  <span>{t('cf.rec.totalMonthly')}</span>
                  <span style={{ color: 'var(--red)', fontFamily: 'var(--sans)' }}>−{fmtMoney(monthlyRecExp, sym)}</span>
                </div>
              </div>
            )
          }
        </Card>

      </div>

      {/* Análisis del flujo */}
      {hasData && (
        <Card>
          <CardHeader title={t('cf.analysis.title')} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {monthlyNetFlow > 0 && (
              <Alert type="ok">
                {t('cf.analysis.positive', { n: monthlyEstimate.monthsUsed })}
              </Alert>
            )}
            {monthlyNetFlow < 0 && (
              <Alert type="danger">
                {t('cf.analysis.negative', { n: monthlyEstimate.monthsUsed, v: fmtMoney(-monthlyNetFlow, sym), b90: fmtSignedMoney(bal90, sym) })}
              </Alert>
            )}
            {monthlyNetFlow === 0 && (
              <Alert type="warn">
                {t('cf.analysis.zero', { n: monthlyEstimate.monthsUsed })}
              </Alert>
            )}
            {/* D-02 (17-dic-2026): contra el ingreso total del mes (recibido +
                previsto), no contra los ingresos fijos; sin ingreso, sin %. */}
            {recurringExp.length > 0 && (() => {
              const share = fixedShareOfIncome(monthlyRecExp, eomProjection.projInc)
              const vars = { n: recurringExp.length, v: fmtMoney(monthlyRecExp, sym), inc: fmtMoney(eomProjection.projInc, sym), pct: share.pct == null ? '' : fmtPct(share.pct) }
              return (
                <Alert type={share.over ? 'warn' : 'info'}>
                  {t(share.pct == null ? 'cf.analysis.recapNoInc' : share.over ? 'cf.analysis.recapOver' : 'cf.analysis.recap', vars)}
                </Alert>
              )
            })()}
          </div>
        </Card>
      )}

      {/* Pie (texto-ux P3, 30-nov-2026): cómo se calcula, plegado; el aviso
          legal sigue a la vista y con su texto. */}
      <NoteFold label={t('cf.howCalc')} testId="cf-calc"><p>{t('cf.calcNote')}</p></NoteFold>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', padding: '0 4px 4px', lineHeight: 1.5 }}>
        {t('cf.disclaimer')}
      </div>
    </div>
    </ProGate>
  )
}
