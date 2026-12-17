// Indicadores: una falla de carga de la historia no se confunde con falta de
// datos (revisión F3): avisa del error y ofrece Reintentar.
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { FundamentalsPane, IndicatorsPane, NewsPane, fundTagLabel } from './Panes.jsx'
import es from './strings.es.js'
import { interpolate } from '../../../i18n/translate.js'

const html = (props) => renderToStaticMarkup(createElement(IndicatorsPane, { ticker: 'AAPL', ccy: 'USD', score: null, ...props }))
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

describe('IndicatorsPane', () => {
  it('error de carga: aviso de error y botón Reintentar', () => {
    const out = html({ phase: 'error', onRetry: () => {} })
    expect(out).toContain(esc(interpolate(es['asset.ind.error'], { t: 'AAPL' })))
    expect(out).toContain(`>${es['asset.retry']}</button>`)
    expect(out).not.toContain(esc(interpolate(es['asset.ind.none'], { t: 'AAPL' })))
  })
  it('sin historia suficiente (carga correcta): el aviso de falta de datos, sin Reintentar', () => {
    const out = html({ phase: 'ready' })
    expect(out).toContain(esc(interpolate(es['asset.ind.none'], { t: 'AAPL' })))
    expect(out).not.toContain('<button')
  })
  it('cargando: estado de carga', () => {
    expect(html({ phase: 'loading' })).toContain(es['asset.ind.loading'])
  })
})

// Noticias del activo: la misma miniatura que Mercado, solo con imagen permitida.
describe('NewsPane: miniatura', () => {
  const pane = (items) => renderToStaticMarkup(createElement(NewsPane, { ticker: 'AAPL', news: { phase: 'ready', data: { items } }, onRetry: () => {} }))
  const base = { id: '1', title: 'AAPL beats estimates', link: 'https://news.example/a', source: 'Reuters', hoursAgo: 3 }
  it('pinta la imagen cuando viene de un CDN permitido', () => {
    const img = 'https://s.yimg.com/uu/api/res/1.2/x.jpg'
    const html = pane([{ ...base, image: img }])
    expect(html).toContain(`src="https://invest.moyiq.app/api/img?u=${encodeURIComponent(img)}"`)
    expect(html).toContain('alt=""')
    expect(html.indexOf('AAPL beats estimates')).toBeLessThan(html.indexOf('<img'))
  })
  it('sin imagen, o de un host no permitido, no hay <img>', () => {
    expect(pane([base])).not.toContain('<img')
    expect(pane([{ ...base, image: 'https://evil.example/x.jpg' }])).not.toContain('<img')
    expect(pane([{ ...base, image: 'http://media.zenfs.com/x.jpg' }])).not.toContain('<img')
  })
})

// Fundamentales (barrido de texto 16-dic-2026): las filas sin dato van plegadas
// en "Ver los N sin dato", la categoría y el país en el idioma de la app, y el
// aviso de ejemplo una sola vez cuando la cabecera ya lo dice.
describe('FundamentalsPane: filas sin dato y etiquetas', () => {
  const voo = { peRatio: 24.0, forwardPE: null, eps: null, priceToBook: 4.5, roe: null, grossMargin: null, netMargin: null, revenueGrowth: null, beta: 1.0, debtToEquity: null, dividendYield: 0.013, marketCap: null, sector: 'ETF', industry: 'Large Blend', country: 'US' }
  const pane = (props) => renderToStaticMarkup(createElement(FundamentalsPane, { ticker: 'VOO', ccy: 'USD', price: 500, quote: null, score: null, fund: { phase: 'ready', data: voo }, earn: { phase: 'ready', data: null }, type: 'ETF', onRetry: () => {}, ...props }))
  it('las filas con dato a la vista; las sin dato, plegadas y contadas', () => {
    const html = pane()
    const open = html.slice(0, html.indexOf('<details'))
    expect(open).toContain(es['asset.fund.m.pe'])
    expect(open).not.toContain(es['asset.fund.m.net'])
    expect(html).toMatch(/<details[^>]*><summary>Ver los \d+ sin dato<\/summary>/)
    expect(html.slice(html.indexOf('<details'))).toContain(es['asset.fund.m.net'])
  })
  it('categoría y país traducidos; lo desconocido queda como viene', () => {
    const t = (k) => es[k]
    expect(fundTagLabel('Large Blend', t, 'es').text).toBe('Grandes empresas, mixto')
    expect(fundTagLabel('Mid-Cap Growth', t, 'es').text).toBe('Medianas empresas, crecimiento')
    expect(fundTagLabel('Technology', t, 'es')).toEqual({ text: 'Technology', src: true })
    expect(pane()).toContain('Grandes empresas, mixto')
    expect(pane()).not.toContain('>US<')
  })
  it('el aviso de ejemplo no se repite si la cabecera ya lo dice', () => {
    expect(pane({ fundSample: true })).toContain(es['asset.sample'])
    expect(pane({ fundSample: true, sampleNoted: true })).not.toContain(es['asset.sample'])
  })
})
