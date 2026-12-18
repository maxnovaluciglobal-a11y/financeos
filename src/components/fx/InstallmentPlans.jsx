// src/components/fx/InstallmentPlans.jsx — "Compras en cuotas" en Deudas
// (benchmark Finanzas P14, Fase 2, 2.3): cada compra con cuotas por pagar,
// cuántas quedan, cuánto falta y la próxima. Cada cuota ya es un gasto de su
// mes (utils/installments.js), así que esto solo resume. Se carga con lazy().
import { useMemo } from 'react'
import { Card, CardHeader } from '../ui/index.jsx'
import Money, { useMoney } from '../Money.jsx'
import { useT } from '../../i18n/useT.js'
import { fmtMoney, fmtDayMonth, localDateStr } from '../../utils/index.js'
import { openPlans, plansLeftTotal } from '../../utils/installments.js'
import { withFxStrings } from '../../i18n/fxcuotas/index.js'
import s from './fx.module.css'

function InstallmentPlans({ expenses, sym }) {
  const { t } = useT()
  const { m } = useMoney()
  const today = localDateStr()
  const plans = useMemo(() => openPlans(expenses, today), [expenses, today])
  if (!plans.length) return null
  return (
    <Card data-tour="debt-cuotas">
      <CardHeader title={t('cuotas.plans.title')} />
      <p className={s.sub}>{t('cuotas.plans.sub')}</p>
      {plans.length > 1 && (
        <p className={s.planTotal}><span>{t('cuotas.plans.total')}</span><strong className="num"><Money>{fmtMoney(plansLeftTotal(plans), sym)}</Money></strong></p>
      )}
      <ul className={s.plans}>
        {plans.map(p => (
          <li key={p.plan}>
            <div className={s.planTop}>
              <h3 className={s.planName}>{p.name}</h3>
              {p.freeKnown && <span className={s.tag}>{t(p.free ? 'cuotas.detail.free' : 'cuotas.detail.interest')}</span>}
            </div>
            <p className={`num ${s.planLine}`}>
              {t(p.leftCount === 1 ? 'cuotas.plans.left.one' : 'cuotas.plans.left.many', { n: p.leftCount, of: p.of, amount: m(fmtMoney(p.leftAmount, sym)) })}
            </p>
            <p className={`num ${s.planLine}`}>
              {t('cuotas.plans.next', { date: fmtDayMonth(p.next.date), amount: m(fmtMoney(p.next.amount, sym)) })}
              {' · '}{t('cuotas.label', { n: p.next.inst.n, of: p.of })}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default withFxStrings(InstallmentPlans, null)
