// src/pages/NetWorth/index.jsx
// Patrimonio neto — vista consolidada de lo que ya registras en la app:
// activos (ahorro en metas + flujo neto de propiedades) menos pasivos (deudas).
// No agrega datos nuevos: reutiliza Goals, Debts y Projects tal cual existen.
// Con el módulo Inversiones encendido suma aparte la estimación de Invest
// (InvestLine); calcNetWorth no cambia y Reportes sigue sin ella.

import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { Card, CardHeader, PageHeader, Empty } from '../../components/ui/index.jsx'
import NoteFold from '../../components/ui/NoteFold.jsx'
import { fmtMoney as fmtMoneyRaw, currencySymbol } from '../../utils/index.js'
import { portfolioInNetWorth } from '../../utils/investNetWorth.js'
import { isInvestedGoal } from '../../utils/netWorth.js'
import { Switch } from '../Settings/settingsUi.jsx'
import { useNetWorth } from '../../hooks/useNetWorth.js'
import InvestLine from './InvestLine.jsx'
import CountUp from '../../components/CountUp.jsx'
import { navigateTo } from '../../components/quickAddBus.js'
import Money, { useMoney } from '../../components/Money.jsx'
import { Suspense } from 'react'
// Puntos y millas (24-nov-2026): manuales, fuera del total.
import LoyaltyCard from './LoyaltyCard.jsx'

export default function NetWorth() {
  const { settings, goals, updateGoal } = useApp()
  const { t } = useT()
  const sym = currencySymbol(settings.currency, settings.language)
  // Ocultar montos (T13): fmtMoney enmascara cuando settings.hideAmounts está activo.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))

  // Metas con ahorro: candidatas a "Está invertido" (F-34).
  const savedGoals = (goals || []).filter(g => (Number(g?.saved) || 0) > 0)

  // Cálculo compartido (mismo que usa el resumen en Reportes/PDF)
  const { inv, nw } = useNetWorth()
  const { savedInGoals, propsValueTotal, propertiesNet, pendingDebt, receivablesPending, totalActivos, totalPasivos, netWorth, hasData } = nw

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PageHeader title={t('networth.title')} sub={t('networth.sub')} />
      {/* F-25 (17-dic-2026): lo que NO cuenta, dicho arriba; si no, el saldo del banco "desaparece". */}
      <p data-testid="nw-excludes" style={{ margin: '-6px 0 0', fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.45 }}>
        {t('networth.excludes')}
      </p>

      {!hasData ? (
        <Card>
          <Empty text={t('networth.empty')} />
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.7, marginTop: 8 }}>
            {t('networth.emptyHint')}
          </div>
          {/* F-35: el vacío lleva a donde se arma el patrimonio. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <button type="button" className="fos-btn-primary" style={{ width: 'auto' }} onClick={() => navigateTo('goals')}>{t('networth.empty.goal')}</button>
            <button type="button" className="fos-btn-secondary" style={{ width: 'auto' }} onClick={() => navigateTo('debts')}>{t('networth.empty.debt')}</button>
          </div>
        </Card>
      ) : (
        <>
          <Card data-tour="nw-total">
            <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
              <div className="num" style={{ fontSize: 'var(--t-large-title)', fontWeight: 700, color: netWorth >= 0 ? 'var(--pos)' : 'var(--neg)' }}>
                {netWorth >= 0 ? '' : '−'}<Money><CountUp value={Math.abs(netWorth)} format={(v) => fmtMoneyRaw(v, sym)} duration={750} /></Money>
              </div>
              <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', marginTop: 4 }}>
                {t('networth.formula', { a: fmtMoney(totalActivos, sym), p: fmtMoney(totalPasivos, sym) })}
              </div>
            </div>
          </Card>

          <div data-tour="nw-split" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
            <Card>
              <CardHeader title={t('networth.assets')} />
              <Row label={t('networth.savedInGoals')} value={savedInGoals} sym={sym} color="var(--pos)" />
              <Row label={t('networth.propsValue')} value={propsValueTotal} sym={sym} color="var(--pos)" />
              <Row label={t('networth.propsPositive')} value={Math.max(0, propertiesNet)} sym={sym} color="var(--pos)" />
              <Row label={t('networth.receivables')} value={receivablesPending} sym={sym} color="var(--pos)" />
              {inv && <InvestLine inv={inv} sym={sym} />}
              {/* F-34 (18-dic-2026): en lugar del aviso de doble conteo, un interruptor
                  "Está invertido" por meta; la marcada sale del total (utils/netWorth.js). */}
              {portfolioInNetWorth(inv) && savedGoals.length > 0 && (
                <InvestedGoals goals={savedGoals} sym={sym} t={t} onToggle={(g) => updateGoal?.({ ...g, inInvestments: !isInvestedGoal(g) })} />
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, marginTop: 6, borderTop: '.5px solid var(--brd)' }}>
                <span style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{t('networth.totalAssets')}</span>
                <span style={{ fontSize: 'var(--t-subhead)', fontWeight: 700, fontFamily: 'var(--num)', color: 'var(--pos)' }}><Money>{fmtMoney(totalActivos, sym)}</Money></span>
              </div>
            </Card>

            <Card>
              <CardHeader title={t('networth.liabilities')} />
              <Row label={t('networth.pendingDebts')} value={pendingDebt} sym={sym} color="var(--neg)" />
              <Row label={t('networth.propsNegative')} value={Math.max(0, -propertiesNet)} sym={sym} color="var(--neg)" />
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, marginTop: 6, borderTop: '.5px solid var(--brd)' }}>
                <span style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)' }}>{t('networth.totalLiabilities')}</span>
                <span style={{ fontSize: 'var(--t-subhead)', fontWeight: 700, fontFamily: 'var(--num)', color: 'var(--neg)' }}><Money>{fmtMoney(totalPasivos, sym)}</Money></span>
              </div>
            </Card>
          </div>

          {/* Nota de cálculo (texto-ux P3, 30-nov-2026): el mismo texto, plegado
              en "¿Qué incluye?" para que el total y su desglose quepan arriba. */}
          <NoteFold label={t('networth.whatIncludes')} testId="networth-includes">
            <p>{t(inv ? 'networth.investments.disclaimer' : 'networth.disclaimer')}</p>
            {propsValueTotal > 0 && <p>{t('networth.propsValueNote')}</p>}
          </NoteFold>
        </>
      )}
      <Suspense fallback={null}><LoyaltyCard sym={sym} netWorth={netWorth} /></Suspense>
    </div>
  )
}

function Row({ label, value, sym, color }) {
  // Ocultar montos (T13): fmtMoney enmascara cuando settings.hideAmounts está activo.
  const { m } = useMoney()
  const fmtMoney = (n, s) => m(fmtMoneyRaw(n, s))
  if (!value) return null
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '5px 0' }}>
      <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)' }}>{label}</span>
      <span style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, fontFamily: 'var(--num)', color }}><Money>{fmtMoney(value, sym)}</Money></span>
    </div>
  )
}

// F-34: una fila por meta con ahorro, con su interruptor. Persistido en la meta.
function InvestedGoals({ goals, sym, t, onToggle }) {
  const { m } = useMoney()
  return (
    <div data-testid="networth-invested-goals" style={{ padding: '8px 0 4px', borderTop: '.5px solid var(--brd)', marginTop: 4 }}>
      <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', fontFamily: 'var(--sans)' }}>{t('networth.goalsInvested.title')}</div>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.5, marginBottom: 2 }}>{t('networth.goalsInvested.sub')}</div>
      {goals.map(g => (
        <div key={g.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ minWidth: 0, fontSize: 'var(--t-footnote)', color: 'var(--tx)', fontFamily: 'var(--sans)' }}>
            {g.name} · <span className="num" style={{ color: 'var(--th)' }}><Money>{m(fmtMoneyRaw(Number(g.saved) || 0, sym))}</Money></span>
            <span style={{ display: 'block', color: 'var(--th)' }}>{t('networth.goalInvested')}</span>
          </span>
          <Switch checked={isInvestedGoal(g)} label={t('networth.goalInvested.aria', { goal: g.name })} onChange={() => onToggle(g)} />
        </div>
      ))}
    </div>
  )
}
