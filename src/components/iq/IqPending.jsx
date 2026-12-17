// C-26 (18-dic-2026): mientras no hay 1 ingreso y 3 gastos, el IQ Score no
// muestra número ni estado. Bloque común para Señales y la tarjeta del IQ.
import { useT } from '../../i18n/useT.js'
import { iqNextStep } from '../../utils/iqReady.js'

export default function IqPending({ incomes, expenses, align = 'start' }) {
  const t = useT()
  const step = iqNextStep({ incomes, expenses })
  return (
    <div data-testid="iq-pending" style={{ textAlign: align, fontFamily: 'var(--sans)' }}>
      <div style={{ fontSize: 'var(--t-headline)', fontWeight: 600, color: 'var(--tx)' }}>{t('iq.pending.title')}</div>
      <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--th)', marginTop: 4 }}>{t('iq.pending.rule')}</div>
      {step && <div style={{ fontSize: 'var(--t-footnote)', color: 'var(--tx)', marginTop: 4 }}>{t(step.key, step.vars)}</div>}
    </div>
  )
}
