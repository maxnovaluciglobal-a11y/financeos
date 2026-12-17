// src/pages/Coach/index.jsx
// FinanceOS Coach — Motor de señales orientativas local
// Sin IA externa · Sin backend · 100% offline
// Las sugerencias son orientativas y no constituyen asesoría financiera.

import { useMemo } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { evaluateCoach, calcCoachMetrics, COACH_CONFIG } from '../../data/coachRules.js'
import { savingsRateLevel, subscriptionsLevel, debtLoadLevel, emergencyLevel } from '../../core/finance/policy.js'
import useSubscriptionMetrics from '../../hooks/useSubscriptionMetrics.js'
import { scoreLevel, SCORE_LEVELS } from '../../utils/financialScore.js'
import { useIqScore } from '../../hooks/useIqScore.js'
import { ScoreState, ScoreStateIcon } from '../../components/ScoreState.jsx'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { fmtPct, fmtDecimal, currentMonth, localDateStr } from '../../utils/index.js'
import { monthPlan } from '../../utils/recurring.js'
import { PageHeader } from '../../components/ui/index.jsx'
import { monthLabel } from '../shared/constants.js'
import { ChevronRight } from 'lucide-react'
import { navigateTo } from '../../components/quickAddBus.js'
import { signalLink } from './signalLinks.js'
import HowCalc from './HowCalc.jsx'
import LegalNote from '../../components/legal/LegalNote.jsx'
import c from './coach.module.css'

// ── ICONO POR SEVERIDAD ────────────────────────────────────────────────────
// Íconos por severidad (T17): antes glifos ◈ ⚠ ⊗; ahora el mismo vocabulario de
// forma que el estado del IQ Score.
const SEV_ICON  = { info: 'info', attention: 'attention', warning: 'warning' }
// keys de traducción
const SEV_LABEL = { info: 'coach.sev.info', attention: 'coach.sev.attention', warning: 'coach.sev.warning' }

// ── TARJETA DE SEÑAL ───────────────────────────────────────────────────────
function SignalCard({ signal }) {
  const { t } = useT()
  const color = COACH_CONFIG.severityColors[signal.severity] || 'var(--th)'
  const link = signalLink(signal)
  return (
    <div style={{
      background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0,
      borderRadius: 'var(--r)', padding: '12px 14px', marginBottom: 8,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <SignalIcon kind={SEV_ICON[signal.severity]} size={14} color={color} />
        {/* Barrido 16-dic (P11): el grupo ya lleva la severidad como título; en la
            tarjeta queda el ícono y la palabra solo para el lector de pantalla. */}
        <span className="sr-only">{t(SEV_LABEL[signal.severity])}</span>
        <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginLeft: 'auto' }}>
          {signal.category}
        </span>
      </div>
      <div style={{ fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }}>
        {signal.title}
      </div>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.6 }}>
        {signal.msg}
      </div>
      {/* La acción es un botón corto que lleva a la pantalla (texto-ux P6, 30-nov). */}
      {link && (
        <button type="button" className={c.go} onClick={() => navigateTo(link.page)}>
          {t(link.key)}
          <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

// ── RESUMEN DE CATEGORÍA ───────────────────────────────────────────────────
function CategorySummary({ signals }) {
  const cats = {}
  signals.forEach(s => {
    if (!cats[s.category]) cats[s.category] = { info: 0, attention: 0, warning: 0 }
    cats[s.category][s.severity]++
  })

  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
      {Object.entries(cats).map(([cat, counts]) => {
        const dominant = counts.warning > 0 ? 'warning' : counts.attention > 0 ? 'attention' : 'info'
        const color = COACH_CONFIG.severityColors[dominant]
        return (
          <div key={cat} style={{
            padding: '5px 11px', borderRadius: 'var(--rs)', fontSize: 'var(--t-footnote)',
            background: 'var(--fill)', border: 0,
            color: 'var(--tm)', fontFamily: 'var(--sans)',
            display: 'flex', alignItems: 'center', gap: 5,
          }}>
            <SignalIcon kind={SEV_ICON[dominant]} size={12} color={color} />
            {cat}
          </div>
        )
      })}
    </div>
  )
}

// ── KPI BAR ────────────────────────────────────────────────────────────────
// level: 'ok' | 'attention' | 'risk' (misma escala que el IQ Score, D3). El
// ícono junto al valor hace que el estado no dependa solo del color de la barra.
function KpiBar({ label, value, pct, level }) {
  const { t } = useT()
  const color = SCORE_LEVELS[level]?.color
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 'var(--t-footnote)', marginBottom: 3 }}>
        <span style={{ color: 'var(--tm)', fontFamily: 'var(--sans)' }}>{label}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: color || 'var(--tx)', fontFamily: 'var(--num)' }}>
          {level && <ScoreStateIcon level={level} size={13} />}
          {value}
          {level && <span className="sr-only">{t(SCORE_LEVELS[level].key)}</span>}
        </span>
      </div>
      <div style={{ height: 4, background: 'var(--sur2)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: '100%', transform: `scaleX(${Math.min(pct, 1)})`, transformOrigin: 'left', background: color || 'var(--grn)', borderRadius: 2, transition: 'transform .4s' }} />
      </div>
    </div>
  )
}

// Plan del mes activo (Pagos fijos): fijos pendientes y ya pagados para la
// proyección de las señales, igual que el IQ Score (hooks/useIqScore.js).
function useCoachPlan(recurring, incAll, expAll, settings) {
  const activeMonth = settings?.activeMonth || currentMonth()
  const today = localDateStr()
  return useMemo(() => monthPlan(recurring || [], activeMonth, { incomes: incAll || [], expenses: expAll || [], today }),
    [recurring, activeMonth, incAll, expAll, today])
}

// ── COMPONENTE PRINCIPAL ───────────────────────────────────────────────────
export default function Coach() {
  const { t } = useT()
  const { incomes: _incAll, expenses: _expAll, budgets, debts, goals, settings, recurring, setAsides } = useApp()
  const incomes = (_incAll || []).filter(r => !r?.inv)   // panorama personal: excluye inversión
  const expenses = (_expAll || []).filter(r => !r?.inv)
  const { subs } = useSubscriptionMetrics()
  const plan = useCoachPlan(recurring, _incAll, _expAll, settings)

  const metrics = useMemo(() =>
    calcCoachMetrics({ incomes, expenses, budgets, debts, goals, subs, settings, plan, setAsides, today: localDateStr() }),
    [incomes, expenses, budgets, debts, goals, subs, settings, plan, setAsides]
  )

  const signals = useMemo(() => evaluateCoach(metrics, t), [metrics, t])

  const warnings    = signals.filter(s => s.severity === 'warning')
  const attentions  = signals.filter(s => s.severity === 'attention')
  const infos       = signals.filter(s => s.severity === 'info')

  const fmtP = n => fmtPct(n)

  // El IQ Score del mes, el MISMO número que Inicio, Panorama y Modo Asesor
  // (hooks/useIqScore.js). Antes era un "puntaje de hábitos" propio
  // (100 − señales) y el mismo mes daba 44 acá y 80 en Inicio (QA I4).
  const iq = useIqScore()
  const score = iq?.score ?? 0
  const level = iq?.level ?? scoreLevel(score)
  const scoreColor = SCORE_LEVELS[level].color
  // Umbrales de cada KPI → nivel (los mismos cortes de color que ya tenía cada barra)

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        {/* Encabezado único (UI-M8): sin antetítulo; el subtítulo es solo el mes
            (texto-ux, 30-nov-2026: una línea). Los dos avisos de abajo, legal y de
            privacidad, quedan como están. */}
        <PageHeader title={t('coach.title')} sub={monthLabel(metrics.activeMonth)} />
        <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', margin: '-8px 0 6px' }}>
          {t('coach.disclaimerShort')}
        </p>
        <p style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', background: 'var(--sur2)', padding: '5px 9px', borderRadius: 6, display: 'inline-block' }}>
          {t('coach.localBadge')}
        </p>
      </div>

      {/* Score + KPIs */}
      <div data-tour="coach-score" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 16, background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0, borderRadius: 'var(--r)', padding: '16px', marginBottom: 4, alignItems: 'center' }}>
        {/* Score circle */}
        <div style={{ textAlign: 'center', padding: '0 12px' }}>
          <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--th)', fontFamily: 'var(--sans)'}}>{t('coach.score.label')}</div>
          <div style={{ fontSize: 42, fontWeight: 700, color: scoreColor, fontFamily: 'var(--sans)', lineHeight: 1, letterSpacing: '-2px' }}>
            {score}
          </div>
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 2 }}>/100</div>
          <ScoreState level={level} label={t(SCORE_LEVELS[level].key)} size={14} style={{ fontSize: 'var(--t-subhead)', marginTop: 6, justifyContent: 'center' }} />
        </div>

        {/* KPIs */}
        <div>
          <KpiBar
            label={t('coach.kpi.savingRate')}
            value={fmtP(metrics.savingsRate)}
            pct={Math.max(0, metrics.savingsRate)}
            level={savingsRateLevel(metrics.savingsRate, metrics.savingsTarget)}
          />
          <KpiBar
            label={t('coach.kpi.subsRatio')}
            value={fmtP(metrics.subscriptionRatio)}
            pct={metrics.subscriptionRatio}
            level={subscriptionsLevel(metrics.subscriptionRatio)}
          />
          <KpiBar
            label={t('coach.kpi.debtLoad')}
            value={fmtP(metrics.debtLoad)}
            pct={metrics.debtLoad}
            level={debtLoadLevel(metrics.debtLoad)}
          />
          {metrics.monthlyExpense > 0 && (
            <KpiBar
              label={t('coach.kpi.emergency')}
              value={t('coach.kpi.months', { n: fmtDecimal(metrics.emergencyFundMonths) })}
              pct={metrics.emergencyFundMonths / metrics.emergencyTarget}
              level={emergencyLevel(metrics.emergencyFundMonths, metrics.emergencyTarget)}
            />
          )}
        </div>
      </div>

      {/* Cómo se calcula (texto-ux P3): plegado. Antes la nota del puntaje iba en
          4 líneas bajo el número. */}
      <HowCalc label={t('coach.howCalc')} className={c.howCalc}>
        <p>{t('coach.score.note')}</p>
        <p>{t('coach.howCalc.body', {
          save: fmtPct(metrics.savingsTarget, { decimals: 0 }),
          subs: fmtPct(COACH_CONFIG.thresholds.subscriptionRatioWarn, { decimals: 0 }),
          debt: fmtPct(COACH_CONFIG.thresholds.debtLoadWarn, { decimals: 0 }),
          em: metrics.emergencyTarget,
        })}</p>
      </HowCalc>

      {/* Resumen de señales */}
      {signals.length > 0 && (
        <div data-tour="coach-signals" style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
          {warnings.length > 0 && (
            <div style={{ padding: '6px 12px', background: 'var(--red-bg)', border: '.5px solid var(--red)', borderRadius: 'var(--rs)', fontSize: 'var(--t-footnote)', color: 'var(--red)', fontFamily: 'var(--sans)' }}>
              <InlineIcon kind="warning" size={13} />{t('coach.badge.review', { n: warnings.length })}
            </div>
          )}
          {attentions.length > 0 && (
            <div style={{ padding: '6px 12px', background: 'var(--amb-bg)', border: '.5px solid var(--amb)', borderRadius: 'var(--rs)', fontSize: 'var(--t-footnote)', color: 'var(--amb)', fontFamily: 'var(--sans)' }}>
              <InlineIcon kind="attention" size={13} />{t('coach.badge.attention', { n: attentions.length })}
            </div>
          )}
          {infos.length > 0 && (
            <div style={{ padding: '6px 12px', background: 'var(--grn-bg)', border: '.5px solid var(--grn)', borderRadius: 'var(--rs)', fontSize: 'var(--t-footnote)', color: 'var(--grn)', fontFamily: 'var(--sans)' }}>
              <InlineIcon kind="info" size={13} />{t('coach.badge.info', { n: infos.length })}
            </div>
          )}
        </div>
      )}

      {/* Categorías activas */}
      {signals.length > 0 && <CategorySummary signals={signals} />}

      {/* Señales por prioridad */}
      {signals.length === 0 ? (
        <div style={{ background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0, borderRadius: 'var(--r)', padding: '28px', textAlign: 'center' }}>
          <div style={{ marginBottom: 8, color: 'var(--pos)', display: 'flex', justifyContent: 'center' }}><SignalIcon kind="ok" size={22} /></div>
          <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }}>{t('coach.empty.title')}</div>
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>
            {t('coach.empty.sub')}
          </div>
        </div>
      ) : (
        <>
          {warnings.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--red)', marginBottom: 8 }}>
                <InlineIcon kind="warning" size={12} />{t('coach.section.review')}
              </div>
              {warnings.map(s => <SignalCard key={s.id} signal={s} />)}
            </div>
          )}
          {attentions.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--amb)', marginBottom: 8 }}>
                <InlineIcon kind="attention" size={12} />{t('coach.section.attention')}
              </div>
              {attentions.map(s => <SignalCard key={s.id} signal={s} />)}
            </div>
          )}
          {infos.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--grn)', marginBottom: 8 }}>
                <InlineIcon kind="info" size={12} />{t('coach.section.info')}
              </div>
              {infos.map(s => <SignalCard key={s.id} signal={s} />)}
            </div>
          )}
        </>
      )}

      {/* Checklist mensual */}
      {signals.length >= 0 && (() => {
        const items = [
          { done: (incomes.filter(r => r?.date?.startsWith(settings?.activeMonth || '')).length > 0), label: t('coach.check.incomes') },
          { done: (expenses.filter(r => r?.date?.startsWith(settings?.activeMonth || '')).length > 0), label: t('coach.check.expenses') },
          { done: (budgets.length > 0), label: t('coach.check.budget') },
          { done: (goals.length > 0), label: t('coach.check.goal') },
          { done: (signals.filter(s => s.severity === 'warning').length === 0), label: t('coach.check.noWarnings') },
        ]
        const doneCount = items.filter(i => i.done).length
        return (
          <div data-tour="coach-check" style={{ background: 'var(--box-bg)', boxShadow: 'var(--box-sh)', border: 0, borderRadius: 'var(--r)', padding: '14px 16px', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ fontFamily: 'var(--sans)', fontWeight: 600, fontSize: 'var(--t-footnote)', color: 'var(--th)'}}>{t('coach.check.title')}</div>
              <span style={{ fontFamily: 'var(--sans)', fontSize: 'var(--t-footnote)', color: doneCount === items.length ? 'var(--accent)' : 'var(--th)' }}>{doneCount}/{items.length}</span>
            </div>
            {items.map((it, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: i < items.length - 1 ? '.5px solid var(--brd)' : 'none' }}>
                <span style={{ fontSize: 'var(--t-subhead)', color: it.done ? 'var(--accent)' : 'var(--brd2)', flexShrink: 0 }}>{it.done ? '✓' : '○'}</span>
                <span style={{ fontSize: 'var(--t-footnote)', color: it.done ? 'var(--tx)' : 'var(--th)' }}>{it.label}</span>
              </div>
            ))}
          </div>
        )
      })()}

      {/* Disclaimer completo al pie: plegado tras la primera oración (LegalNote,
          decisión de Walter del 17-dic-2026); el texto no cambia. */}
      <LegalNote testId="coach-disclaimer-full" text={t('coach.disclaimerFull')} style={{ padding: '10px 12px', background: 'var(--fill)', border: 0, borderRadius: 'var(--r)', fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.6, marginTop: 8 }} />
    </div>
  )
}

// ── EXPORT HOOK PARA INTEGRACIÓN ──────────────────────────────────────────
export function useCoachSignals() {
  const { t } = useT()
  const { incomes: _incAll, expenses: _expAll, budgets, debts, goals, settings, recurring, setAsides } = useApp()
  const incomes = (_incAll || []).filter(r => !r?.inv)   // panorama personal: excluye inversión
  const expenses = (_expAll || []).filter(r => !r?.inv)
  const { subs } = useSubscriptionMetrics()
  const plan = useCoachPlan(recurring, _incAll, _expAll, settings)
  const metrics = useMemo(() =>
    calcCoachMetrics({ incomes, expenses, budgets, debts, goals, subs, settings, plan, setAsides, today: localDateStr() }),
    [incomes, expenses, budgets, debts, goals, subs, settings, plan, setAsides]
  )
  const signals = useMemo(() => evaluateCoach(metrics, t), [metrics, t])
  return { signals, metrics }
}
