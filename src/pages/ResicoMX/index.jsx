// src/pages/ResicoMX/index.jsx
// Planificador RESICO — México. Sustituye a Afore voluntario como tarjeta
// protagonista para MX (Afore voluntario solo lo usa 7.9% de los mexicanos;
// RESICO lo usa cada freelancer, arrendador y profesionista independiente
// que declara). Solo visible si settings.country === 'MX'.

import NoteFold from '../../components/ui/NoteFold.jsx'
import { useState, useMemo, useEffect } from 'react'
import SignalIcon, { InlineIcon } from '../../components/icons/SignalIcon.jsx'
import { useApp } from '../../context/AppContext.jsx'
import { useT } from '../../i18n/useT.js'
import { Card, CardHeader, FormRow, FormGroup, Alert, PageHeader } from '../../components/ui/index.jsx'
import ProGate from '../../components/ui/ProGate.jsx'
import { calcResico, TRAMOS_RESICO, TOPE_ANUAL_RESICO, RETENCION_PERSONA_MORAL } from '../../utils/resicoMX.js'
import { fmtFixed, currentMonth, fmtPctPoints } from '../../utils/index.js'
import { CountryToolsStringsGate } from '../../i18n/countryTools/index.js'
import { prefillRecords } from '../../utils/toolPrefill.js'

const fmtMXN = (n) => fmtFixed(n, 'es-MX')

// RESICO personas físicas cubre actividad empresarial, profesional y
// arrendamiento (Art. 113-E LISR). El sueldo de nómina tributa por sueldos y
// salarios, y las ventas de activos / rendimientos de inversión van por su
// propio régimen — ninguno de los tres entra en esta base.
const CATEGORIAS_RESICO = ['Freelance', 'Negocio propio', 'Arriendo', 'Honorarios', 'Consultoría']

const esIngresoResico = (r) =>
  CATEGORIAS_RESICO.some(c => (r?.category || '').toLowerCase().includes(c.toLowerCase()))

// Textos fuera del diccionario principal (i18n/countryTools): se cargan con esta pantalla.
export default function ResicoMX(props) {
  return <CountryToolsStringsGate><ResicoMXScreen {...props} /></CountryToolsStringsGate>
}

function ResicoMXScreen() {
  const { settings, incomes } = useApp()
  const { t } = useT()
  const country = (settings.country || 'CL').toUpperCase()

  const activeMonth = settings.activeMonth || currentMonth()
  const activeYear = activeMonth.slice(0, 4)

  // Ingreso facturable del mes activo — solo categorías que tributan por RESICO.
  // Solo ingresos en MXN: con otra moneda no se precarga ni se acumula contra
  // el tope (utils/toolPrefill.js).
  const ownIncomes = useMemo(() => prefillRecords(incomes, settings, 'MXN'), [incomes, settings])
  const ingresoEstimado = useMemo(() => Math.round(ownIncomes
    .filter(r => String(r?.date || '').startsWith(activeMonth) && esIngresoResico(r))
    .reduce((s, r) => s + (Number(r.amount) || 0), 0)), [ownIncomes, activeMonth])

  // Ingresos RESICO acumulados del ejercicio en curso — esta es la base real
  // contra la que el SAT mide el tope de $3.5M, no una proyección de un mes.
  const ingresoAcumuladoAnual = useMemo(() => Math.round(ownIncomes
    .filter(r => String(r?.date || '').startsWith(activeYear) && esIngresoResico(r))
    .reduce((s, r) => s + (Number(r.amount) || 0), 0)), [ownIncomes, activeYear])

  const [ingreso, setIngreso] = useState('')
  // Marca si el usuario editó el ingreso a mano (para no pisarlo con el auto-relleno).
  const [ingresoTouched, setIngresoTouched] = useState(false)
  const [personaMoral, setPersonaMoral] = useState(false)

  // Auto-rellenar desde los ingresos cargados. Va en un efecto y no en el
  // inicializador de useState porque `incomes` se hidrata async desde IndexedDB:
  // en el primer render todavía está vacío y el inicializador solo corre una vez.
  useEffect(() => {
    if (!ingresoTouched && ingresoEstimado > 0) setIngreso(String(ingresoEstimado))
  }, [ingresoEstimado, ingresoTouched])

  const result = useMemo(
    () => calcResico(ingreso, {
      facturaAPersonaMoral: personaMoral,
      ingresoAcumuladoAnual,
    }),
    [ingreso, personaMoral, ingresoAcumuladoAnual]
  )

  if (country !== 'MX') {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--th)', fontFamily: 'var(--sans)', fontSize: 'var(--t-subhead)' }}>
        {t('resicomx.onlyMX')}
      </div>
    )
  }

  const haySaldoAFavor = result && result.saldoAFavor > 0

  return (
    <ProGate feature={t('resicomx.proFeature')}>
      <div className="stack">
        <PageHeader title={t('resicomx.title')} sub={t('resicomx.sub')} />

        <Alert type="info">
          {t('resicomx.disclaimer')}
        </Alert>

        <Card>
          <CardHeader title={t('resicomx.income.title')} right={<span style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)' }}>{activeMonth}</span>} />
          <FormRow>
            <FormGroup label={t('resicomx.income.label')}>
              <input type="number" inputMode="decimal" min="0" value={ingreso} placeholder="0"
                onChange={e => { setIngresoTouched(true); setIngreso(e.target.value) }} />
            </FormGroup>
          </FormRow>

          {ingresoEstimado > 0 && (
            <div style={{ marginTop: 2, marginBottom: 10, fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', lineHeight: 1.5 }}>
              {!ingresoTouched
                ? <>✓ {t('resicomx.income.autoNote')}</>
                : <>{t('resicomx.income.suggestedNote', { v: fmtMXN(ingresoEstimado) })} <button type="button" style={{ color: 'var(--grn)', cursor: 'pointer', textDecoration: 'underline', background: 'none', border: 0, padding: 0, font: 'inherit' }} onClick={() => { setIngresoTouched(false); setIngreso(String(ingresoEstimado)) }}>{t('resicomx.income.useAuto')}</button></>}
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', padding: '10px 12px', background: 'var(--fill)', border: 0, borderRadius: 8 }}>
            <input type="checkbox" checked={personaMoral} onChange={e => setPersonaMoral(e.target.checked)}
              style={{ width: 16, height: 16, flexShrink: 0, marginTop: 1 }} />
            <span style={{ fontSize: 'var(--t-footnote)', color: 'var(--tx)', lineHeight: 1.5 }}>
              {t('resicomx.personaMoral.label')}
            </span>
          </label>
          <NoteFold label={t('resicomx.personaMoral.fold')}>
            <p>{t('resicomx.personaMoral.hint', { pct: fmtPctPoints(RETENCION_PERSONA_MORAL * 100, 2) })}</p>
          </NoteFold>
        </Card>

        {result && (
          <Card>
            <CardHeader title={t('resicomx.result.title')} />
            <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 4}}>
                {haySaldoAFavor ? t('resicomx.result.saldoFavor') : t('resicomx.result.aPagarSAT')}
              </div>
              <div style={{ fontFamily: 'var(--num)', fontSize: 'var(--t-large-title)', fontWeight: 700, color: haySaldoAFavor ? 'var(--pos)' : 'var(--accent)', lineHeight: 1 }}>
                {fmtMXN(haySaldoAFavor ? result.saldoAFavor : result.aPagar)}
              </div>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginTop: 6 }}>
                {t('resicomx.result.tasaSub', { pct: fmtPctPoints(result.tasa * 100, 2), neto: fmtMXN(result.neto) })}
              </div>
            </div>

            {/* Desglose: causado − retención = a pagar / saldo a favor */}
            <div style={{ border: 0, borderRadius: 8, overflow: 'hidden', marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', fontSize: 'var(--t-footnote)' }}>
                <span style={{ color: 'var(--th)' }}>{t('resicomx.result.causado')}</span>
                <span style={{ fontFamily: 'var(--num)', color: 'var(--tx)', fontWeight: 600 }}>{fmtMXN(result.isrCausado)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', fontSize: 'var(--t-footnote)', borderTop: '.5px solid var(--brd)' }}>
                <span style={{ color: 'var(--th)' }}>
                  {t('resicomx.result.retencionLabel', { pct: fmtPctPoints(RETENCION_PERSONA_MORAL * 100, 2) })}
                </span>
                <span style={{ fontFamily: 'var(--num)', color: result.retencion > 0 ? 'var(--tx)' : 'var(--th)', fontWeight: 600 }}>
                  {result.retencion > 0 ? `− ${fmtMXN(result.retencion)}` : '—'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', fontSize: 'var(--t-footnote)', borderTop: '.5px solid var(--brd)', background: haySaldoAFavor ? 'var(--pos-bg)' : 'var(--sur2)' }}>
                <span style={{ color: haySaldoAFavor ? 'var(--pos)' : 'var(--tx)', fontWeight: 600 }}>
                  {haySaldoAFavor ? t('resicomx.result.saldoFavor') : t('resicomx.result.aPagarShort')}
                </span>
                <span style={{ fontFamily: 'var(--num)', color: haySaldoAFavor ? 'var(--pos)' : 'var(--tx)', fontWeight: 700 }}>
                  {fmtMXN(haySaldoAFavor ? result.saldoAFavor : result.aPagar)}
                </span>
              </div>
            </div>

            {result.conRetencion && (
              <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', lineHeight: 1.6, marginBottom: 14 }}>
                {haySaldoAFavor
                  ? t('resicomx.result.saldoFavorNote', { tasa: fmtPctPoints(result.tasa * 100, 2), ret: fmtPctPoints(RETENCION_PERSONA_MORAL * 100, 2) })
                  : t('resicomx.result.aPagarNote', { v: fmtMXN(result.retencion) })}
              </div>
            )}

            {result.siguienteTasa && result.margenEnTramo < result.ingreso * 0.15 && (
              <div style={{ background: 'var(--warn-bg)', border: 0, borderRadius: 8, padding: '10px 14px', fontSize: 'var(--t-footnote)', color: 'var(--warn)', marginBottom: 14, lineHeight: 1.6 }}>
                <InlineIcon kind="alert" size={13} />{t('resicomx.result.warnTramo', { v: fmtMXN(result.margenEnTramo), pct: fmtPctPoints(result.siguienteTasa * 100, 2) })}
              </div>
            )}

            {result.superaTope && (
              <div style={{ background: 'var(--red-bg)', border: 0, borderRadius: 8, padding: '10px 14px', fontSize: 'var(--t-footnote)', color: 'var(--red)', marginBottom: 14, lineHeight: 1.6 }}>
                {result.topeEsProyeccion
                  ? <><InlineIcon kind="alert" size={13} />{t('resicomx.result.projWarn', { v: fmtMXN(result.ingresoAnualProyectado), tope: fmtMXN(TOPE_ANUAL_RESICO) })}</>
                  : <><InlineIcon kind="alert" size={13} />{t('resicomx.result.overTopeWarn', { year: activeYear, v: fmtMXN(result.baseTope), tope: fmtMXN(TOPE_ANUAL_RESICO) })}</>}
              </div>
            )}

            {!result.superaTope && !result.topeEsProyeccion && (
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', color: 'var(--th)', marginBottom: 14, lineHeight: 1.6 }}>
                {t('resicomx.result.acumuladoNote', { year: activeYear, v: fmtMXN(result.baseTope), tope: fmtMXN(TOPE_ANUAL_RESICO), pct: fmtPctPoints(Math.round((result.baseTope / TOPE_ANUAL_RESICO) * 100)) })}
              </div>
            )}

            <div style={{ marginTop: 4, borderTop: '.5px solid var(--brd)', paddingTop: 12 }}>
              <div style={{ fontSize: 'var(--t-footnote)', fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--th)', marginBottom: 8 }}>
                {t('resicomx.tramos.title')}
              </div>
              {TRAMOS_RESICO.map((tr, i) => {
                const desde = i === 0 ? 0 : TRAMOS_RESICO[i - 1].hasta
                const activo = i === result.tramoIdx
                const esUltimo = i === TRAMOS_RESICO.length - 1
                // Caso límite: el ingreso ya excede la tabla. El tramo se marca
                // activo por fallback, pero el rango impreso mentiría.
                const rangoFueraDeTabla = activo && esUltimo && result.fueraDeTabla
                return (
                  <div key={i} style={{
                    display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-subhead)', padding: '6px 8px', marginBottom: 2,
                    borderRadius: 6, background: activo ? 'var(--grn-tint)' : 'transparent',
                    color: activo ? 'var(--grn)' : 'var(--tx)', fontWeight: activo ? 600 : 400,
                  }}>
                    <span>
                      {rangoFueraDeTabla
                        ? t('resicomx.tramos.fuera', { v: fmtMXN(tr.hasta) })
                        : <>{fmtMXN(desde)} — {fmtMXN(tr.hasta)}</>}
                    </span>
                    <span style={{ fontFamily: 'var(--sans)' }}>{(tr.tasa * 100).toFixed(2)}%</span>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
      </div>
    </ProGate>
  )
}
