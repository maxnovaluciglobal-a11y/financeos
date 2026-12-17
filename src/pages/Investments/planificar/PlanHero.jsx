// src/pages/Investments/planificar/PlanHero.jsx — la tarjeta morada de
// Planificar (rediseño de Inversiones, 17-dic-2026). Misma plantilla que
// Resumen, Portafolio y Mercado (hub/InvestHero.jsx), en versión compacta
// (pedido de Walter de la tarde del 17-dic: Planificar se alargaba mucho):
// rótulo, cifra grande y la línea de debajo (libre · efectivo). Sin torta
// (invertido / libre / efectivo ya está en Resumen) y sin botones: la
// sub-pestaña Repartir, justo debajo, trae el monto.
//  · Cifra (decisión de Walter, 17-dic-2026): "Para invertir", el efectivo en
//    el bróker de las cifras comunes (utils/investAccount.js: toInvestUsd), el
//    mismo número que Resumen. Lo libre de tu capital de referencia ya no se
//    suma: va aparte, en la línea de abajo.
//  · Sin capital: solo el efectivo, una oración que invita a fijarlo y UNA
//    acción, "Fijar tu capital" (lleva a Riesgo › Tu regla de riesgo).
import { Wallet } from 'lucide-react'
import Money from '../../../components/Money.jsx'
import InvestHero, { HeroActions } from '../hub/InvestHero.jsx'
import { uninvested } from '../oportunidades/capital.js'

/** Cifras de la tarjeta, puras. → { hasCapital, invested, free, cash, total }
 *  total = Para invertir = figures.toInvestUsd (0 sin cifras). */
export function planHeroData({ capital, invested, figures }) {
  const inv = Number(invested) > 0 ? Number(invested) : 0
  const free = uninvested(capital, inv) // null sin capital
  const cash = figures && figures.toInvestUsd > 0 ? figures.toInvestUsd : 0
  const hasCapital = free != null
  return { hasCapital, invested: inv, free: free || 0, cash, total: cash }
}

/** La línea bajo la cifra (clave + variables) o null. */
export function planHeroSub(d) {
  if (d.hasCapital) return d.cash > 0 ? { k: 'plan.hero.sub', v: { free: d.free, cash: d.cash } } : { k: 'plan.hero.subFree', v: { free: d.free } }
  return d.cash > 0 ? { k: 'plan.hero.subCash', v: { cash: d.cash } } : null
}

export default function PlanHero({ pb, fmt, t, onSetCapital, figures = null }) {
  const d = planHeroData({ capital: pb.capital, invested: pb.positions?.totals?.cost, figures })
  const sub = planHeroSub(d)
  const subTxt = sub ? t(sub.k, Object.fromEntries(Object.entries(sub.v).map(([k, v]) => [k, fmt.money(v)]))) : null
  return (
    <>
      <InvestHero id="plan-hero" label={t('plan.hero.label')}
        value={<Money>{fmt.money(d.total)}</Money>}
        sub={subTxt ? <Money>{subTxt}</Money> : null}
        sentence={d.hasCapital ? null : t('plan.hero.noCapital')} />
      {!d.hasCapital && (
        <HeroActions label={t('plan.hero.actions')}
          primary={{ label: t('plan.hero.setCapital'), icon: Wallet, onClick: onSetCapital }} />
      )}
    </>
  )
}
