// src/pages/Advisor/index.jsx
// Modo Asesor — FinanceOS v1.2
// Vista profesional para diagnóstico, seguimiento y preparación de reuniones
// AVISO: Las alertas y señales son orientativas. No constituyen asesoría financiera certificada.

import { useState, useMemo } from 'react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { Lock } from 'lucide-react'
import useSubscriptionMetrics from '../../hooks/useSubscriptionMetrics.js'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { Card, CardHeader, Alert, PageHeader } from '../../components/ui/index.jsx'
import { prioLabel, fmtMoney, fmtSignedMoney, fmtPct, fmtDecimal, dateLocale, currentMonth, currencySymbol, fmtPctPoints, localDateStr } from '../../utils/index.js'
import ProGate from '../../components/ui/ProGate.jsx'
import { FinancialDisclaimer } from '../../components/legal/MicroCopy.jsx'
import { downloadReportePDF, sendReportePDFByEmail } from './ReportePDF.jsx'
import { goalDisplayColor } from '../../utils/goalColor.js'
import { useResolvedTheme } from '../../hooks/useResolvedTheme.js'
import TemplateSelector from '../../components/templates/TemplateSelector.jsx'
import config from '../../config.js'
import { useNetWorth } from '../../hooks/useNetWorth.js'
import { useIqScore } from '../../hooks/useIqScore.js'
import { monthSavingRate } from '../../utils/monthLeft.js'
import { upcomingFromRules } from '../Dashboard/dashboardModel.js'
import { scoreLevel, SCORE_LEVELS } from '../../utils/financialScore.js'
import { countBudgetsExceeded } from '../../utils/budgets.js'
import { monthDebtLoad, personalDebts } from '../../utils/personal.js'
import { monthPlan, pendingTotals } from '../../utils/recurring.js'
import { sumAmounts, roundCents } from '../../utils/monthFigures.js'
import { savingsRateLevel, debtLoadLevel, isHighRateDebt, wantsShareOfIncome, WANTS, SAVINGS, LEVEL_COLOR, savingsTarget, emergencyTargetMonths, minPaymentCoversInterest, isCardWithBalance } from '../../core/finance/policy.js'
import { goalStatuses, paceBudget } from '../Goals/goalStatus.js'
import { monthLeft } from '../../utils/monthLeft.js'
import { findEmergencyGoal } from '../../utils/emergencyGoal.js'
import { monthLabel } from '../shared/constants.js'
import SheetSelect from '../../components/ui/SheetSelect.jsx'

// M4 (QA): fechas como en Deudas ("Dec 12, 2026"), no en ISO.
function fmtDayMonthYear(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  try { return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) } catch { return String(iso) }
}

// ── SEMÁFORO — reglas de cálculo ─────────────────────────────────────────────
// Verde:    condición saludable
// Amarillo: atención recomendada
// Rojo:     riesgo detectado
function calcTrafficLight(metrics, t) {
  const signals = []

  // Umbrales: core/finance/policy.js (los mismos del Coach y el IQ Score).
  const LIGHT = { ok: 'green', attention: 'yellow', risk: 'red' }

  // 1. Tasa de ahorro
  const savingLight = LIGHT[savingsRateLevel(metrics.savingRate, metrics.savingTarget)]
  if (savingLight === 'green') {
    signals.push({ id: 'saving', label: t('adv.tl.saving'), status: 'green',  value: fmtPct(metrics.savingRate), note: t('adv.tl.saving.green', { pct: fmtPct(metrics.savingRate), goal: fmtPct(metrics.savingTarget) }) })
  } else if (savingLight === 'yellow') {
    signals.push({ id: 'saving', label: t('adv.tl.saving'), status: 'yellow', value: fmtPct(metrics.savingRate), note: t('adv.tl.saving.yellow', { pct: fmtPct(metrics.savingRate), min: fmtPct(SAVINGS.floorRate), goal: fmtPct(metrics.savingTarget) }) })
  } else {
    signals.push({ id: 'saving', label: t('adv.tl.saving'), status: 'red',    value: fmtPct(metrics.savingRate), note: t('adv.tl.saving.red', { pct: fmtPct(metrics.savingRate), min: fmtPct(SAVINGS.floorRate) }) })
  }

  // 2. Ratio deuda / ingreso anual — ya viene calculado en metrics.debtRatio
  // (personalDebtRatio, utils/personal.js): con ingreso $0 y deuda, es carga
  // máxima (1), no 0 — antes este semáforo decía "Saludable" en verde
  // exactamente cuando el score daba 0 de 20 puntos para la misma situación.
  const debtRatio = metrics.debtRatio ?? 0
  const debtLight = LIGHT[debtLoadLevel(debtRatio)]
  if (debtLight === 'green') {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: 'green',  value: fmtPct(debtRatio), note: t('adv.tl.debt.green', { pct: fmtPct(debtRatio) }) })
  } else if (debtLight === 'yellow') {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: 'yellow', value: fmtPct(debtRatio), note: t('adv.tl.debt.yellow', { pct: fmtPct(debtRatio) }) })
  } else {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: 'red',    value: fmtPct(debtRatio), note: t('adv.tl.debt.red', { pct: fmtPct(debtRatio) }) })
  }

  // 3. Flujo neto del mes
  if (metrics.mBalance > 0) {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'green',  value: fmtMoney(metrics.mBalance, metrics.sym), note: t('adv.tl.flow.green') })
  } else if (metrics.mBalance === 0) {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'yellow', value: fmtMoney(0, metrics.sym), note: t('adv.tl.flow.yellow') })
  } else {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'red',    value: fmtMoney(metrics.mBalance, metrics.sym), note: t('adv.tl.flow.red') })
  }

  // 4. Metas al día: por ritmo, como la página Metas (goalStatus.js). Antes era
  // "al menos 25 % ahorrado", y una meta recién creada contaba como problema.
  const goalsOk = metrics.goals.filter(g => metrics.goalStatus?.[g.id] !== 'behind').length
  const goalsTotal = metrics.goals.length
  if (goalsTotal === 0) {
    signals.push({ id: 'goals', label: t('adv.tl.goals'), status: 'yellow', value: t('adv.tl.goals.none'), note: t('adv.tl.goals.noneNote') })
  } else if (goalsOk >= goalsTotal * 0.5) {
    signals.push({ id: 'goals', label: t('adv.tl.goals'), status: 'green',  value: `${goalsOk}/${goalsTotal}`, note: t('adv.tl.goals.okNote', { ok: goalsOk, total: goalsTotal }) })
  } else {
    signals.push({ id: 'goals', label: t('adv.tl.goals'), status: 'yellow', value: `${goalsOk}/${goalsTotal}`, note: t(`adv.tl.goals.lowNote.${goalsOk === 0 ? 'zero' : goalsOk === 1 ? 'one' : 'many'}`, { ok: goalsOk, total: goalsTotal }) })
  }

  // 5. Presupuestos excedidos
  const overBudget = metrics.overBudgetCount
  if (overBudget === 0 && metrics.budgets.length > 0) {
    signals.push({ id: 'budgets', label: t('adv.tl.budgets'), status: 'green',  value: t('adv.tl.budgets.ok'), note: t('adv.tl.budgets.okNote') })
  } else if (overBudget > 0) {
    signals.push({ id: 'budgets', label: t('adv.tl.budgets'), status: overBudget >= 2 ? 'red' : 'yellow', value: t('adv.tl.budgets.over', { n: overBudget }), note: t(overBudget === 1 ? 'adv.tl.budgets.overNote.one' : 'adv.tl.budgets.overNote.many', { n: overBudget }) })
  }

  return signals
}

// ── ALERTAS AUTOMÁTICAS ──────────────────────────────────────────────────────
function calcAlerts(metrics, t) {
  const alerts = []

  if (metrics.savingRate < SAVINGS.floorRate && metrics.mIncome > 0)
    alerts.push({ type: 'danger', text: t('adv.alert.savingCritical', { pct: fmtPct(metrics.savingRate) }) })

  if (metrics.mBalance < 0)
    alerts.push({ type: 'danger', text: t('adv.alert.negativeFlow', { v: fmtMoney(metrics.mBalance, metrics.sym) }) })

  const highRateDebt = metrics.debts.filter(d => isHighRateDebt(d, metrics.country))
  if (highRateDebt.length > 0)
    alerts.push({ type: 'warn', text: t(highRateDebt.length === 1 ? 'adv.alert.highRate.one' : 'adv.alert.highRate.many', { n: highRateDebt.length, names: highRateDebt.map(d => d.creditor).join(', ') }) })

  // D4 (12-dic-2026): deuda cara antes de invertir, cuota mínima que no cubre
  // el interés y tarjeta con saldo (core/finance/policy.js).
  if (highRateDebt.length > 0 && metrics.investedThisMonth > 0)
    alerts.push({ type: 'warn', text: t('adv.alert.debtBeforeInvest') })
  const notCovering = metrics.debts.filter(d => !minPaymentCoversInterest(d))
  if (notCovering.length > 0)
    alerts.push({ type: 'danger', text: t(notCovering.length === 1 ? 'adv.alert.minNotInterest.one' : 'adv.alert.minNotInterest.many', { n: notCovering.length, names: notCovering.map(d => d.creditor).join(', ') }) })
  const cards = metrics.debts.filter(isCardWithBalance)
  if (cards.length > 0)
    alerts.push({ type: 'info', text: t('adv.alert.cardFull', { names: cards.map(d => d.creditor).join(', ') }) })

  if (metrics.overBudgetCount >= 2)
    alerts.push({ type: 'warn', text: t('adv.alert.overBudget', { n: metrics.overBudgetCount }) })

  const deseos = metrics.monthExpenses.filter(e => e.type === 'Deseo').reduce((s, e) => s + e.amount, 0)
  const deseosRatio = wantsShareOfIncome({ wants: deseos, income: metrics.mIncome })
  if (deseosRatio > WANTS.maxIncomePct)
    alerts.push({ type: 'warn', text: t('adv.alert.wants', { pct: fmtPct(deseosRatio) }) })

  // M5 (QA): las cuotas salen del plan de fijos (las mismas de "Próximos
  // pagos" del Inicio), no de la fecha guardada en la deuda: así entran la
  // tarjeta que vence este mes y la cuota del auto ya vencida.
  const dueList = metrics.debtDue || []
  const overdue = dueList.filter(i => i.overdue)
  const soon = dueList.filter(i => !i.overdue)
  if (overdue.length > 0)
    alerts.push({ type: 'danger', text: t(overdue.length === 1 ? 'adv.alert.overdue.one' : 'adv.alert.overdue.many', { n: overdue.length, names: overdue.map(i => i.name).join(', ') }) })
  if (soon.length > 0)
    alerts.push({ type: 'warn', text: t(soon.length === 1 ? 'adv.alert.dueSoon.one' : 'adv.alert.dueSoon.many', { n: soon.length, names: soon.map(i => i.name).join(', ') }) })

  const emergencyGoal = findEmergencyGoal(metrics.goals)
  if (!emergencyGoal)
    alerts.push({ type: 'info', text: t('adv.alert.noEmergency') })
  // En meses de gasto, como el Coach y el IQ Score (antes: menos del 50 % del objetivo).
  else if (metrics.emergencyMonths != null && metrics.emergencyMonths < metrics.emergencyTarget)
    alerts.push({ type: 'info', text: t('adv.alert.emergencyLow', { n: fmtDecimal(metrics.emergencyMonths), target: metrics.emergencyTarget }) })

  if (metrics.goals.length === 0)
    alerts.push({ type: 'info', text: t('adv.alert.noGoals') })

  return alerts
}

// ── SEMÁFORO VISUAL ──────────────────────────────────────────────────────────
function TrafficLight({ signals }) {
  const { t } = useT()
  const colors = { green: 'var(--pos)', yellow: 'var(--warn)', red: 'var(--neg)' }
  const bg     = { green: 'var(--pos-bg)', yellow: 'var(--warn-bg)', red: 'var(--neg-bg)' }
  const labels = { green: t('adv.status.green'), yellow: t('adv.status.yellow'), red: t('adv.status.red') }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {signals.map(s => (
        <div key={s.id} style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '10px 14px', borderRadius: 8,
          background: bg[s.status], border: 0,
        }}>
          <div style={{
            width: 10, height: 10, borderRadius: '50%',
            background: colors[s.status], flexShrink: 0,
            boxShadow: `0 0 6px color-mix(in srgb, ${colors[s.status]} 66%, transparent)`,
          }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', marginBottom: 1 }}>{s.label}</div>
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', fontFamily: 'var(--sans)', lineHeight: 1.5 }}>{s.note}</div>
          </div>
          <div style={{
            fontSize: 'var(--t-caption)', fontFamily: 'var(--num)', fontWeight: 600,
            color: colors[s.status], flexShrink: 0,
            // Fondo liso: sobre el tinte de la fila, un segundo tinte dejaba el
            // texto de 11 px en 4,45:1 (axe color-contrast).
            background: 'var(--sur)', padding: '2px 8px', borderRadius: 'var(--rs)',
          }}>
            {labels[s.status]}
          </div>
        </div>
      ))}
      <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 4, lineHeight: 1.5 }}>
        {t('adv.tl.disclaimer')}
      </p>
    </div>
  )
}

// ── KPI CARD SIMPLE ──────────────────────────────────────────────────────────
function AdvisorKPI({ label, value, sub, color = 'var(--tx)' }) {
  // Fuente adaptativa: números largos (patrimonios/deudas en millones) se achican
  // para no desbordar la caja en móvil (375px). Además overflowWrap por seguridad.
  const len = String(value).length
  const valSize = len > 13 ? 12 : len > 11 ? 14 : len > 9 ? 16 : 20
  return (
    <div style={{
      background: 'var(--fill)', border: 0,
      borderRadius: 8, padding: '12px 14px', minWidth: 0, overflow: 'hidden',
    }}>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', fontWeight: 600, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: valSize, fontWeight: 700, color, fontFamily: 'var(--num)', letterSpacing: '-0.5px', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
      {sub && <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 3, overflowWrap: 'anywhere' }}>{sub}</div>}
    </div>
  )
}

// ── ADVISOR NOTES — comentarios y próximos pasos ─────────────────────────────
function AdvisorNotes({ notes, onSave }) {
  const { t } = useT()
  const [comments, setComments] = useState(notes.comments || '')
  const [nextSteps, setNextSteps] = useState(notes.nextSteps || '')
  const [meetingDate, setMeetingDate] = useState(notes.meetingDate || '')
  const [clientName, setClientName] = useState(notes.clientName || '')
  const [saved, setSaved] = useState(false)

  function handleSave() {
    onSave({ comments, nextSteps, meetingDate, clientName, updatedAt: new Date().toISOString() })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const ta = {
    width: '100%', minHeight: 80, resize: 'vertical',
    background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0,
    borderRadius: 6, padding: '10px 12px', fontSize: 'var(--t-callout)',
    color: 'var(--tx)', fontFamily: 'var(--sans)',
    lineHeight: 1.6,
  }
  const inp = {
    width: '100%', background: 'var(--sur)', border: '0.5px solid var(--brd2)',
    borderRadius: 6, padding: '8px 12px', fontSize: 'var(--t-callout)',
    color: 'var(--tx)', fontFamily: 'var(--sans)',
  }
  const lbl = { fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', marginBottom: 5, display: 'block' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div>
          <label style={lbl} htmlFor="adv-client-name">{t('adv.notes.clientName')}</label>
          <input id="adv-client-name" style={inp} value={clientName} onChange={e => setClientName(e.target.value)} placeholder={t('adv.notes.clientNamePh')} />
        </div>
        <div>
          <label style={lbl} htmlFor="adv-next-meeting">{t('adv.notes.nextMeeting')}</label>
          <input id="adv-next-meeting" style={{ ...inp }} type="date" value={meetingDate} onChange={e => setMeetingDate(e.target.value)} />
        </div>
      </div>

      <div>
        <label style={lbl} htmlFor="adv-comments">{t('adv.notes.comments')}</label>
        <textarea
          id="adv-comments"
          style={ta}
          value={comments}
          onChange={e => setComments(e.target.value)}
          placeholder={t('adv.notes.commentsPh')}
        />
      </div>

      <div>
        <label style={lbl}>{t('adv.notes.nextSteps')}</label>
        <textarea
          style={{ ...ta, minHeight: 70 }}
          value={nextSteps}
          onChange={e => setNextSteps(e.target.value)}
          placeholder={t('adv.notes.nextStepsPh')}
        />
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 4 }}>
          {t('adv.notes.nextStepsHint')}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button
          onClick={handleSave}
          style={{
            background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', border: 'none',
            borderRadius: 6, padding: '9px 20px', fontSize: 'var(--t-footnote)', fontWeight: 600, minHeight: 44,
            cursor: 'pointer', fontFamily: 'var(--sans)',
          }}
        >
          {saved ? t('adv.notes.saved') : t('adv.notes.save')}
        </button>
        {notes.updatedAt && (
          <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
            {t('adv.notes.updated', { d: new Date(notes.updatedAt).toLocaleDateString(dateLocale()) })}
          </span>
        )}
      </div>

      <div style={{
        fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)',
        padding: '8px 10px', background: 'var(--sur2)',
        borderRadius: 6, borderLeft: '2px solid var(--brd2)', lineHeight: 1.5,
      }}>
        <Lock size={12} strokeWidth={1.7} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5, flexShrink: 0 }} />{t('adv.notes.local')}
      </div>
    </div>
  )
}

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
export default function Advisor() {
  const { t, lang } = useT()
  const { incomes: _incAll, expenses: _expAll, budgets, debts, goals, settings, updateSettings, recurring: rules, setAsides: ctxSetAsides } = useApp()
  const incomes = (_incAll || []).filter(r => !r?.inv)   // Modo Asesor personal: excluye inversión
  const expenses = (_expAll || []).filter(r => !r?.inv)
  const sym = currencySymbol(settings.currency, settings.language)
  const isDark = useResolvedTheme(settings.theme) === 'dark'

  // Leer y guardar notas del asesor en settings (local)
  const advisorNotes = settings.advisorNotes || {}
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfError, setPdfError]     = useState(null)
  const [emailTo, setEmailTo]           = useState('')
  const [emailStatus, setEmailStatus]   = useState('idle') // idle | sending | sent | error
  const [emailErrorMsg, setEmailErrorMsg] = useState(null)
  const [emailConsentChecked, setEmailConsentChecked] = useState(false)

  function saveNotes(notes) {
    updateSettings({ ...settings, advisorNotes: notes })
  }

  function buildReportData() {
    const expByCat = {}
    monthExpenses.forEach(e => { expByCat[e.category] = (expByCat[e.category] || 0) + e.amount })
    return {
      brandName:        config.app.name,
      clientName:       advisorNotes.clientName || t('apdf.client'),
      lang,
      activeMonth,
      sym,
      mIncome, mExpense, mBalance, savingRate, savingTarget, country: settings.country,
      totalDebt, totalMinPayments,
      signals, alerts, goals, debts,
      overBudgetCount, score, scoreLabel,
      advisorNotes,
      expByCategory:    expByCat,
      subMonthly, subAnnual, subCount,
      subAlerts:        subAlerts.slice(0, 3),
      subByCategory:    subMetrics?.byCategory || [],
      netWorth:         nw.hasData ? nw : null,
    }
  }

  async function handleExportPDF() {
    setPdfLoading(true)
    setPdfError(null)
    try {
      await downloadReportePDF(buildReportData())
    } catch (e) {
      console.error('PDF error:', e)
      setPdfError(t('adv.pdf.error'))
    } finally {
      setPdfLoading(false)
    }
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  async function handleSendEmail() {
    if (!EMAIL_RE.test(emailTo)) {
      setEmailStatus('error')
      setEmailErrorMsg(t('adv.pdf.emailInvalid'))
      return
    }
    setEmailStatus('sending')
    setEmailErrorMsg(null)
    try {
      await sendReportePDFByEmail(buildReportData(), emailTo)
      setEmailStatus('sent')
      setTimeout(() => setEmailStatus('idle'), 3000)
    } catch (e) {
      console.error('send-report-email error:', e)
      setEmailStatus('error')
      const code = e?.message
      setEmailErrorMsg(t(code === 'daily_limit' ? 'adv.pdf.emailDailyLimit'
        : code === 'session_required' ? 'adv.pdf.emailSession'
        : 'adv.pdf.emailErrorGeneric'))
    }
  }

  // Mes activo
  const activeMonth = settings.activeMonth || currentMonth()

  // Métricas del mes activo
  const monthIncomes  = useMemo(() => incomes.filter(r => r.date?.startsWith(activeMonth)),  [incomes,  activeMonth])
  const monthExpenses = useMemo(() => expenses.filter(r => r.date?.startsWith(activeMonth)), [expenses, activeMonth])
  const mIncome  = sumAmounts(monthIncomes)
  const mExpense = sumAmounts(monthExpenses)
  const mBalance = roundCents(mIncome - mExpense)
  // La tasa de ahorro de toda la app (utils/monthLeft.js, QA I3).
  const savingRate = monthSavingRate({ incomes, expenses, setAsides: ctxSetAsides, month: activeMonth })
  // La meta de ahorro única que elige la persona (D2, core/finance/policy.js).
  const savingTarget = savingsTarget(settings)
  // Lo que se aportó a inversión este mes (categoría 'Inversión').
  const investedThisMonth = sumAmounts((_expAll || []).filter(e => e?.category === 'Inversión' && String(e.date || '').startsWith(activeMonth)))
  const emergencyTarget = emergencyTargetMonths(settings)
  // Solo deuda del ámbito personal (excluye propiedades de inversión) — mismo
  // cálculo que el score y el Coach, ver personalDebtRatio en utils/personal.js.
  // G2-N5: con los fijos pendientes (el sueldo previsto), como el IQ Score.
  const plan = useMemo(() => monthPlan(rules || [], activeMonth, { incomes: _incAll || [], expenses: _expAll || [], today: localDateStr() }), [rules, activeMonth, _incAll, _expAll])
  const pending = useMemo(() => pendingTotals(plan), [plan])
  const { totalDebt, ratio: debtRatio } = monthDebtLoad({ debts, incomes, expenses, activeMonth, pending, settings })
  const totalMinPayments = personalDebts(debts).reduce((s, d) => s + (d.minPayment || 0), 0)

  // Presupuestos excedidos
  const overBudgetCount = countBudgetsExceeded({ budgets, expenses: _expAll, activeMonth, settings })

  // Metas
  const goalsProgress = goals.map(g => ({ ...g, pct: g.target > 0 ? g.saved / g.target : 0 }))
  const avgGoalPct = goalsProgress.length > 0 ? goalsProgress.reduce((s, g) => s + g.pct, 0) / goalsProgress.length : 0

  const goalStatus = useMemo(() => goalStatuses(goals, {
    activeMonth,
    available: paceBudget(monthLeft({ incomes, expenses, setAsides: ctxSetAsides, month: activeMonth })),
  }), [goals, activeMonth, incomes, expenses, ctxSetAsides])
  // Meses de gasto que cubre el fondo de emergencia: el mismo cálculo del IQ Score.
  const iq = useIqScore()
  const emergencyMonths = iq?.breakdown?.find(b => b.key === 'emergencyCushion')?.months ?? null

  const debtDue = useMemo(() => upcomingFromRules(rules || [], { incomes: _incAll || [], expenses: _expAll || [], today: localDateStr(), days: 10, limit: Infinity, includeOverdue: true })
    .items.filter(i => i.kind === 'debt'), [rules, _incAll, _expAll])
  const metrics = useMemo(
    () => ({ savingRate, savingTarget, mIncome, mExpense, mBalance, totalDebt, debtRatio, goals, goalStatus, emergencyMonths, emergencyTarget, budgets, overBudgetCount, monthExpenses, debts: personalDebts(debts), country: settings.country, investedThisMonth, sym, debtDue }),
    [savingRate, savingTarget, mIncome, mExpense, mBalance, totalDebt, debtRatio, goals, goalStatus, emergencyMonths, emergencyTarget, budgets, overBudgetCount, monthExpenses, debts, settings.country, investedThisMonth, sym, debtDue],
  )
  const signals = useMemo(() => calcTrafficLight(metrics, t), [metrics, t])
  const alerts  = useMemo(() => calcAlerts(metrics, t),       [metrics, t])

  // Score general: el IQ Score del mes, el mismo número de Inicio, Panorama y
  // Diagnóstico (hooks/useIqScore.js). Antes era el promedio del semáforo y
  // el mismo mes daba 70 acá y 80 en Inicio (QA pre-tiendas I4). `iq` se
  // calcula más arriba (lo usa también la alerta del fondo de emergencia).
  const score = iq?.score ?? 0
  const scoreLevelKey = scoreLevel(score)
  const scoreColor = SCORE_LEVELS[scoreLevelKey].color
  // Mismo nombre que Inicio, Panorama y Señales (score.*), no uno propio.
  const scoreLabel = t(scoreLevelKey === 'ok' ? 'score.ok' : scoreLevelKey === 'attention' ? 'score.attention' : 'score.risk')

  // Patrimonio neto (stock a hoy) — opcional: solo si hay datos que lo alimenten.
  // Usa movimientos SIN filtrar inversión (el flujo de propiedades vive en registros 💼).
  // Misma cifra que la página Patrimonio (useNetWorth: lo registrado + Inversiones).
  const { nw } = useNetWorth()

  const noData = mIncome === 0 && mExpense === 0 && debts.length === 0

  // Suscripciones — hook compartido
  const subMetrics = useSubscriptionMetrics()
  const { monthly: subMonthly, annual: subAnnual, pct: subPct,
          count: subCount, alerts: subAlerts, activeSubs } = subMetrics

  return (
    <ProGate featureKey="nav.advisorMode">
    <div className="stack">
      {/* Header: el título (escena morada en el teléfono) va primero y solo;
          la etiqueta y el mes, debajo. Dentro de un flex con el selector, la
          escena quedaba a media pantalla y tapaba el "‹ Más" (QA I10). */}
      <PageHeader title={t('adv.title')} sub={t('adv.sub', { month: monthLabel(activeMonth) })} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span style={{
          display: 'inline-block', fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600,
          background: 'var(--grn-bg)', color: 'var(--grn)', padding: '2px 8px', borderRadius: 'var(--rs)',
        }}>
          {t('adv.badge')}
        </span>
        <SheetSelect
          aria-label={t('common.month')}
          value={activeMonth}
          onChange={e => updateSettings({ ...settings, activeMonth: e.target.value })}
          style={{ width: 'auto', fontSize: 'var(--t-footnote)', padding: '5px 8px' }}
        >
          {[...new Set([
            ...incomes.map(r => r.date?.slice(0,7)),
            ...expenses.map(r => r.date?.slice(0,7)),
          ].filter(Boolean))].sort().reverse().map(m => (
            <option key={m} value={m}>{monthLabel(m)}</option>
          ))}
        </SheetSelect>
      </div>

      {noData && (
        <div style={{
          padding: '20px 24px', background: 'var(--fill)',
          border: 0, borderRadius: 8,
          fontSize: 'var(--t-subhead)', color: 'var(--tm)', lineHeight: 1.6, textAlign: 'center',
        }}>
          <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'center' }}><SignalIcon kind="investment" size={24} /></div>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('adv.empty.title')}</div>
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)' }}>
            {t('adv.empty.sub')}
          </div>
        </div>
      )}

      {!noData && (
        <>
          {/* Score general */}
          <Card data-tour="adv-score">
            <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
              <div style={{
                width: 72, height: 72, borderRadius: '50%',
                border: `4px solid ${scoreColor}`,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <div className="num" style={{ fontSize: 'var(--t-title-2)', fontWeight: 700, color: scoreColor, lineHeight: 1 }}>{score}</div>
                <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>/ 100</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('dash.health.title')}</div>
                <div style={{ fontSize: 'var(--t-headline)', fontWeight: 700, color: scoreColor, marginBottom: 3 }}>{scoreLabel}</div>
                {advisorNotes.clientName && (
                  <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5 }}>
                    {t('adv.score.client', { name: advisorNotes.clientName }).replace(/\s*·\s*$/, '')}
                  </div>
                )}
                {advisorNotes.meetingDate && (
                  <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 4 }}>
                    {t('adv.score.nextMeeting', { d: new Date(advisorNotes.meetingDate + 'T12:00').toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) })}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                {[
                  { c: 'var(--pos)', l: t('adv.status.green'), n: signals.filter(s => s.status === 'green').length },
                  { c: 'var(--warn)', l: t('adv.status.yellow'), n: signals.filter(s => s.status === 'yellow').length },
                  { c: 'var(--neg)', l: t('adv.status.red'), n: signals.filter(s => s.status === 'red').length },
                ].map(i => (
                  <div key={i.l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: i.c }} />
                    <span className="num">{i.n}</span> {i.l}
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
            <AdvisorKPI label={t('adv.kpi.income')} value={fmtMoney(mIncome, sym)} color="var(--pos)" />
            <AdvisorKPI label={t('adv.kpi.expense')} value={fmtMoney(mExpense, sym)} color={mExpense > mIncome ? 'var(--neg)' : 'var(--tx)'} />
            <AdvisorKPI label={t('adv.kpi.flow')} value={fmtMoney(mBalance, sym)} color={mBalance >= 0 ? 'var(--pos)' : 'var(--neg)'} />
            <AdvisorKPI label={t('adv.kpi.savingRate')} value={fmtPct(savingRate)} color={LEVEL_COLOR[savingsRateLevel(savingRate, savingTarget)]} sub={t('adv.kpi.savingGoal', { pct: fmtPct(savingTarget) })} />
            <AdvisorKPI label={t('adv.kpi.debt')} value={fmtMoney(totalDebt, sym)} color="var(--tx)" sub={totalDebt > 0 ? t('adv.kpi.minPerMonth', { v: fmtMoney(totalMinPayments, sym) }) : t('adv.kpi.noDebts')} />
            <AdvisorKPI label={t('adv.kpi.goals')} value={goals.length} sub={t('adv.kpi.avgProgress', { pct: fmtPct(avgGoalPct) })} />
            <AdvisorKPI label={t('adv.kpi.budgets')} value={overBudgetCount > 0 ? t('adv.kpi.budgetsOver', { n: overBudgetCount }) : t('adv.kpi.budgetsOk')} color={overBudgetCount > 0 ? 'var(--neg)' : 'var(--pos)'} />
            {nw.hasData && <AdvisorKPI label={t('adv.kpi.netWorth')} value={fmtSignedMoney(nw.netWorth, sym)} color={nw.netWorth >= 0 ? 'var(--pos)' : 'var(--neg)'} sub={t('adv.kpi.netWorthSub', { a: fmtMoney(nw.totalActivos, sym), p: fmtMoney(nw.totalPasivos, sym) })} />}
          </div>

          {/* Semáforo */}
          <Card>
            <CardHeader title={t('adv.trafficTitle')} />
            <TrafficLight signals={signals} />
          </Card>

          {/* Alertas automáticas */}
          {alerts.length > 0 && (
            <Card>
              <CardHeader title={t('adv.alertsTitle', { n: alerts.length })} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {alerts.map((a, i) => (
                  <Alert key={i} type={a.type}>{a.text}</Alert>
                ))}
              </div>
              <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 8, lineHeight: 1.5 }}>
                {t('adv.alertsDisclaimer')}
              </p>
            </Card>
          )}

          {/* Desglose deudas */}
          {debts.length > 0 && (
            <Card>
              <CardHeader title={t('adv.debtsTitle')} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {debts.map(d => {
                  const pct = d.initial > 0 ? (d.initial - d.balance) / d.initial : 0
                  return (
                    <div key={d.id} style={{
                      padding: '10px 12px', background: 'var(--fill)',
                      borderRadius: 8, border: 0,
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <div>
                          <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{d.creditor}</div>
                          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
                            {t('adv.debts.rateLine', { rate: fmtPctPoints(d.rate), v: fmtMoney(d.minPayment || 0, sym) })}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 'var(--t-subhead)', fontWeight: 700, color: 'var(--tx)', fontFamily: 'var(--num)' }}>{fmtMoney(d.balance, sym)}</div>
                          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{t('adv.debts.pending')}</div>
                        </div>
                      </div>
                      <div style={{ height: 4, background: 'var(--brd)', borderRadius: 2, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${Math.min(pct * 100, 100)}%`, background: 'var(--grn)', borderRadius: 2 }} />
                      </div>
                      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 3 }}>
                        {t('adv.debts.paidDue', { pct: fmtPct(pct), d: fmtDayMonthYear(d.dueDate) || '—' })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}

          {/* Metas */}
          {goals.length > 0 && (
            <Card>
              <CardHeader title={t('adv.goalsTitle')} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {goals.map(g => {
                  const pct = g.target > 0 ? Math.min(g.saved / g.target, 1) : 0
                  return (
                    <div key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{g.name}</span>
                        <span style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)' }}>
                          {fmtMoney(g.saved, sym)} / {fmtMoney(g.target, sym)}
                        </span>
                      </div>
                      <div style={{ height: 5, background: 'var(--brd)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct * 100}%`, background: goalDisplayColor(g.color, isDark) || 'var(--grn)', borderRadius: 3 }} />
                      </div>
                      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
                        {t('adv.goals.line', { pct: fmtPct(pct), d: fmtDayMonthYear(g.targetDate) || '—', p: g.priority ? prioLabel(g.priority, lang) : '—' })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </>
      )}

      {/* Notas del asesor — siempre visible */}
      <Card data-tour="adv-notes">
        <CardHeader title={t('adv.notesTitle')} />
        <AdvisorNotes notes={advisorNotes} onSave={saveNotes} />
      </Card>

      {/* Plantilla del cliente */}
      <Card>
        <CardHeader title={t('adv.profileTitle')} />
        <TemplateSelector compact />
      </Card>

      {/* Preview PDF + CTA */}
      <div data-tour="adv-pdf" style={{border: 0,borderRadius:10,overflow:'hidden'}}>
        {/* Preview mini del reporte */}
        <div style={{background:'var(--sur)',padding:'16px 20px',borderBottom:'0.5px solid var(--brd)'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:'var(--t-footnote)',fontWeight:700,color:'var(--tx)',letterSpacing:.5}}>{t('adv.pdf.preview')}</div>
            <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)'}}>moyiq Pro</div>
          </div>
          {/* Barrido 30-nov: ingresos, gastos y tasa de ahorro ya están en los indicadores de arriba; la vista previa solo lista qué incluye el PDF. */}
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {t('adv.pdf.chips').split('|').map((chip,i) => (
              <span key={i} style={{fontSize:'var(--t-caption)',padding:'2px 8px',borderRadius:10,background:'var(--pos-bg)',color:'var(--pos)',fontFamily:'var(--sans)'}}>{chip}</span>
            ))}
          </div>
        </div>
        {/* CTA */}
        <div style={{padding:'14px 20px',background:'var(--grn-bg)',display:'flex',alignItems:'center',gap:14,flexWrap:'wrap'}}>
          <div style={{flex:1}}>
            <div style={{fontSize:'var(--t-subhead)',fontWeight:600,color:'var(--tx)',marginBottom:2}}>{t('adv.pdf.ctaTitle')}</div>
            <div style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)'}}>{t('adv.pdf.ctaSub')}</div>
            {pdfError && <div style={{fontSize:'var(--t-footnote)',color:'var(--neg)',fontFamily: 'var(--sans)',marginTop:4}}>{pdfError}</div>}
          </div>
          <button
            onClick={handleExportPDF}
            disabled={pdfLoading || noData}
            style={{background:pdfLoading?'var(--sur)':'var(--btn-primary-bg)',color:pdfLoading?'var(--th)':'var(--btn-primary-fg)',border:'none',borderRadius:6,padding:'10px 20px',minHeight:44,fontSize:'var(--t-footnote)',fontWeight:600,cursor:pdfLoading||noData?'not-allowed':'pointer',fontFamily:'var(--sans)',flexShrink:0,opacity:noData?0.5:1,transition:'all .15s'}}
          >
            {pdfLoading ? t('adv.pdf.generating') : t('adv.pdf.export')}
          </button>
        </div>
        {/* Envío por correo — acción manual y explícita, no un cron automático (ver ReportePDF.jsx) */}
        <div style={{padding:'14px 20px',borderTop:'0.5px solid rgba(26,163,104,.15)',display:'flex',flexDirection:'column',gap:8}}>
          <div style={{fontSize:'var(--t-footnote)',fontWeight:600,color:'var(--tx)'}}>{t('adv.pdf.emailLabel')}</div>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            <input
              type="email"
              value={emailTo}
              onChange={e => { setEmailTo(e.target.value); if (emailStatus === 'error') setEmailStatus('idle') }}
              placeholder={t('adv.pdf.emailPlaceholder')}
              disabled={noData}
              style={{flex:'1 1 200px',fontSize:'var(--t-callout)',padding:'9px 12px',borderRadius:6,border:'0.5px solid var(--brd2)',background:'var(--sur)',color:'var(--tx)',fontFamily:'var(--sans)'}}
            />
            <button
              onClick={handleSendEmail}
              disabled={emailStatus === 'sending' || noData || !emailConsentChecked}
              style={{background:emailStatus==='sending'?'var(--sur)':'var(--grn)',color:emailStatus==='sending'?'var(--th)':'var(--bg)',border:'none',borderRadius:6,padding:'9px 18px',minHeight:44,fontSize:'var(--t-footnote)',fontWeight:600,cursor:emailStatus==='sending'||noData||!emailConsentChecked?'not-allowed':'pointer',fontFamily:'var(--sans)',flexShrink:0,opacity:noData||!emailConsentChecked?0.5:1}}
            >
              {emailStatus === 'sending' ? t('adv.pdf.emailSending') : emailStatus === 'sent' ? t('adv.pdf.emailSent') : t('adv.pdf.emailSend')}
            </button>
          </div>
          {emailStatus === 'error' && emailErrorMsg && (
            <div style={{fontSize:'var(--t-footnote)',color:'var(--neg)',fontFamily: 'var(--sans)'}}>{emailErrorMsg}</div>
          )}
          <div style={{display:'flex',alignItems:'flex-start',gap:8}}>
            <input
              id="adv-pdf-email-consent"
              type="checkbox"
              checked={emailConsentChecked}
              onChange={e => setEmailConsentChecked(e.target.checked)}
              disabled={noData}
              style={{width:16,height:16,flexShrink:0,marginTop:1}}
            />
            <label htmlFor="adv-pdf-email-consent" style={{fontSize:'var(--t-footnote)',color:'var(--th)',fontFamily: 'var(--sans)',lineHeight:1.5,cursor:noData?'default':'pointer'}}>
              {t('adv.pdf.emailConsent')}
            </label>
          </div>
        </div>
      </div>

      {/* ── SECCIÓN SUSCRIPCIONES EN MODO ASESOR ── */}
      {subCount > 0 && (
        <div style={{ background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0, borderRadius: 'var(--r)', padding: '16px', marginBottom: 0 }}>
          <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 2 }}>
            {t('adv.subs.title')}
          </div>
          <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 10 }}>
            {t('adv.subs.note')}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px,1fr))', gap: 8, marginBottom: 12 }}>
            {[
              { label: t('adv.subs.monthly'), value: fmtMoney(subMonthly, sym) },
              { label: t('adv.subs.annual'),   value: fmtMoney(subAnnual, sym) },
              { label: t('adv.subs.active'),       value: `${activeSubs.length}` },
              { label: t('adv.subs.pctIncome'), value: mIncome > 0 ? fmtPct(subPct) : '—' },
            ].map(m => (
              <div key={m.label} style={{ background: 'var(--fill)', borderRadius: 6, padding: '8px 10px', border: 0 }}>
                <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 2}}>{m.label}</div>
                <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, fontFamily: 'var(--num)', color: 'var(--tx)' }}>{m.value}</div>
              </div>
            ))}
          </div>
          {/* Alertas de suscripciones */}
          {subAlerts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {subAlerts.map((a, i) => (
                <div key={i} style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: a.type === 'duplicate' ? 'var(--amb)' : a.type === 'income' ? 'var(--amb)' : 'var(--th)', background: 'var(--sur2)', padding: '6px 10px', borderRadius: 6, borderLeft: `2px solid ${a.type === 'duplicate' || a.type === 'income' ? 'var(--amb)' : 'var(--brd)'}` }}>
                  {a.msg}
                </div>
              ))}
            </div>
          )}
          <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 10 }}>
            {t('adv.subs.disclaimer')}
          </div>
        </div>
      )}

      <FinancialDisclaimer />
    </div>
    </ProGate>
  )
}
