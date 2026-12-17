// Planificar con la plantilla común de Inversiones (17-dic-2026): la tarjeta
// morada (PlanHero) va antes de "Repartir un monto", con UNA acción lima.
// Sus cifras y su oración salen de lo que ya existe (capital.uninvested y
// reglas/rules.summarizeRules), sin lógica propia.
import { describe, it, expect, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readingOf } from '../oportunidades/signals.js'
import { summarizeRules } from '../reglas/rules.js'
import { DEFAULT_LADDER, DEFAULT_RSI_RULE } from '../oportunidades/capital.js'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'

vi.mock('../../../components/Money.jsx', () => ({ default: ({ children }) => children, useMoney: () => ({ m: (x) => x, hidden: false }) }))
vi.mock('../../../context/AppContext.jsx', () => ({ useApp: () => ({ settings: { language: 'es', currency: 'USD' }, showToast: () => {} }), useAppOptional: () => null }))
vi.mock('../../../utils/uiFlags.js', async (orig) => ({ ...(await orig()), investV3Here: () => true }))
// Lecturas listas: AAPL en o bajo sus medias (sube y cae), VOO muy por encima.
const up = Array.from({ length: 260 }, (_, i) => ({ date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, close: 100 + i }))
const down = up.map((r, i) => ({ ...r, close: i < 250 ? 200 : 120 }))
const READINGS = { AAPL: readingOf(down), VOO: readingOf(up) }
vi.mock('../oportunidades/useReadings.js', () => ({ useReadings: () => ({ phase: 'ready', readings: READINGS, sample: [], reload: () => {} }) }))
const PB = {
  phase: 'ready', demo: true, store: {}, capital: 10000, rule: { risk: 1, limit: 10 },
  holdings: [{ t: 'AAPL', type: 'Stock' }, { t: 'VOO', type: 'ETF' }, { t: 'AAPL', type: 'Stock' }],
  ops: [], positions: { rows: [], totals: { cost: 1000, value: 1200 } }, ledger: { usesCash: true, cash: 1062 },
  rates: { rates: {} }, market: { quotes: {} },
}
let pbNow = PB
vi.mock('../portfolio/usePortfolioBook.js', () => ({ usePortfolioBook: () => pbNow }))

const { default: Planificar } = await import('./Planificar.jsx')
const { planHeroData, planItems, planSentence } = await import('./PlanHero.jsx')

describe('PlanHero: cifras', () => {
  it('lo libre del capital (capital − costo invertido) + el efectivo', () => {
    expect(planHeroData({ capital: 10000, invested: 1000, ledger: { usesCash: true, cash: 1062 } }))
      .toEqual({ hasCapital: true, invested: 1000, free: 9000, cash: 1062, total: 10062 })
  })
  it('sin capital: solo el efectivo; sin efectivo de libro, 0', () => {
    expect(planHeroData({ capital: null, invested: 500, ledger: { usesCash: true, cash: 300 } })).toMatchObject({ hasCapital: false, free: 0, cash: 300, total: 300 })
    expect(planHeroData({ capital: 800, invested: 1000, ledger: { usesCash: false, cash: 50 } })).toMatchObject({ hasCapital: true, free: 0, cash: 0, total: 0 })
  })
  it('activos sin repetir, como los lee Resumen', () => {
    expect(planItems(PB.holdings)).toEqual([{ t: 'AAPL', type: 'Stock' }, { t: 'VOO', type: 'ETF' }])
  })
})

describe('PlanHero: la oración es la de "Tu plan de compras hoy"', () => {
  const rule = { ladder: DEFAULT_LADDER, rsiRule: DEFAULT_RSI_RULE }
  it('mismo conteo que summarizeRules con las mismas lecturas', () => {
    const items = planItems(PB.holdings)
    const sum = summarizeRules(items.map(i => ({ t: i.t, reading: READINGS[i.t] })), rule)
    const out = planSentence({ hasCapital: true, items, readings: READINGS, rule })
    expect(out.v).toEqual({ n: sum.met, m: sum.total })
    expect(out.k).toBe(sum.met === 1 ? 'plan.hero.countOne' : 'plan.hero.countMany')
  })
  it('cargando: sin oración; sin capital: invita a fijarlo', () => {
    expect(planSentence({ hasCapital: true, items: planItems(PB.holdings), readings: {}, rule })).toBeNull()
    expect(planSentence({ hasCapital: false, items: [], readings: {}, rule })).toEqual({ k: 'plan.hero.noCapital', v: {} })
  })
  it('mismas palabras que Resumen en español; claves en los 4 idiomas', () => {
    expect(es['plan.hero.countMany']).toBe('{n} de {m} compras planeadas tienen hoy el precio en o bajo su promedio')
    for (const d of [en, pt, de]) for (const k of Object.keys(es).filter(x => x.startsWith('plan.hero.'))) expect(d[k], k).toBeTruthy()
  })
})

describe('Planificar: la tarjeta morada antes de "Repartir un monto"', () => {
  const render = () => renderToStaticMarkup(h(Planificar, { demo: true, view: 'essential', onTab: () => {}, onOpen: () => {} }))
  it('orden: tarjeta → acciones → la tarjeta de Repartir; exactamente una acción principal', () => {
    pbNow = PB
    const html = render()
    const iHero = html.indexOf('data-hero="plan-hero"')
    const iActs = html.indexOf('data-hero-actions')
    const iCard = html.indexOf('id="plan-ap-title"')
    expect(iHero).toBeGreaterThan(-1)
    expect(iHero).toBeLessThan(iActs)
    expect(iActs).toBeLessThan(iCard)
    expect((html.match(/data-primary=""/g) || []).length).toBe(1)
    expect(html).toContain(es['plan.hero.label'])
    expect(html).toContain('US$10.062')
    expect(html).toContain(es['plan.hero.calc'])
    // Las secciones plegadas siguen ahí.
    for (const id of ['plan-tg-h', 'plan-calc-h', 'plan-pl-h']) expect(html).toContain(`id="${id}"`)
  })
  it('sin capital: la cifra es el efectivo y la acción secundaria invita a fijarlo', () => {
    pbNow = { ...PB, capital: null }
    const html = render()
    expect(html).toContain(es['plan.hero.noCapital'])
    expect(html).toContain(es['plan.hero.setCapital'])
    expect((html.match(/data-primary=""/g) || []).length).toBe(1)
    pbNow = PB
  })
})
