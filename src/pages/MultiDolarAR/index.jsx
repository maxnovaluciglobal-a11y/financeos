// src/pages/MultiDolarAR/index.jsx
// Multi-dólar en vivo + comparador de rendimientos — Argentina. Sustituye al
// ajuste por IPC como tarjeta protagonista (el pain real no es "cuánto vale
// mi plata de hace 6 meses", es "a qué dólar la paso hoy y en qué la dejo
// mientras tanto"). Solo visible si settings.country === 'AR'.
// B1 (una sola tasa): arriba de las cotizaciones se muestra la tasa de
// referencia del usuario (la misma del Inicio, con fuente y fecha); si la
// consulta trae una más reciente, se ofrece con "Usar" y nunca la reemplaza sola.

import NoteFold from '../../components/ui/NoteFold.jsx'
import { useState, useMemo, useEffect } from 'react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { Card, CardHeader, FormRow, FormGroup, Alert, PageHeader } from '../../components/ui/index.jsx'
import ProGate from '../../components/ui/ProGate.jsx'
import { loadTasaAR } from '../../utils/tasaAR.js'
import { calcRendimiento, TNA_DEFAULTS } from '../../utils/rendimientosAR.js'
import { fmtFixed, fmtPctPoints, fmtMoney, currencySymbol } from '../../utils/index.js'
import { fmtDay, rateSourceText, FreshRate } from '../Dashboard/RefCurrency.jsx'
import { resolveRefRate, rateOptions, fresherRate, ratePatch } from '../../utils/refRate.js'
import { canPrefillFrom, dataCurrencyOf, offerableFreshRate } from '../../utils/toolPrefill.js'

const fmtARS = (n) => fmtFixed(n, 'es-AR')
const fmtUSD = (n) => `US$${(Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`

const DOLARES = [
  { key: 'blue', label: 'Blue' },
  { key: 'mep', label: 'MEP (Bolsa)' },
  { key: 'ccl', label: 'CCL' },
  { key: 'oficial', label: 'Oficial' },
  { key: 'cripto', label: 'Cripto (USDT)' },
  { key: 'tarjeta', label: 'Tarjeta' },
  { key: 'mayorista', label: 'Mayorista' },
]

// Los hooks del cuerpo no pueden quedar detrás del `return` por país (ING-9:
// rules-of-hooks); cambiar el país con la página abierta rompía el render.
export default function MultiDolarAR() {
  const { settings } = useApp()
  const { t } = useT()
  const country = (settings.country || 'CL').toUpperCase()

  if (country !== 'AR') {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--th)', fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)' }}>
        {t('multidolarar.onlyAR')}
      </div>
    )
  }
  return <MultiDolarARBody />
}

function MultiDolarARBody() {
  const { t, lang } = useT()
  const { settings, updateSettings, showToast } = useApp()
  // La tasa guardada es "unidades de la moneda principal por 1 US$": solo sirve
  // acá si la moneda principal es ARS (utils/toolPrefill.js).
  const ref = useMemo(() => (canPrefillFrom(dataCurrencyOf(settings), 'ARS')
    ? resolveRefRate(settings, (k) => { try { return localStorage.getItem(k) } catch { return null } })
    : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo los campos de la tasa
    [settings.usdRate, settings.usdRateAt, settings.usdRateSource, settings.country, settings.currency])

  const [live, setLive] = useState(null)
  useEffect(() => { loadTasaAR().then(setLive) }, [])
  const sym = currencySymbol('ARS', lang)
  // "Usar" guarda la tasa en la cuenta: solo si la cuenta está en ARS (M3).
  const fresh = useMemo(() => (live ? offerableFreshRate(fresherRate(ref, rateOptions(settings, { ar: live }), 'AR'), settings, 'ARS') : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live, ref, settings.currency])
  function usarFresh() {
    const patch = offerableFreshRate(fresh, settings, 'ARS') && ratePatch(fresh)
    if (!patch) return
    updateSettings?.({ ...settings, ...patch })
    showToast?.(t('refcur.saved'))
  }

  return (
    <ProGate feature={t('multidolarar.proFeature')}>
      <div className="stack">
        <PageHeader title={t('multidolarar.title')} sub={t('multidolarar.sub')} />

        <Alert type="info">{t('multidolarar.disclaimer')}</Alert>

        <Card>
          <CardHeader title={t('multidolarar.rates.title')} right={
            live && (
              <span style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: live.source === 'api' ? 'var(--accent)' : 'var(--th)' }}>
                {live.source === 'api' ? `● ${t('multidolarar.rates.liveAt', { date: fmtDay(live.at ?? live.ts, true) })}` : `○ ${t('multidolarar.rates.offlineAt', { date: fmtDay(live.at ?? live.ts) })}`}
              </span>
            )
          } />
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5, marginBottom: 10 }}>
            {ref
              ? <><span className="num">1 {currencySymbol('USD', lang)} = {fmtMoney(ref.rate, sym)}</span> · {t('refcur.inUse', { desc: rateSourceText(ref, t) })}</>
              : t('refcur.noRefPanel')}
            <FreshRate fresh={fresh} sym={sym} onUse={usarFresh} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
            {DOLARES.map(d => (
              <div key={d.key} style={{ background: 'var(--fill)', border: 0, borderRadius: 'var(--r)', padding: '10px 12px', textAlign: 'center' }}>
                <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 4 }}>{d.label}</div>
                <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-headline)', fontWeight: 700, color: 'var(--tx)' }}>
                  {live ? fmtARS(live[d.key]) : '—'}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {live && <RendimientosCard blue={live.blue} />}
      </div>
    </ProGate>
  )
}

function RendimientosCard({ blue }) {
  const { t } = useT()
  const [capital, setCapital] = useState('')
  const [dias, setDias] = useState('30')
  const [tnas, setTnas] = useState(TNA_DEFAULTS)

  function setTna(key, val) {
    setTnas(p => ({ ...p, [key]: val === '' ? 0 : Number(val) }))
  }

  const instrumentos = useMemo(() => {
    const c = Number(capital) || 0
    const d = Number(dias) || 0
    return [
      { key: 'plazoFijo', label: t('multidolarar.instrumentos.plazoFijo'), ...calcRendimiento(c, tnas.plazoFijo, d) },
      { key: 'cuentaRemunerada', label: t('multidolarar.instrumentos.cuentaRemunerada'), ...calcRendimiento(c, tnas.cuentaRemunerada, d) },
      { key: 'fciMoneyMarket', label: t('multidolarar.instrumentos.fciMoneyMarket'), ...calcRendimiento(c, tnas.fciMoneyMarket, d) },
    ]
  }, [capital, dias, tnas, t])

  return (
    <Card>
      <CardHeader title={t('multidolarar.rendimientos.title')} />
      <FormRow>
        <FormGroup label={t('multidolarar.rendimientos.montoLabel')}>
          <input type="number" inputMode="decimal" min="0" value={capital} placeholder="0"
            onChange={e => setCapital(e.target.value)} />
        </FormGroup>
        <FormGroup label={t('multidolarar.rendimientos.diasLabel')}>
          <input type="number" inputMode="decimal" min="1" max="365" value={dias}
            onChange={e => setDias(e.target.value)} />
        </FormGroup>
      </FormRow>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 12 }}>
        {instrumentos.map(inst => (
          <div key={inst.key} style={{ background: 'var(--fill)', border: 0, borderRadius: 'var(--r)', padding: '14px 16px' }}>
            <div style={{ fontSize: 'var(--t-footnote)', fontWeight: 600, color: 'var(--tx)', marginBottom: 8 }}>{inst.label}</div>
            <FormGroup label={t('multidolarar.rendimientos.tnaLabel')}>
              <input type="number" inputMode="decimal" min="0" step="0.1" value={tnas[inst.key]}
                onChange={e => setTna(inst.key, e.target.value)} />
            </FormGroup>
            <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-title-2)', fontWeight: 700, color: 'var(--accent)', marginTop: 10, lineHeight: 1 }}>
              {fmtARS(inst.final)}
            </div>
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', marginTop: 4 }}>
              {t('multidolarar.rendimientos.interesNote', { interes: fmtARS(inst.interes), usd: blue ? fmtUSD(inst.final / blue) : '—' })}
            </div>
            <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', marginTop: 6, paddingTop: 6, borderTop: '.5px solid var(--brd)' }}>
              {t('multidolarar.rendimientos.teaNote', { pct: fmtPctPoints(inst.tea * 100, 1) })}
            </div>
          </div>
        ))}
      </div>

      {/* Barrido 30-nov: la explicación del cálculo y la jerga (TNA/TEA) se pliegan. */}
      <NoteFold label={t('tools.howCalc')}>
        <p>{t('multidolarar.rendimientos.glossary')}</p>
        <p>{t('multidolarar.rendimientos.explainer1')}</p>
        <p>{t('multidolarar.rendimientos.explainer2')}</p>
      </NoteFold>
    </Card>
  )
}
