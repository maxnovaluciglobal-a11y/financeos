// src/pages/Investments/planificar/PlanHero.jsx — la tarjeta morada de
// Planificar (rediseño de Inversiones, 17-dic-2026). Misma plantilla que
// Resumen, Portafolio y Mercado (hub/InvestHero.jsx): rótulo, cifra grande,
// una oración en palabras simples y un gráfico chico; debajo, UNA acción
// principal lima ("Repartir un monto") y una secundaria callada.
//  · Cifra: lo libre de tu capital (capital − costo invertido, como Aportes y
//    Resumen con oportunidades/capital.uninvested) + el efectivo del libro.
//    Sin capital: solo el efectivo, y la oración invita a fijar el capital.
//  · Oración: la misma cuenta que Resumen › "Tu plan de compras hoy"
//    (reglas/rules.summarizeRules, con la regla guardada de readRule y las
//    lecturas de reglas/readingSource vía useReadings). Nada se recalcula aquí.
//  · Gráfico: torta (Donut, variante hero) invertido / libre / efectivo.
import { useMemo } from 'react'
import { Calculator as CalcIcon, Split } from 'lucide-react'
import Donut from '../../../components/charts/Donut.jsx'
import Money from '../../../components/Money.jsx'
import InvestHero, { HeroActions } from '../hub/InvestHero.jsx'
import { uninvested } from '../oportunidades/capital.js'
import { useReadings } from '../oportunidades/useReadings.js'
import { summarizeRules } from '../reglas/rules.js'
import { readRule } from '../reglas/rulePrefs.js'

/** Cifras de la tarjeta, puras. → { hasCapital, invested, free, cash, total } */
export function planHeroData({ capital, invested, ledger }) {
  const inv = Number(invested) > 0 ? Number(invested) : 0
  const free = uninvested(capital, inv) // null sin capital
  const cash = ledger?.usesCash && ledger.cash > 0 ? ledger.cash : 0
  const hasCapital = free != null
  return { hasCapital, invested: inv, free: free || 0, cash, total: (free || 0) + cash }
}

/** Activos que tienes, sin repetir, como los lee Resumen (Hoy.jsx › oppItems). */
export function planItems(holdings) {
  const out = []
  for (const h of holdings || []) if (h?.t && !out.some(x => x.t === h.t)) out.push({ t: h.t, type: h.type })
  return out
}

/**
 * La oración: misma clave de conteo que "Tu plan de compras hoy". readings:
 * { t: lectura | null } (sin clave = cargando). → { k, v } | null
 */
export function planSentence({ hasCapital, items, readings, rule }) {
  if (!hasCapital) return { k: 'plan.hero.noCapital', v: {} }
  const list = (items || []).map(it => ({ t: it.t, crypto: it.type === 'Crypto', reading: readings && it.t in readings ? readings[it.t] : undefined, rows: undefined }))
  const sum = summarizeRules(list, rule)
  if (!sum.read || !sum.total) return null
  return { k: sum.met === 1 ? 'plan.hero.countOne' : 'plan.hero.countMany', v: { n: sum.met, m: sum.total } }
}

export default function PlanHero({ pb, fmt, t, demo = false, onSplit, onCalc }) {
  const d = planHeroData({ capital: pb.capital, invested: pb.positions?.totals?.cost, ledger: pb.ledger })
  const items = useMemo(() => planItems(pb.holdings), [pb.holdings])
  const rd = useReadings({ demo, items })
  const rule = useMemo(() => readRule(), [])
  const sentence = planSentence({ hasCapital: d.hasCapital, items, readings: rd.readings, rule })

  const sub = d.hasCapital
    ? (d.cash > 0 ? t('plan.hero.sub', { free: fmt.money(d.free), cash: fmt.money(d.cash) }) : t('plan.hero.subFree', { free: fmt.money(d.free) }))
    : (d.cash > 0 ? t('plan.hero.subCash', { cash: fmt.money(d.cash) }) : null)
  const slices = [
    { key: 'invested', label: t('plan.hero.invested'), value: d.hasCapital ? d.invested : 0, tone: '2' },
    { key: 'free', label: t('plan.hero.free'), value: d.free, tone: '1' },
    { key: 'cash', label: t('plan.hero.cash'), value: d.cash, tone: 'cash' },
  ]
  const hasChart = slices.filter(x => x.value > 0).length > 1

  return (
    <>
      <InvestHero id="plan-hero" label={t('plan.hero.label')}
        value={<Money>{fmt.money(d.total)}</Money>}
        sub={sub ? <Money>{sub}</Money> : null}
        sentence={sentence ? t(sentence.k, sentence.v) : null}
        chart={hasChart ? <Donut slices={slices} pct={(f) => fmt.pct(f, { decimals: 0 })} label={t('plan.hero.chart')} variant="hero" size={104} thickness={16} /> : null} />
      <HeroActions label={t('plan.hero.actions')} stack
        primary={{ label: t('plan.v3.title'), icon: Split, onClick: onSplit }}
        secondary={[{ key: 'calc', label: t(d.hasCapital ? 'plan.hero.calc' : 'plan.hero.setCapital'), icon: CalcIcon, onClick: onCalc }]} />
    </>
  )
}
