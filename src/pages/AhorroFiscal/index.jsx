// src/pages/AhorroFiscal/index.jsx
// Motor 2 — Ahorro fiscal por aporte previsional. Gated por país (MX/CO/US/ES).
// Config-driven: toda particularidad vive en src/config/aporte/{pais}.js

import { useState, useMemo } from 'react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { Card, CardHeader, FormRow, FormGroup, ProgressBar, Alert, PageHeader } from '../../components/ui/index.jsx'
import ProGate from '../../components/ui/ProGate.jsx'
import { getAporteConfig, calcAporte } from '../../utils/aporteEngine.js'
import { fmtFixed, currentMonth, fmtPctPoints } from '../../utils/index.js'
import { annualIncomeEstimate } from '../../utils/annualIncome.js'
import { prefillRecords } from '../../utils/toolPrefill.js'
import {
  compararRothTraditional, calcHSA, tasaMarginalDesdeBruto,
  limite401k, limiteIRA, limiteHSA, LIMITES_2026,
} from '../../utils/taxCalcUS.js'
import SheetSelect from '../../components/ui/SheetSelect.jsx'
import { CountryToolsStringsGate } from '../../i18n/countryTools/index.js'
import NoteFold from '../../components/ui/NoteFold.jsx'
import { capMessage } from './capMessage.js'

// Textos fuera del diccionario principal (i18n/countryTools): se cargan con esta pantalla.
export default function AhorroFiscal(props) {
  return <CountryToolsStringsGate><AhorroFiscalScreen {...props} /></CountryToolsStringsGate>
}

function AhorroFiscalScreen() {
  const { settings, incomes } = useApp()
  const { t } = useT()
  const country = (settings.country || 'CL').toUpperCase()
  const config = getAporteConfig(country)
  const activeMonth = settings.activeMonth || currentMonth()
  const year = activeMonth.slice(0, 4)

  // Reglas de hooks: TODOS los hooks van antes de cualquier return condicional.
  // Si settings.country cambia con el componente montado, un hook después del
  // return hace que React renderice menos hooks de los esperados y la pantalla
  // queda en blanco. Referencia de estructura correcta: pages/Steuer/index.jsx.
  // QA pre-tiendas I9: el ingreso ANUAL estimado (promedio de los meses con
  // datos de los últimos 12, × 12), no la suma de lo que va del año.
  // Solo con ingresos en la moneda de la herramienta (config.moneda): con otra
  // moneda el campo arranca vacío (utils/toolPrefill.js).
  const est = useMemo(
    () => annualIncomeEstimate(prefillRecords(incomes, settings, config?.moneda), activeMonth),
    [incomes, settings, config?.moneda, activeMonth]
  )
  const ingresoEstimado = est.amount

  const [ingreso, setIngreso] = useState(ingresoEstimado || '')
  const [aporte, setAporte] = useState('')
  const [edad, setEdad] = useState('')
  // Toggle opcional declarado por el config del país (config.toggle). Los países
  // que no lo declaran no renderizan nada y su cálculo no cambia.
  const [toggleOn, setToggleOn] = useState(false)
  // Campos numéricos extra declarados por el config del país (config.campos, hoy solo CO:
  // aportes obligatorios y otras deducciones para el límite global del Art. 336 ET).
  // Vacío = undefined, para que el config use su estimación.
  const [extras, setExtras] = useState({})

  const result = useMemo(
    () => calcAporte(config, {
      ingresoAnual: Number(ingreso) || 0,
      aporteAnual: Number(aporte) || 0,
      edad: Number(edad) || 0,
      ...(config?.toggle ? { [config.toggle.key]: toggleOn } : {}),
      ...Object.fromEntries((config?.campos || [])
        .filter(c => extras[c.key] !== undefined && extras[c.key] !== '')
        .map(c => [c.key, Number(extras[c.key]) || 0])),
    }),
    [config, ingreso, aporte, edad, toggleOn, extras]
  )

  if (!config) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--th)', fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)' }}>
        {t('ahorroFiscal.notAvailable')}
      </div>
    )
  }

  const sym = config.sym
  const locale = { MX: 'es-MX', CO: 'es-CO', US: 'en-US', ES: 'es-ES' }[config.pais] || 'es'
  const esUS = config.pais === 'US'

  const fmt = (n) => fmtFixed(n, locale, sym)
  // Texto del config del país: clave i18n si la declara (EE. UU.), si no el
  // literal (MX/CO/ES, herramientas en español de su país).
  const vars = Object.fromEntries(Object.entries(config.i18nVars || {}).map(([k, v]) => [k, fmt(v)]))
  const tx = (field, fallback) => (config.i18n?.[field] ? t(config.i18n[field], vars) : (fallback ?? config[field]))

  return (
    <ProGate feature={t('ahorroFiscal.proGateFeature')}>
      <div className="stack">
        <PageHeader title={tx('titulo')} sub={tx('subtitulo')} />

        <Alert type="info">
          {tx('disclaimer')} <strong>{t('ahorroFiscal.figures', { year: config.vigencia, source: config.fuente })}</strong>
        </Alert>

        <Card>
          <CardHeader title={t('ahorroFiscal.card.yourYearData')} right={<span style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)' }}>{year}</span>} />
          <FormRow>
            <FormGroup label={tx('ingresoLabel')}>
              <input type="number" inputMode="decimal" min="0" value={ingreso} placeholder="0" onChange={e => setIngreso(e.target.value)} />
              {est.months > 0 && String(ingreso) === String(ingresoEstimado) && (
                <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 4, lineHeight: 1.5 }}>
                  {t(est.months >= 12 ? 'ahorroFiscal.incomeEstimate12' : 'ahorroFiscal.incomeEstimate', { n: est.months })}
                </div>
              )}
            </FormGroup>
            <FormGroup label={tx('aporteLabel')}>
              <input type="number" inputMode="decimal" min="0" value={aporte} placeholder="0" onChange={e => setAporte(e.target.value)} />
            </FormGroup>
          </FormRow>
          {config.campos?.length > 0 && (
            <FormRow>
              {config.campos.map(c => (
                <FormGroup key={c.key} label={c.label}>
                  <input type="number" inputMode="decimal" min="0" value={extras[c.key] ?? ''} placeholder="0"
                    aria-describedby={c.hint ? `af-hint-${c.key}` : undefined}
                    onChange={e => setExtras(prev => ({ ...prev, [c.key]: e.target.value }))} />
                  {c.hint && (
                    <div id={`af-hint-${c.key}`} style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 4, lineHeight: 1.5 }}>
                      {c.hint}
                    </div>
                  )}
                </FormGroup>
              ))}
            </FormRow>
          )}
          {esUS && (
            <FormRow>
              <FormGroup label={t('ahorroFiscal.usAgeLabel')}>
                <input type="number" inputMode="decimal" min="0" max="100" value={edad} placeholder={t('ahorroFiscal.usAgePh')} onChange={e => setEdad(e.target.value)} />
              </FormGroup>
            </FormRow>
          )}
          {config.toggle && (
            <div style={{ marginTop: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--t-subhead)', color: 'var(--tx)', cursor: 'pointer' }}>
                <input type="checkbox" checked={toggleOn} onChange={e => setToggleOn(e.target.checked)} style={{ width: 16, height: 16, flexShrink: 0 }} />
                {config.toggle.label}
              </label>
              {config.toggle.hint && (
                <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 4, paddingLeft: 24 }}>
                  {config.toggle.hint}
                </div>
              )}
            </div>
          )}
          {/* Barrido 30-nov: la explicación de los límites y la jerga (AFC, UVT) se pliegan. */}
          <NoteFold label={t('tools.limits')}>
            <p>{tx('resumenTope')}</p>
            {config.glosario && <p>{config.glosario}</p>}
          </NoteFold>
          {esUS && <LimitesUSA edad={edad} fmt={fmt} t={t} />}
        </Card>

        {result && (
          <Card>
            <CardHeader title={t('ahorroFiscal.card.estimatedSavings')} />
            <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
              <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-large-title)', fontWeight: 700, color: 'var(--accent)', lineHeight: 1 }}>
                {fmt(result.ahorro)}
              </div>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 6 }}>
                {t('ahorroFiscal.marginal', { pct: fmtPctPoints(Math.round(result.marginal * 100)) })}
              </div>
            </div>
            <NoteFold label={t('tools.howCalc')}>
              <p>{tx('resumen', result.resumen)}</p>
            </NoteFold>

            {esUS && result.gravable != null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-footnote)', color: 'var(--tm)', marginBottom: 12 }}>
                <span>{t('ahorroFiscal.taxableIncomeLabel')}</span>
                <span style={{ fontFamily: 'var(--sans)' }}>{fmt(result.gravable)}</span>
              </div>
            )}

            <div style={{ marginBottom: 6, display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)' }}>
              <span>{t('ahorroFiscal.capUsageDeductible')}</span>
              <span>{Math.round(result.topePct)}%</span>
            </div>
            <ProgressBar value={result.topePct} max={100} color={result.topePct >= 100 ? 'green' : 'amber'} height={6} label={t('ahorroFiscal.capUsageDeductible')} />
            {result.faltaParaTope > 0 ? (() => {
              const msg = capMessage(result)
              const vars = msg.vars ? Object.fromEntries(Object.entries(msg.vars).map(([k, v]) => [k, fmt(v)])) : undefined
              return (
                <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', marginTop: 10, lineHeight: 1.5 }}>
                  {t(msg.key, vars)}
                </div>
              )
            })() : (
              <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--accent)', marginTop: 10, fontWeight: 600 }}>
                {t('ahorroFiscal.capReached')}
              </div>
            )}

            <div style={{ marginTop: 16, borderTop: '.5px solid var(--brd)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-subhead)', color: 'var(--tx)' }}>
              <span>{t('ahorroFiscal.deductibleAmountApplied')}</span>
              <span style={{ fontFamily: 'var(--num)', fontWeight: 600 }}>{fmt(result.deducible)}</span>
            </div>
            {result.nota && (
              <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', marginTop: 8, lineHeight: 1.5 }}>
                {result.nota}
              </div>
            )}
          </Card>
        )}

        {esUS && <RothHSACard fmt={fmt} ingresoAnual={ingreso} edad={edad} t={t} />}
      </div>
    </ProGate>
  )
}

// Topes 2026 con catch-up aplicado según la edad declarada.
function LimitesUSA({ edad, fmt, t }) {
  const k = limite401k(edad)
  const ira = limiteIRA(edad)
  const e = Number(edad) || 0
  if (!e) return null
  const filas = [
    ['401(k) elective deferral', k],
    ['IRA', ira],
  ]
  return (
    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '.5px solid var(--brd)', display: 'flex', flexDirection: 'column', gap: 5 }}>
      {filas.map(([label, l]) => (
        <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-footnote)', color: 'var(--tx)' }}>
          <span>{label} {l.catchUp > 0 ? <span style={{ color: 'var(--accent)' }}>+ catch-up</span> : null}</span>
          <span style={{ fontFamily: 'var(--sans)' }}>
            {fmt(l.total)}{l.catchUp > 0 ? ` (${fmt(l.base)} + ${fmt(l.catchUp)})` : ''}
          </span>
        </div>
      ))}
      {e >= 60 && e <= 63 && (
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', fontFamily: 'var(--sans)', lineHeight: 1.5 }}>
          {t('ahorroFiscal.limitsSuperCatchUp', { a: fmt(LIMITES_2026.catchUp401kSuper6063), b: fmt(LIMITES_2026.catchUp401k50) })}
        </div>
      )}
    </div>
  )
}

// Roth vs Traditional + HSA — solo USA. El 401(k) de arriba responde "cuánto
// deduzco", esto responde las dos preguntas que de verdad generan duda:
// ¿Roth o Traditional? y ¿vale la pena maximizar el HSA?
function RothHSACard({ fmt, ingresoAnual, edad, t }) {
  // Los tramos van sobre taxable income, no sobre el bruto: hay que restar la
  // standard deduction antes de leer la tasa marginal.
  const [tasaHoy, setTasaHoy] = useState(() => Math.round(tasaMarginalDesdeBruto(Number(ingresoAnual) || 80000, 'single') * 100))
  const [tasaRetiro, setTasaRetiro] = useState('12')
  const [aporte, setAporte] = useState('7500')
  const [anios, setAnios] = useState('25')
  const [retorno, setRetorno] = useState('7')

  const [coverage, setCoverage] = useState('self')
  const [aporteHsa, setAporteHsa] = useState('')

  const rothVsTrad = useMemo(() => compararRothTraditional({
    aporte: Number(aporte) || 0,
    tasaHoy: (Number(tasaHoy) || 0) / 100,
    tasaRetiro: (Number(tasaRetiro) || 0) / 100,
    anios: Number(anios) || 0,
    retornoAnual: Number(retorno) || 0,
  }), [aporte, tasaHoy, tasaRetiro, anios, retorno])

  const hsa = useMemo(() => calcHSA({
    coverage, aporteAnual: aporteHsa, tasaMarginalHoy: (Number(tasaHoy) || 0) / 100,
    anios: Number(anios) || 0, retornoAnual: Number(retorno) || 0, edad: Number(edad) || 0,
  }), [coverage, aporteHsa, tasaHoy, anios, retorno, edad])

  const topeHsa = limiteHSA(coverage, edad)

  return (
    <>
      <Card>
        <CardHeader title={t('ahorroFiscal.card.rothVsTraditional')} />
        <FormRow>
          <FormGroup label={t('ahorroFiscal.form.annualContribUSD')}>
            <input type="number" inputMode="decimal" min="0" value={aporte} onChange={e => setAporte(e.target.value)} />
          </FormGroup>
          <FormGroup label={t('ahorroFiscal.form.yearsToRetirement')}>
            <input type="number" inputMode="decimal" min="0" value={anios} onChange={e => setAnios(e.target.value)} />
          </FormGroup>
        </FormRow>
        <FormRow>
          <FormGroup label={t('ahorroFiscal.form.marginalRateToday')}>
            <input type="number" inputMode="decimal" min="0" value={tasaHoy} onChange={e => setTasaHoy(e.target.value)} />
          </FormGroup>
          <FormGroup label={t('ahorroFiscal.form.marginalRateRetirement')}>
            <input type="number" inputMode="decimal" min="0" value={tasaRetiro} onChange={e => setTasaRetiro(e.target.value)} />
          </FormGroup>
        </FormRow>
        <FormRow>
          <FormGroup label={t('ahorroFiscal.form.assumedReturn')}>
            <input type="number" inputMode="decimal" min="0" step="0.5" value={retorno} onChange={e => setRetorno(e.target.value)} />
          </FormGroup>
        </FormRow>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
          <div style={{ background: rothVsTrad.convieneTraditional ? 'var(--grn-tint)' : 'var(--sur2)', border: rothVsTrad.convieneTraditional ? '.5px solid color-mix(in srgb, var(--grn) 35%, transparent)' : '.5px solid var(--brd)', borderRadius: 'var(--r)', padding: '12px 14px' }}>
            <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 4 }}>{t('ahorroFiscal.traditionalNetTotal')}</div>
            <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-headline)', fontWeight: 700, color: rothVsTrad.convieneTraditional ? 'var(--grn)' : 'var(--tx)' }}>{fmt(rothVsTrad.traditionalTotal)}</div>
            <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 6, lineHeight: 1.5 }}>
              {t('ahorroFiscal.traditionalBreakdown', { acct: fmt(rothVsTrad.traditionalNeto), ded: fmt(rothVsTrad.ahorroInvertido) })}
            </div>
          </div>
          <div style={{ background: !rothVsTrad.convieneTraditional ? 'var(--grn-tint)' : 'var(--sur2)', border: !rothVsTrad.convieneTraditional ? '.5px solid color-mix(in srgb, var(--grn) 35%, transparent)' : '.5px solid var(--brd)', borderRadius: 'var(--r)', padding: '12px 14px' }}>
            <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 4 }}>{t('ahorroFiscal.rothFutureValue')}</div>
            <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-headline)', fontWeight: 700, color: !rothVsTrad.convieneTraditional ? 'var(--grn)' : 'var(--tx)' }}>{fmt(rothVsTrad.rothFinal)}</div>
            <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 6, lineHeight: 1.5 }}>
              {t('ahorroFiscal.rothTaxFree')}
            </div>
          </div>
        </div>
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', marginTop: 10, lineHeight: 1.5 }}>
          {t(rothVsTrad.convieneTraditional ? 'ahorroFiscal.traditionalWins' : 'ahorroFiscal.rothWins', { diff: fmt(rothVsTrad.diferencia) })}
        </div>
        {/* Barrido 30-nov: el método de la comparación se pliega (mismo texto). */}
        <NoteFold label={t('tools.howCalc')}>
          <p>{t('ahorroFiscal.rothVsTradIntro')}</p>
          <p>{t('ahorroFiscal.assumesReinvest', { amt: fmt(rothVsTrad.ahorroFiscalHoy) })}</p>
        </NoteFold>
      </Card>

      <Card>
        <CardHeader title={t('ahorroFiscal.card.hsa')} />
        <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.6, marginBottom: 14 }}>
          {t('ahorroFiscal.hsaIntro', { self: fmt(LIMITES_2026.hsaSelfOnly), family: fmt(LIMITES_2026.hsaFamily) })}
          {topeHsa.catchUp > 0
            ? t('ahorroFiscal.hsaCatchUpApplied', { amt: fmt(topeHsa.catchUp), total: fmt(topeHsa.total) })
            : t('ahorroFiscal.hsaCatchUpHint', { amt: fmt(LIMITES_2026.hsaCatchUp55) })}
        </div>
        <FormRow>
          <FormGroup label={t('ahorroFiscal.form.coverage')}>
            <SheetSelect value={coverage} onChange={e => setCoverage(e.target.value)}>
              <option value="self">{t('ahorroFiscal.coverage.self')}</option>
              <option value="family">{t('ahorroFiscal.coverage.family')}</option>
            </SheetSelect>
          </FormGroup>
          <FormGroup label={t('ahorroFiscal.form.plannedAnnualContribUSD')}>
            <input type="number" inputMode="decimal" min="0" value={aporteHsa} placeholder="0" onChange={e => setAporteHsa(e.target.value)} />
          </FormGroup>
        </FormRow>

        <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
          <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-title)', fontWeight: 700, color: 'var(--accent)', lineHeight: 1 }}>{fmt(hsa.ahorroFiscalHoy)}</div>
          <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 6, lineHeight: 1.6 }}>
            {t('ahorroFiscal.hsaSavingsSub', { contrib: fmt(hsa.aporte), years: anios, fv: fmt(hsa.valorFuturo), total: fmt(hsa.totalAportado) })}
          </div>
        </div>
        {hsa.faltaParaTope > 0 ? (
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tm)', lineHeight: 1.5 }}>
            {t('ahorroFiscal.hsaCanContributeMore', { amt: fmt(hsa.faltaParaTope), limit: fmt(hsa.limite) })}
          </div>
        ) : (
          <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--accent)', fontWeight: 600 }}>{t('ahorroFiscal.hsaLimitReached', { type: coverage === 'family' ? t('ahorroFiscal.coverageTypeFamily') : t('ahorroFiscal.coverageTypeSelf') })}</div>
        )}
      </Card>
    </>
  )
}
