// Fase 3 de Inversiones (investV3): resultados de lo que sigues en Mi lista,
// Mercado solo con lo que tienes, "ETF amplios" sin repetir los de Mercado y
// "Vista completa" fuera de la ficha.
import { describe, it, expect } from 'vitest'
import '../i18n/investStrings.js'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { translate } from '../../../i18n/translate.js'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'
import { ListEarningsView, LIST_EARN_SHOWN, listEarnUniverse } from './ListEarnings.jsx'
import { DISCOVER_LISTS, MARKET_ETFS, discoverTickers } from '../../../utils/investFollow.js'
import { Earnings, INDEX_ETF } from '../market/Market.jsx'

const DIR = dirname(fileURLToPath(import.meta.url))
const t = (k, v) => (k in es ? es[k].replace(/\{(\w+)\}/g, (_, n) => v?.[n] ?? '') : translate('es', k, v))
const text = (x) => x.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

describe('Descubrir no repite los ETF de Mercado', () => {
  it('MARKET_ETFS son los ETF de los índices de Mercado (sin cripto)', () => {
    const fromMarket = Object.values(INDEX_ETF).filter(x => !/-USD$/.test(x))
    expect([...MARKET_ETFS].sort()).toEqual([...fromMarket].sort())
  })
  it('con v3, "ETF amplios" deja afuera SPY y QQQ; sin v3 queda igual', () => {
    const v3 = discoverTickers('etfBroad', { v3: true })
    expect(v3).not.toContain('SPY')
    expect(v3).not.toContain('QQQ')
    expect(v3).toContain('VOO')
    expect(discoverTickers('etfBroad')).toEqual(DISCOVER_LISTS[0].tickers)
    expect(discoverTickers('bonds', { v3: true })).toContain('IEF') // solo se filtra "ETF amplios"
    expect(discoverTickers('nope')).toEqual([])
  })
})

describe('Próximos resultados de lo que sigues (Mi lista)', () => {
  it('sin acciones que seguir no consulta nada (ni empresas de referencia)', () => {
    expect(listEarnUniverse([])).toBe(null)
    expect(listEarnUniverse(['BTC-USD'])).toBe(null)
    expect(listEarnUniverse(['AAPL', 'BTC-USD', '^GSPC']).tickers).toEqual(['AAPL'])
    // Lo que también está en el portafolio ya sale en Mercado: no se repite aquí.
    expect(listEarnUniverse(['AAPL', 'MSFT', 'NVDA'], ['msft', 'VOO']).tickers).toEqual(['AAPL', 'NVDA'])
    expect(listEarnUniverse(['MSFT'], ['MSFT'])).toBe(null)
    expect(listEarnUniverse(['AAPL'], undefined).tickers).toEqual(['AAPL'])
    expect(readFileSync(join(DIR, 'ListPane.jsx'), 'utf8')).toContain('<ListEarnings t={t} demo={demo} watch={d.watch.list} held={held} onOpen={onOpen} />')
  })
  it('lista hasta 5 fechas, cada fila abre la ficha y tiene nombre accesible', () => {
    const items = ['AAPL', 'MSFT', 'NVDA', 'META', 'AMZN', 'GOOGL'].map((x, i) => ({ ticker: x, date: `2026-12-${String(20 + i).padStart(2, '0')}`, days: i + 4 }))
    const html = renderToStaticMarkup(h(ListEarningsView, { t, earn: { phase: 'ready', result: { items, failed: 0, total: 6, sources: ['finnhub'] } } }))
    expect((html.match(/<button/g) || []).length).toBe(LIST_EARN_SHOWN)
    expect(text(html)).toContain('Próximos resultados de lo que sigues')
    expect(html).toContain('aria-label="Abrir la ficha de AAPL. Resultados el')
    expect(text(html)).toContain('en 4 días')
  })
  it('estados: cargando, sin fechas, fuente caída y sin nada que mostrar', () => {
    expect(text(renderToStaticMarkup(h(ListEarningsView, { t, earn: { phase: 'loading' } })))).toContain('Buscando')
    expect(text(renderToStaticMarkup(h(ListEarningsView, { t, earn: { phase: 'ready', result: { items: [], failed: 0, total: 2 } } })))).toContain('Ninguna de las empresas que sigues')
    expect(text(renderToStaticMarkup(h(ListEarningsView, { t, earn: { phase: 'ready', result: { items: [], failed: 2, total: 2 } } })))).toContain('No se pudo consultar')
    expect(renderToStaticMarkup(h(ListEarningsView, { t, earn: { phase: 'idle' } }))).toBe('')
  })
  it('Descubrir › ETF amplios enlaza a Mercado en vez de explicar la ruta', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'DiscoverPane.jsx'), 'utf8')
    expect(src).toContain("t('fl.disc.toMarket')")
    expect(src).not.toContain('fl.disc.inMarket')
    expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Follow.jsx'), 'utf8')).toContain("onMarket={() => { setSub('noticias'); refs.current.noticias?.focus() }}")
  })
  it('textos nuevos en los 4 idiomas', () => {
    const keys = ['fl.disc.toMarket', 'fl.earn.title', 'fl.earn.note', 'fl.earn.empty', 'fl.earn.loading', 'fl.earn.failed', 'fl.earn.open']
    for (const d of [es, en, pt, de]) for (const k of keys) expect(d[k], k).toBeTruthy()
  })
})

describe('Mercado con v3 muestra solo lo que tienes', () => {
  const portfolio = new Set(['AAPL'])
  const watch = new Set(['MSFT'])
  const earn = { phase: 'ready', universe: { defaults: false, portfolio, watch }, result: { items: [{ ticker: 'AAPL', date: '2026-12-20', days: 4 }, { ticker: 'MSFT', date: '2026-12-21', days: 5 }], failed: 0, total: 2, sources: ['finnhub'] } }
  it('con heldOnly deja afuera lo que solo sigues y enlaza a Mi lista', () => {
    const html = renderToStaticMarkup(h(Earnings, { t, earn, onOpen: () => {}, heldOnly: true, onList: () => {} }))
    expect(html).toContain('>AAPL<')
    expect(html).not.toContain('>MSFT<')
    expect(text(html)).toContain('Ver las fechas de lo que sigues')
  })
  it('sin v3 sigue mostrando las dos', () => {
    const html = renderToStaticMarkup(h(Earnings, { t, earn, onOpen: () => {} }))
    expect(html).toContain('>AAPL<')
    expect(html).toContain('>MSFT<')
    expect(text(html)).not.toContain('Ver las fechas de lo que sigues')
  })
})

describe('"Vista completa" solo en Ajustes con v3', () => {
  it('la ficha esconde el interruptor cuando v3 está encendido', () => {
    const src = readFileSync(join(DIR, '..', 'Asset.jsx'), 'utf8')
    expect(src).toMatch(/\{!v3 && <div className=\{s\.viewFoot\}><ViewToggle/)
    expect(src).toMatch(/useState\(investV3Here\)/)
  })
})
