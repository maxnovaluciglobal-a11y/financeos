// Planificar con la plantilla común de Inversiones (17-dic-2026), compacta
// desde la tarde: la tarjeta morada (PlanHero) solo con rótulo, cifra y la
// línea libre · efectivo (sin torta ni botones; sin capital, "Fijar tu
// capital"), y debajo las sub-píldoras Repartir · Objetivos · Riesgo ·
// Planes (n), como Portafolio. Cada llegada abre su píldora.
import { describe, it, expect, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { readingOf } from '../oportunidades/signals.js'
import { interpolate } from '../../../i18n/translate.js'
import { queueOpp } from '../oportunidades/queue.js'
import { queuePlanAporte, queuePlanSection, tabKeyTarget, PLAN_PILL_KEY, savedPlanPill, rememberPlanPill, __resetInvestNav } from '../../../utils/investNav.js'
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
  holdings: [{ t: 'AAPL', type: 'Stock', sh: 1, cost: 100 }, { t: 'VOO', type: 'ETF', sh: 1, cost: 100 }, { t: 'AAPL', type: 'Stock', sh: 1, cost: 100 }],
  // Un depósito de 1.062 sin compras: el efectivo en el bróker es 1.062.
  opsState: 'ready',
  ops: [{ id: 1, uid: '00000000-0000-4000-8000-000000000001', type: 'deposit', ticker: null, date: '2026-01-02', currency: 'USD', amount: 1062, qty: null, price: null, cash: null }],
  positions: { rows: [], totals: { cost: 1000, value: 1200 } }, ledger: { usesCash: true, cash: 1062 },
  rates: { rates: {} }, market: { quotes: {} },
}
let pbNow = PB
vi.mock('../portfolio/usePortfolioBook.js', () => ({ usePortfolioBook: () => pbNow }))

const { default: Planificar, PLAN_PILLS, pillOf, bootPlanPill, normPlanArrival } = await import('./Planificar.jsx')
const { planHeroData, planHeroSub } = await import('./PlanHero.jsx')

describe('PlanHero: cifras', () => {
  it('"Para invertir" = el efectivo en el bróker de las cifras comunes (17-dic-2026); lo libre del capital va aparte', () => {
    expect(planHeroData({ capital: 10000, invested: 1000, figures: { toInvestUsd: 1062 } }))
      .toEqual({ hasCapital: true, invested: 1000, free: 9000, cash: 1062, total: 1062 })
  })
  it('sin capital: solo el efectivo; sin cifras o sin efectivo, 0', () => {
    expect(planHeroData({ capital: null, invested: 500, figures: { toInvestUsd: 300 } })).toMatchObject({ hasCapital: false, free: 0, cash: 300, total: 300 })
    expect(planHeroData({ capital: 800, invested: 1000, figures: { toInvestUsd: 0 } })).toMatchObject({ hasCapital: true, free: 0, cash: 0, total: 0 })
    expect(planHeroData({ capital: 800, invested: 1000, figures: null })).toMatchObject({ total: 0 })
  })
  it('la línea de debajo: libre · efectivo, solo libre, solo efectivo o nada', () => {
    expect(planHeroSub({ hasCapital: true, free: 9000, cash: 1062 })).toEqual({ k: 'plan.hero.sub', v: { free: 9000, cash: 1062 } })
    expect(planHeroSub({ hasCapital: true, free: 9000, cash: 0 })).toEqual({ k: 'plan.hero.subFree', v: { free: 9000 } })
    expect(planHeroSub({ hasCapital: false, free: 0, cash: 300 })).toEqual({ k: 'plan.hero.subCash', v: { cash: 300 } })
    expect(planHeroSub({ hasCapital: false, free: 0, cash: 0 })).toBeNull()
  })
  it('compacta: sin torta ni lecturas (eso está en Resumen); las claves que quedan, en los 4 idiomas', () => {
    const src = readFileSync(new URL('./PlanHero.jsx', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    expect(src).not.toMatch(/Donut|useReadings|summarizeRules/)
    for (const k of ['plan.hero.countOne', 'plan.hero.countMany', 'plan.hero.chart', 'plan.hero.calc']) expect(es[k], k).toBeUndefined()
    for (const d of [en, pt, de]) for (const k of Object.keys(es).filter(x => x.startsWith('plan.hero.') || x.startsWith('plan.pill.'))) expect(d[k], k).toBeTruthy()
  })
})

const render = () => renderToStaticMarkup(h(Planificar, { demo: true, view: 'essential', onTab: () => {}, onOpen: () => {} }))
const selected = (html) => (html.match(/id="plan-tab-(\w+)"[^>]*aria-selected="true"|aria-selected="true"[^>]*id="plan-tab-(\w+)"/) || []).slice(1).find(Boolean)
const panelHidden = (html, k) => new RegExp(`id="plan-panel-${k}"[^>]*hidden`).test(html)

describe('Planificar: tarjeta compacta y sub-píldoras', () => {
  it('orden: tarjeta → píldoras → panel; con capital, ningún botón en la tarjeta', () => {
    pbNow = PB
    __resetInvestNav()
    const html = render()
    const iHero = html.indexOf('data-hero="plan-hero"')
    const iPills = html.indexOf('data-plan-pills')
    const iCard = html.indexOf('id="plan-ap-title"')
    expect(iHero).toBeGreaterThan(-1)
    expect(iHero).toBeLessThan(iPills)
    expect(iPills).toBeLessThan(iCard)
    expect(html).not.toContain('data-hero-actions')
    expect(html).not.toContain('data-primary')
    expect(html).toContain(es['plan.hero.label'])
    // "Para invertir" con la misma cifra que Resumen: el efectivo en el bróker.
    expect(es['plan.hero.label']).toBe('Para invertir')
    expect(html).toContain('US$1.062,00')
    expect(html).not.toContain('US$10.062')
    expect(html).toContain('Efectivo en el bróker. Aparte, US$9.000,00 libres de tu capital de referencia')
    // Sin las secciones plegadas de antes: cada cosa vive en su píldora.
    for (const id of ['plan-tg-h', 'plan-calc-h', 'plan-pl-h']) expect(html).not.toContain(`id="${id}"`)
  })
  it('pestañas accesibles: tablist con nombre, role=tab, aria-selected, aria-controls y una sola parada de Tab', () => {
    pbNow = PB
    const html = render()
    expect(html).toMatch(new RegExp(`role="tablist" aria-label="${es['plan.subLabel']}"`))
    expect((html.match(/role="tab"/g) || []).length).toBe(4)
    expect((html.match(/role="tabpanel"/g) || []).length).toBe(4)
    expect((html.match(/role="tab"[^>]*tabindex="0"|tabindex="0"[^>]*role="tab"/gi) || []).length).toBe(1)
    for (const k of PLAN_PILLS) {
      expect(html).toMatch(new RegExp(`id="plan-tab-${k}"[^>]*aria-controls="plan-panel-${k}"`))
      expect(html).toMatch(new RegExp(`id="plan-panel-${k}" aria-labelledby="plan-tab-${k}"`))
    }
    const out = html.replace(/<[^>]+>/g, '|')
    expect(out).toContain(`|${es['plan.pill.repartir']}|`)
    expect(out).toContain(`|${es['plan.tg.title']}|`)
    expect(out).toContain(`|${es['plan.pill.riesgo']}|`)
    // Las flechas, Inicio y Fin recorren las 4 (patrón de Portafolio).
    expect(tabKeyTarget('ArrowRight', 'planes', PLAN_PILLS)).toBe('repartir')
    expect(tabKeyTarget('ArrowLeft', 'repartir', PLAN_PILLS)).toBe('planes')
    expect(tabKeyTarget('End', 'repartir', PLAN_PILLS)).toBe('planes')
    const src = readFileSync(new URL('./Planificar.jsx', import.meta.url), 'utf8')
    expect(src).toMatch(/onKeyDown=\{onPillKey\}/)
  })
  it('Repartir es la píldora por defecto y trae el monto, Tus tramos y "Cómo lo repartes"; los demás paneles quedan montados y ocultos', () => {
    pbNow = PB
    __resetInvestNav()
    const html = render()
    expect(selected(html)).toBe('repartir')
    expect(panelHidden(html, 'repartir')).toBe(false)
    for (const k of ['objetivos', 'riesgo', 'planes']) expect(panelHidden(html, k)).toBe(true)
    const rep = html.split('id="plan-panel-repartir"')[1].split('id="plan-panel-objetivos"')[0]
    expect(rep).toContain('id="plan-ap-title"')
    expect(rep).toContain('id="plan-alloc-title"')
    expect(rep).toContain(es['plan.proj.title'])
    const riesgo = html.split('id="plan-panel-riesgo"')[1].split('id="plan-panel-planes"')[0]
    expect(riesgo).toContain('id="plan-rule-title"')
    expect(riesgo).toContain(es['plan.calc.title'])
    // Los planes cargan en un efecto: en el primer render, "Cargando".
    expect(html.split('id="plan-panel-planes"')[1]).toContain(es['plan.pl.loading'])
  })
  it('sin capital: la cifra es el efectivo y una sola acción, "Fijar tu capital"', () => {
    pbNow = { ...PB, capital: null }
    const html = render()
    expect(html).toContain(es['plan.hero.noCapital'])
    expect(html).toContain(es['plan.hero.setCapital'])
    expect((html.match(/data-primary=""/g) || []).length).toBe(1)
    expect(html).toContain('US$1.062,00')
    // El formulario del capital está en Riesgo (destino de la acción).
    const riesgo = html.split('id="plan-panel-riesgo"')[1].split('id="plan-panel-planes"')[0]
    expect(riesgo).toContain(es['plan.cap.label'])
    pbNow = PB
  })
})

describe('Planificar: cada llegada abre su píldora', () => {
  const cases = [
    ['Resumen › "Repartir" (aporte del mes)', () => queuePlanAporte(750), 'repartir'],
    ['Resumen › "Ver tus tramos"', () => queueOpp({}), 'repartir'],
    ['Resumen › "Repartir US$… libres"', () => queueOpp({ usd: 9000, focus: 'split' }), 'repartir'],
    ['Portafolio › "Ver objetivos"', () => queuePlanSection('objetivos'), 'objetivos'],
    ['"Calcular" (calc)', () => queuePlanSection('calc'), 'riesgo'],
    ['Planes guardados', () => queuePlanSection('planes'), 'planes'],
    ['Aportes (nombre viejo)', () => queuePlanSection('aportes'), 'repartir'],
    ['Tus tramos (nombre viejo)', () => queuePlanSection('oportunidades'), 'repartir'],
  ]
  for (const [name, queue, pill] of cases) {
    it(`${name} → ${pill}`, () => {
      pbNow = PB
      __resetInvestNav()
      queue()
      const html = render()
      expect(selected(html)).toBe(pill)
      expect(panelHidden(html, pill)).toBe(false)
      for (const k of PLAN_PILLS.filter(x => x !== pill)) expect(panelHidden(html, k)).toBe(true)
    })
  }
  it('lo que llega de Resumen queda en Repartir: el aporte del mes como atajo, lo libre ya escrito', () => {
    pbNow = PB
    __resetInvestNav()
    queuePlanAporte(750)
    expect(render().replace(/<[^>]+>/g, '')).toContain('Aporte del mes: US$750')
    queueOpp({ usd: 9000, focus: 'split' })
    expect(render()).toMatch(/value="9000"/)
  })
  it('qué píldora y qué foco pide cada destino (nombres viejos incluidos)', () => {
    expect(pillOf('oportunidades')).toBe('repartir')
    expect(pillOf('aportes')).toBe('repartir')
    expect(pillOf('calc')).toBe('riesgo')
    expect(pillOf('capital')).toBe('riesgo')
    expect(pillOf('objetivos')).toBe('objetivos')
    expect(pillOf('planes')).toBe('planes')
    expect(pillOf('otra')).toBeNull()
    expect(normPlanArrival('calc')).toMatchObject({ pill: 'riesgo', calc: true, capital: false })
    expect(normPlanArrival('capital')).toMatchObject({ pill: 'riesgo', calc: false, capital: true })
    expect(normPlanArrival('planes')).toMatchObject({ pill: 'planes', plans: true })
    expect(normPlanArrival('objetivos')).toMatchObject({ pill: 'objetivos', targets: true })
    expect(normPlanArrival('oportunidades', { usd: 500 })).toMatchObject({ pill: 'repartir', stagger: true, focus: true })
    expect(normPlanArrival('aportes', { usd: 750 })).toMatchObject({ pill: 'repartir', stagger: null, focus: true })
    // go('calc'), go('planes'), go('objetivos') y "Fijar tu capital" siguen ahí.
    const src = readFileSync(new URL('./Planificar.jsx', import.meta.url), 'utf8')
    expect(src).toMatch(/onGoCalc=\{\(\) => go\('calc'\)\}/)
    expect(src).toMatch(/onGoTargets=\{\(\) => go\('objetivos'\)\}/)
    expect(src).toMatch(/onSetCapital=\{\(\) => go\('capital'\)\}/)
    expect(src).toMatch(/setCalcSeed\(\{ \.\.\.p \}\); go\('calc'\)/)
  })
  it('se recuerda la última píldora en la sesión (solo su nombre); lo pedido manda', () => {
    const mem = new Map()
    const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
    expect(savedPlanPill({ storage })).toBeNull()
    rememberPlanPill('riesgo', { storage })
    expect(mem.get(PLAN_PILL_KEY)).toBe('riesgo')
    expect(savedPlanPill({ storage })).toBe('riesgo')
    rememberPlanPill('AAPL', { storage })
    expect(mem.get(PLAN_PILL_KEY)).toBe('riesgo')
    expect(bootPlanPill(undefined, 'riesgo')).toBe('riesgo')
    expect(bootPlanPill('planes', 'riesgo')).toBe('planes')
    expect(bootPlanPill(undefined, 'otra')).toBe('repartir')
  })
  it('"Planes (n)" lleva la cantidad cuando ya cargaron', () => {
    expect(interpolate(es['plan.pill.planesN'], { n: 2 })).toBe('Planes (2)')
  })
})
