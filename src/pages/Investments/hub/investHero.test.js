// Plantilla común de Inversiones (17-dic-2026, aprobada por Walter): pestañas
// del hub arriba → UNA tarjeta morada (etiqueta, cifra, oración, gráfico) →
// UNA acción principal → contenido → avisos legales. Y volver de la ficha de
// un activo con Atrás deja la lista donde estaba.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import InvestHero, { HeroActions } from './InvestHero.jsx'
import { canReach, restoreWhenReady, savedScroll } from './restoreScroll.js'
import { openAsset, ASSET_PAGE } from '../../../utils/investNav.js'

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
const between = (src, a, b) => src.slice(src.indexOf(a), b ? src.indexOf(b, src.indexOf(a)) : undefined)

describe('<InvestHero> y <HeroActions>', () => {
  it('etiqueta, cifra, oración y gráfico, en ese orden', () => {
    const html = renderToStaticMarkup(h(InvestHero, { id: 'x', label: 'Tu dinero invertido hoy', value: 'US$13.562', sentence: '+US$1.562 (+13 %) sobre lo que depositaste', chart: h('i', { id: 'chart' }) }))
    const at = (k) => html.indexOf(k)
    expect(html).toContain('aria-labelledby="x-label"')
    expect(at('Tu dinero invertido hoy')).toBeLessThan(at('US$13.562'))
    expect(at('US$13.562')).toBeLessThan(at('sobre lo que depositaste'))
    expect(at('sobre lo que depositaste')).toBeLessThan(at('id="chart"'))
  })
  it('una sola acción principal; las demás son secundarias', () => {
    const html = renderToStaticMarkup(h(HeroActions, { label: 'Acciones', primary: { label: 'Registrar una compra o venta', onClick() {} }, secondary: [{ key: 'm', label: 'Más', onClick() {} }] }))
    expect(html.match(/data-primary/g)).toHaveLength(1)
    expect(html.indexOf('Registrar una compra o venta')).toBeLessThan(html.indexOf('Más'))
    expect(html).toContain('role="group"')
  })
})

describe('el mismo orden en cada pantalla', () => {
  it('Inversiones: la cabecera con las pestañas va siempre antes del contenido (también en Resumen)', () => {
    const hub = read('./InvestHub.jsx')
    expect(hub.indexOf('{head}')).toBeGreaterThan(-1)
    expect(hub.indexOf('{head}')).toBeLessThan(hub.indexOf('<Hoy '))
    expect(hub).not.toMatch(/<Hoy [^>]*tabs=/)
  })
  it('Resumen: tarjeta → una acción principal → reparto → posiciones → plan → mercado → pie', () => {
    const hoy = read('../hoy/Hoy.jsx')
    const scene = between(hoy, 'if (scene && dep) {', '// Sin escena')
    const order = ['<InvestHero', '<HeroActions', '<HeroMix', "'invest.hero.sum.seePositions'", '<TusReglasHoy', "'invest.hero.sum.market'", '{footer}']
    const pos = order.map(k => scene.indexOf(k))
    expect(pos.every(p => p > -1), order.filter((k, i) => pos[i] < 0).join()).toBe(true)
    expect([...pos].sort((a, b) => a - b)).toEqual(pos)
    expect(scene.match(/primary=\{\{/g)).toHaveLength(1)
    // Salieron de Resumen: la cinta, la lista repetida de posiciones y la línea de mercado.
    for (const k of ['SceneTicker', '<TopPositions', '<ContextLine', '<Strip']) expect(scene).not.toContain(k)
  })
  it('Portafolio: tarjeta → acciones → píldoras → panel', () => {
    const tab = read('../portfolio/PortfolioTab.jsx')
    const frame = between(tab, 'const frame = (', 'const withFrame')
    const pos = ['{hero}', '{buttons}', '{tablist}', 'role="tabpanel"'].map(k => frame.indexOf(k))
    expect(pos.every(p => p > -1)).toBe(true)
    expect([...pos].sort((a, b) => a - b)).toEqual(pos)
  })
  it('Posiciones, Movimientos y Dividendos: una sola acción principal cada una', () => {
    for (const f of ['Positions.jsx', 'Movements.jsx', 'Dividends.jsx']) {
      expect(read(`../portfolio/${f}`).match(/primary=\{\{/g), f).toHaveLength(1)
    }
  })
})

describe('Atrás desde la ficha de un activo', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('abrir un activo empuja una entrada nueva del historial con el ticker (Atrás vuelve a la lista)', () => {
    const entries = [{ fosPage: 'investments', fosDepth: 1, invTab: 'portafolio' }]
    let i = 0
    const hist = {
      get state() { return entries[i] },
      pushState(st) { entries.splice(i + 1); entries.push(st); i++ },
      replaceState(st) { entries[i] = st },
      back() { if (i > 0) i-- },
    }
    vi.stubGlobal('history', hist)
    // setPage = el `go` de usePageStack: guarda el scroll y empuja la pantalla.
    const setPage = (to) => { hist.replaceState({ ...hist.state, fosScroll: 400 }); hist.pushState({ fosPage: to, fosDepth: 2, fosFrom: 'investments' }) }
    expect(openAsset(setPage, 'VOO')).toBe(true)
    expect(entries).toHaveLength(2)
    expect(hist.state).toMatchObject({ fosPage: ASSET_PAGE, invTicker: 'VOO' })
    hist.back()
    expect(hist.state).toMatchObject({ fosPage: 'investments', invTab: 'portafolio' })
    expect(savedScroll(hist.state)).toBe(400)
  })
  it('restaura el scroll cuando la lista termina de cargar (no antes)', () => {
    let cb = null
    const win = { ResizeObserver: class { constructor(f) { cb = f } observe() {} disconnect() { cb = null } } }
    const root = { scrollTop: 0, scrollHeight: 300, clientHeight: 800, addEventListener() {}, removeEventListener() {} }
    const stop = restoreWhenReady({ root, watch: {}, top: 400, win, ms: 10_000 })
    expect(root.scrollTop).toBe(0)
    root.scrollHeight = 1400
    cb()
    expect(root.scrollTop).toBe(400)
    expect(cb).toBeNull()
    stop()
  })
  it('se rinde si la persona ya empezó a moverse', () => {
    const handlers = {}
    const root = { scrollTop: 0, scrollHeight: 300, clientHeight: 800, addEventListener(e, f) { handlers[e] = f }, removeEventListener(e) { delete handlers[e] } }
    let cb = null
    const win = { ResizeObserver: class { constructor(f) { cb = f } observe() {} disconnect() { cb = () => {} } } }
    restoreWhenReady({ root, watch: {}, top: 400, win, ms: 10_000 })
    handlers.touchstart()
    root.scrollHeight = 1400
    cb()
    expect(root.scrollTop).toBe(0)
  })
  it('ayudantes', () => {
    expect(savedScroll({ fosScroll: 250 })).toBe(250)
    expect(savedScroll(null)).toBe(0)
    expect(canReach({ scrollHeight: 1000, clientHeight: 600 }, 400)).toBe(true)
    expect(canReach({ scrollHeight: 900, clientHeight: 600 }, 400)).toBe(false)
  })
  it('Inversiones restaura el scroll al volver, y Mercado tiene su propia entrada (Atrás vuelve a la pestaña de antes)', () => {
    const hub = read('./InvestHub.jsx')
    expect(hub).toContain('restoreWhenReady(')
    expect(hub).toContain('invMarketFrom: tab')
    expect(hub).toContain('queueFollowSub(MARKET_SUB)')
    expect(hub).toMatch(/history\.back\(\)/)
  })
})
