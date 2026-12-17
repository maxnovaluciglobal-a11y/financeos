// src/pages/Panorama/index.jsx — "¿Cómo voy en general?" (poda P1, 30-oct-2026).
// Hub del análisis: reemplaza la vista detallada del Inicio y junta en un
// solo hogar lo que antes estaba repartido entre el Inicio y el Menú (IQ
// Score con factores y siguiente paso, señales del Diagnóstico, Ingresos y
// Gastos con su variación, tasa de ahorro, suscripciones, patrimonio,
// proyección, gráficos). Patrón "Análisis" de Copilot y Monarch (E7 de la
// propuesta). Se llega desde "Más" › Panorama y desde la línea del IQ en el
// Inicio. 20-nov-2026 (Walter, UX-N11): índice arriba. "Tus análisis" muestra
// cada página completa (Diagnóstico, Proyección, Patrimonio, Reportes,
// Suscripciones, Inversiones) con su cifra clave, a un toque y sin bajar; abajo
// queda solo lo del mes (cifras, proyección y un gráfico). Lo que antes se
// apilaba aquí (Patrimonio, Inversiones, ritmo, barras de 6 meses y flujo)
// vive en su propia pantalla.
import { ChevronRight } from 'lucide-react'
import { useT } from '../../i18n/useT.js'
import { PageHeader, Card, CardHeader } from '../../components/ui/index.jsx'
import ChartCard from '../../components/charts/ChartCard.jsx'
import CategoryDonut from '../../components/charts/CategoryDonut.jsx'
import CountUp from '../../components/CountUp.jsx'
import Money from '../../components/Money.jsx'
import { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useHomeData } from '../Dashboard/useHomeData.jsx'
import { IncExpTiles } from '../Dashboard/HomeKpis.jsx'
import ScoreCard from '../Dashboard/ScoreCard.jsx'
import AnalysisGrid from './AnalysisGrid.jsx'
import { MonthReadingLong, ConclusionTitle } from '../Dashboard/MonthReading.jsx'
import { useReadingText } from '../Dashboard/useMonthReading.js'
import { categoryConclusion } from '../../utils/monthReading.js'
import ProjectionCard from '../Dashboard/ProjectionCard.jsx'
import CountryTool from '../Dashboard/CountryTool.jsx'
import DonutEmpty from '../Dashboard/DonutEmpty.jsx'
import { currentMonth, fmtMoney, fmtPct } from '../../utils/index.js'
import { monthLabel } from '../shared/constants.js'
import hs from '../Dashboard/Home.module.css'
import { savingsRateLevel, savingsTarget, LEVEL_COLOR } from '../../core/finance/policy.js'
import { savingRateText } from '../../utils/monthLeft.js'

export default function Panorama({ setPage }) {
  const { t } = useT()
  const d = useHomeData()
  const { settings, sym, activeMonth, kpis, healthScore, todoItems, money, dualOn, toUSD, propFlow, flujoTotal, subMonthly } = d

  const secondary = [
    ...(propFlow.has ? [{ label: t('dash.kpi.totalFlow'), color: flujoTotal >= 0 ? 'var(--pos)' : 'var(--neg)', sub: [t('dash.kpi.personalPlusProps', { v: `${propFlow.net >= 0 ? '+' : '−'}${money(Math.abs(propFlow.net))}` }),
      // UX-N2: lo personal es "Te queda", que ya descuenta los fijos por pagar.
      kpis.pendingFixed > 0 && t('home.kpi.pendingFixed', { v: money(kpis.pendingFixed) })].filter(Boolean).join(' · '), raw: flujoTotal, count: true }] : []),
    { label: t('dash.kpi.savingRate'), value: savingRateText(kpis.savingRate, fmtPct, t), color: LEVEL_COLOR[savingsRateLevel(kpis.savingRate, savingsTarget(settings))], sub: t('dash.kpi.ofIncome') },
    { label: t('dash.kpi.subs'), value: t('dash.kpi.perMonth', { v: money(subMonthly) }), color: 'var(--tx)', sub: t('dash.kpi.perYear', { v: money(subMonthly * 12) }), page: 'subscriptions' },
  ]

  const expected = Number(settings.estimatedMonthlyIncome) || 0

  // Títulos que ya son la conclusión (#9), con las mismas cifras del gráfico.
  const text = useReadingText(sym)
  const catTitle = text(categoryConclusion(d.monthExpenses))

  return (
    <div>
      <PageHeader title={t('nav.panorama')} sub={monthLabel(activeMonth)} />
      <div className={hs.home}>
        <div className={hs.stack}>
          {/* El mes en palabras: lo primero que se lee. */}
          <MonthReadingLong kpis={kpis} expenses={d.expenses} budgets={d.budgets} pending={d.pendingSum} activeMonth={activeMonth} settings={settings} sym={sym} />

          {/* IQ Score en una línea: su detalle está en Diagnóstico. */}
          <ScoreCard healthScore={healthScore} activeMonth={activeMonth} compact
            linkPage="coach" linkLabelKey="panorama.grid.viewDiagnosis"
            isCurrentMonth={activeMonth === currentMonth()} setPage={setPage} />

          {/* Tus análisis: cada página completa a un toque, con su cifra. */}
          <AnalysisGrid d={d} setPage={setPage} />

          {/* Para hacer hoy — señales del Diagnóstico + insights (Fase 05), solo
              los títulos y el enlace a Señales del mes. */}
          {todoItems.length > 0 && (
            <Card style={{ padding: '16px 18px' }}>
              <CardHeader
                title={<><InlineIcon kind="diagnosis" size={13} />{t('dash.signals.title')}</>}
                // Barrido 16-dic (P13): "Ver señales del mes" ya está en la fila del IQ Score.
                right={setPage && !healthScore && (
                  <button type="button" onClick={() => setPage('coach')}
                    style={{ minHeight: 44, fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--color-brand-text)', cursor: 'pointer', background: 'none', border: 0, padding: 0 }}>
                    {t('dash.signals.viewAll')}
                  </button>
                )}
              />
              {todoItems.slice(0, 2).map((item, i) => (
                <button key={i} type="button" onClick={() => item.page && setPage?.(item.page)}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%', minHeight: 44, textAlign: 'left',
                    background: 'none', border: 'none', cursor: item.page ? 'pointer' : 'default', padding: 0,
                    marginBottom: i < Math.min(todoItems.length, 2) - 1 ? 4 : 0, font: 'inherit' }}>
                  <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, alignSelf: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: item.color, background: `color-mix(in srgb, ${item.color} 14%, transparent)` }}>{item.icon}</span>
                  {/* Solo el título: el detalle de cada señal vive en Señales del mes
                      (texto-ux, 30-nov-2026: Panorama no copia sus tarjetas). */}
                  <span style={{ flex: 1, minWidth: 0, alignSelf: 'center', fontSize: 'var(--t-subhead)', fontWeight: 600, color: 'var(--tx)' }}>{item.title}</span>
                  {item.page && <span aria-hidden="true" style={{ fontSize: 'var(--t-subhead)', color: item.color, flexShrink: 0, alignSelf: 'center' }}>→</span>}
                </button>
              ))}
            </Card>
          )}

          {/* Ingresos y Gastos con su variación (antes, en el Inicio) + tasa
              de ahorro, suscripciones y flujo total. */}
          <section aria-labelledby="pano-month-title" data-tour="pano-month">
            <h2 id="pano-month-title" className={hs.cardTitle} style={{ margin: '0 0 8px' }}>{t('panorama.month.title')}</h2>
            <IncExpTiles kpis={kpis} activeMonth={activeMonth} sym={sym} dualOn={dualOn} toUSD={toUSD} onOpen={setPage} country={settings.country} />
            <div className={hs.secondary}>
              {secondary.map((k, i) => {
                const Tag = k.page && setPage ? 'button' : 'div'
                return (
                  <Tag key={i} type={Tag === 'button' ? 'button' : undefined} onClick={Tag === 'button' ? () => setPage(k.page) : undefined}
                    className={`${hs.card} ${hs.kpi} ${Tag === 'button' ? hs.kpiTap : ''}`}>
                    <div className={hs.kpiLabel}>{k.label}{Tag === 'button' && <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className={hs.kpiChevron} />}</div>
                    <div className={`num ${hs.kpiValue}`} style={{ color: k.color }}>
                      {k.count ? <Money><CountUp value={k.raw} format={(v) => `${k.raw < 0 ? '−' : ''}${fmtMoney(v, sym)}`} /></Money> : k.value}
                    </div>
                    <div className={hs.kpiSub}>{k.sub}</div>
                  </Tag>
                )
              })}
            </div>
          </section>

          {/* Ingreso esperado vs recibido */}
          {expected > 0 && kpis.totalInc > 0 && (() => {
            const diff = kpis.totalInc - expected
            const over = diff >= 0
            return (
              <div style={{ background: over ? 'color-mix(in srgb, var(--pos) 8%, transparent)' : 'color-mix(in srgb, var(--neg) 8%, transparent)', border: 0, borderRadius: 'var(--r)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <div style={{ fontFamily: 'var(--sans)', fontWeight: 600, fontSize: 'var(--t-footnote)', color: 'var(--th)', marginBottom: 4 }}>{t('dash.expected.title')}</div>
                  <div style={{ fontSize: 'var(--t-subhead)', color: 'var(--tx)' }}>
                    {t('dash.expected.expected')} <strong><Money>{fmtMoney(expected, sym)}</Money></strong> · {t('dash.expected.received')} <strong style={{ color: over ? 'var(--pos)' : 'var(--neg)' }}><Money>{fmtMoney(kpis.totalInc, sym)}</Money></strong>
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-headline)', fontWeight: 700, color: over ? 'var(--pos)' : 'var(--neg)' }}>
                  {fmtPct(diff / expected, { signed: true })}
                </div>
              </div>
            )
          })()}

          <ProjectionCard incomes={d.incomes} expenses={d.expenses} activeMonth={activeMonth} pending={d.pendingSum} plan={d.plan}
            kpis={kpis} money={money} dualOn={dualOn} toUSD={toUSD} setPage={setPage} />

          <ChartCard title={<ConclusionTitle plain={t('dash.chart.cat.title')} conclusion={catTitle} />} subtitle={monthLabel(activeMonth)} minHeight={160}>
            {d.monthExpenses.some(r => Number(r?.amount) > 0)
              ? <CategoryDonut records={d.monthExpenses} sym={sym} maxCategories={6}
                  onCategoryClick={setPage ? (cat) => { try { sessionStorage.setItem('fos_drill_category', cat) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } ; setPage('movements') } : undefined}/>
              : <DonutEmpty />}
          </ChartCard>

          {/* #03 — Herramienta fiscal del país. */}
          <CountryTool country={settings.country} setPage={setPage} />

        </div>
      </div>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.6, marginTop: 16 }}>
        {t('dash.disclaimer')}
      </div>
    </div>
  )
}
