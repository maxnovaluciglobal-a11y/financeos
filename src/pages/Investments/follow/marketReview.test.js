// Mercado › Mi lista y Descubrir, revisión a 375 px del 17-dic-2026 (11
// cambios aprobados por Walter): estado de tu regla con su media, alertas en
// palabras, resumen en palabras, nombre y línea de cada activo de Descubrir en
// los 4 idiomas, filas compactas y el respaldo de ejemplo del demo.
import { describe, it, expect } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'
import { interpolate, translate } from '../../../i18n/translate.js'
import { DISCOVER_LISTS, followRow } from '../../../utils/investFollow.js'
import { createSampleMarketApi } from '../../../demo/demoMarketApi.js'
import { DISCOVER_SAMPLE_TICKERS, discoverSample, sampleQuote } from '../../../demo/demoInvestAsset.js'
import { ASSET_INFO, WHAT_KEYS, assetName, assetWhatKey } from './assetInfo.js'
import { ruleStatusText } from './ListPane.jsx'
import { DiscoverList, ListFilter } from './DiscoverPane.jsx'
import { alertCountText, alertSentence, alertSentences, alertsSummaryText } from './AlertParts.jsx'
import { ListEarningsView } from './ListEarnings.jsx'

const L = { es, en, pt, de }
const t = (k, v) => (k in es ? interpolate(es[k], v) : translate('es', k, v))
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const ALL = [...new Set(DISCOVER_LISTS.flatMap(l => l.tickers))]
const noop = () => {}

describe('estado de tu regla: dice qué media y a qué distancia', () => {
  const r = (state, fact) => ({ t: 'SPY', state, fact })
  it('nombra la media que usa tu escalera, no una fija', () => {
    expect(ruleStatusText(t, r('meets', { kind: 'meets', n: 200, rsi: null }))).toBe('En o bajo su media de 200 días')
    expect(ruleStatusText(t, r('meets', { kind: 'meets', n: 50, rsi: 40 }))).toBe('En o bajo su media de 50 días')
    expect(ruleStatusText(t, r('near', { kind: 'dist', n: 200, dist: 0.015 }))).toMatch(/^A 1,5\s?% de su media de 200 días$/)
    expect(ruleStatusText(t, r('far', { kind: 'dist', n: 100, dist: 0.12 }))).toMatch(/^12\s?% sobre su media de 100 días$/)
    expect(ruleStatusText(t, r('far', { kind: 'dist', n: 200, dist: 0.034 }))).toMatch(/^3,4\s?% sobre su media de 200 días$/)
  })
  it('con la regla de RSI encendida, dice qué falta', () => {
    expect(ruleStatusText(t, r('near', { kind: 'rsi', n: 200, rsi: 52 }))).toBe('En o bajo su media de 200 días; RSI 52, fuera de 30–45')
    expect(ruleStatusText(t, r('near', { kind: 'rsi', n: 200, rsi: null }))).toBe('En o bajo su media de 200 días; sin dato de RSI')
  })
  it('sin lectura no inventa nada', () => {
    expect(ruleStatusText(t, r('none', null))).toBeNull()
    expect(ruleStatusText(t, r('loading', null))).toBeNull()
    expect(ruleStatusText(t, undefined)).toBeNull()
  })
  it('las 4 versiones nombran la media ({n}) y la distancia ({p})', () => {
    for (const d of Object.values(L)) {
      for (const k of ['fl.rs.meets', 'fl.rs.near', 'fl.rs.far', 'fl.rs.rsi', 'fl.rs.rsiNone']) expect(d[k], k).toContain('{n}')
      expect(d['fl.rs.near']).toContain('{p}')
      expect(d['fl.rs.far']).toContain('{p}')
    }
  })
})

describe('alerta en palabras, entera', () => {
  const q = { price: 500, currency: 'USD', changePct: 0.01 }
  const a = (patch) => ({ id: '1', symbol: 'SPY', condition: 'below', threshold: 480, active: true, lastTriggeredAt: null, ...patch })
  it('una frase por condición', () => {
    expect(alertSentence(t, a({}), q).text).toMatch(/^Te avisa si baja de US\$\s?480,00 · falta 4,0\s?%$/)
    expect(alertSentence(t, a({ condition: 'above', threshold: 520 }), q).text).toMatch(/^Te avisa si sube a US\$\s?520,00/)
    expect(alertSentence(t, a({ condition: 'pct_move', threshold: 3 }), q).text).toMatch(/^Te avisa si se mueve 3,0\s?% o más en un día/)
  })
  it('en pausa y cumplida se dicen', () => {
    expect(alertSentence(t, a({ active: false }), q)).toMatchObject({ paused: true })
    expect(alertSentence(t, a({ active: false }), q).text).toMatch(/en pausa$/)
    const hit = alertSentence(t, a({ threshold: 510 }), q)
    expect(hit.reached).toBe(true)
    expect(hit.text).toContain(t('fl.row.reached'))
  })
  it('hasta 2 por fila; el resto, "y N más"; el botón dice cuántas en palabras', () => {
    const many = [a({ id: '1' }), a({ id: '2', condition: 'above', threshold: 600 }), a({ id: '3', condition: 'pct_move', threshold: 5 })]
    const x = alertSentences(t, many, q)
    expect(x.lines).toHaveLength(2)
    expect(x.more).toBe(1)
    expect(alertCountText(t, 1)).toBe('1 alerta')
    expect(alertCountText(t, 2)).toBe('2 alertas')
  })
})

describe('resumen de alertas en palabras', () => {
  it('cero, una, varias y algunas cumplidas', () => {
    expect(alertsSummaryText(t, { active: 3, reached: 0, paused: 0 })).toBe('3 alertas activas · ninguna se cumple hoy')
    expect(alertsSummaryText(t, { active: 1, reached: 1, paused: 0 })).toBe('1 alerta activa · 1 se cumple hoy')
    expect(alertsSummaryText(t, { active: 4, reached: 2, paused: 1 })).toBe('4 alertas activas · 2 se cumplen hoy · 1 en pausa')
    expect(alertsSummaryText(t, { active: 0, reached: 0, paused: 2 })).toBe('Ninguna alerta activa · 2 en pausa')
  })
})

describe('Próximos resultados', () => {
  it('la nota dice qué son las fechas', () => {
    const items = [{ ticker: 'AAPL', date: '2026-12-22', days: 5 }]
    const html = renderToStaticMarkup(h(ListEarningsView, { t, earn: { phase: 'ready', result: { items, failed: 0, total: 1 } } }))
    expect(text(html)).toContain('Fechas en que cada empresa presenta sus resultados.')
  })
})

describe('Descubrir: nombre y una línea para cada activo de cada lista', () => {
  it('todos los símbolos de las listas tienen nombre y línea', () => {
    expect(ALL.filter(tk => !ASSET_INFO[tk]?.name)).toEqual([])
    expect(ALL.filter(tk => !assetWhatKey(tk))).toEqual([])
  })
  it('cada línea existe en los 4 idiomas, corta y sin consejos', () => {
    const advice = /recomend|conviene|deber[ií]a|compr|vend|should|buy|sell|empfehl|kaufen|verkaufen|recomenda|dever/i
    for (const [lang, d] of Object.entries(L)) {
      for (const k of WHAT_KEYS) {
        expect(d[k], `${lang} ${k}`).toBeTruthy()
        expect(d[k].length, `${lang} ${k}`).toBeLessThanOrEqual(60)
        expect(d[k], `${lang} ${k}`).not.toMatch(advice)
      }
    }
  })
  it('el nombre de la cotización manda; si no vino, el conocido', () => {
    expect(assetName('VTI', null)).toBe('Vanguard Total Stock Market ETF')
    expect(assetName('VTI', 'Vanguard Total Stock Mkt')).toBe('Vanguard Total Stock Mkt')
    expect(assetName('vti', 'VTI')).toBe('Vanguard Total Stock Market ETF')
    expect(assetName('ZZZZ', null)).toBeNull()
  })
  it('filas compactas: nombre y línea en cada una, "+" de 44 px con nombre, sin tabla', () => {
    for (const l of DISCOVER_LISTS) {
      const rows = l.tickers.map(tk => followRow(tk, null, null))
      const html = renderToStaticMarkup(h(DiscoverList, { t, rows, hist: {}, watch: [l.tickers[0]], full: false, onOpen: noop, onFollow: noop }))
      const out = text(html)
      for (const tk of l.tickers) {
        expect(out, tk).toContain(ASSET_INFO[tk].name)
        expect(out, tk).toContain(es[assetWhatKey(tk)])
      }
      // Un botón que abre la ficha y otro para seguir por fila; nada más.
      expect((html.match(/<button /g) || []).length).toBe(l.tickers.length * 2)
      expect(html).toContain(`aria-label="${t('fl.disc.followT', { t: l.tickers[1] })}"`)
      expect(html).toContain(`aria-label="${t('fl.disc.followingT', { t: l.tickers[0] })}"`)
      expect(html).not.toContain('<table')
      // Sin datos, nada de "Hoy —" colgando: solo el precio en "—".
      expect(out).not.toMatch(/Hoy|hoy\s*—/)
    }
  })
  it('las listas detrás de un solo control "Filtrar: … ▾" que abre una hoja (P-05, 18-dic): sin tercera fila de píldoras', () => {
    const html = renderToStaticMarkup(h(ListFilter, { t, lists: DISCOVER_LISTS, value: 'etfBroad', onPick: noop }))
    expect((html.match(/<button /g) || []).length).toBe(1)
    expect(html).toContain('aria-haspopup="dialog"')
    expect(text(html)).toBe('Filtrar: ETF amplios')
    expect(html).not.toContain('aria-pressed')
    expect(text(renderToStaticMarkup(h(ListFilter, { t, lists: DISCOVER_LISTS, value: 'custom', onPick: noop })))).toBe('Filtrar: tus símbolos')
    for (const [lang, d] of Object.entries(L)) {
      for (const k of ['fl.disc.filterBtn', 'fl.disc.filterNone', 'fl.disc.filterCustom', 'fl.disc.filterClose']) expect(d[k], `${lang} ${k}`).toBeTruthy()
    }
  })
  it('la introducción cabe en una línea y sigue diciendo que no son recomendaciones', () => {
    expect(es['fl.disc.intro']).toBe('Listas fijas de activos conocidos, iguales para todos. No son recomendaciones.')
    expect(en['fl.disc.intro']).toMatch(/not recommendations/)
    expect(pt['fl.disc.intro']).toMatch(/Não são recomendações/)
    expect(de['fl.disc.intro']).toMatch(/keine Empfehlungen/)
  })
})

describe('demo sin red: Descubrir nunca queda vacío', () => {
  const api = createSampleMarketApi()
  it('cada símbolo de cada lista tiene precio, cambio del día y del año de ejemplo (marcados)', () => {
    const quotes = api.quotes(ALL)
    expect(ALL.filter(tk => !(quotes[tk]?.price > 0))).toEqual([])
    expect(ALL.filter(tk => quotes[tk].sample !== true)).toEqual([])
    for (const tk of ALL) {
      const row = followRow(tk, quotes[tk], api.history(tk, '1y'))
      expect(row.changePct, tk).not.toBeNull()
      expect(row.yearPct, tk).not.toBeNull()
    }
  })
  it('las cifras de la tabla son las que se ven (precio, día, año y moneda)', () => {
    for (const tk of DISCOVER_SAMPLE_TICKERS) {
      const x = discoverSample(tk)
      const q = sampleQuote(tk)
      expect(q.price).toBeCloseTo(x.price, 6)
      expect(q.changePct).toBeCloseTo(x.dayPct, 6)
      expect(q.currency).toBe(x.currency)
      const row = followRow(tk, q, api.history(tk, '1y'))
      expect(row.yearPct).toBeCloseTo(x.yearPct, 6)
    }
    expect(sampleQuote('PETR4.SA').currency).toBe('BRL')
    expect(sampleQuote('WALMEX.MX').currency).toBe('MXN')
    expect(sampleQuote('COPEC.SN').currency).toBe('CLP')
  })
  it('los activos del demo de siempre no cambian (VOO sigue con su precio)', () => {
    expect(DISCOVER_SAMPLE_TICKERS).not.toContain('VOO')
    expect(DISCOVER_SAMPLE_TICKERS).not.toContain('SPY')
    expect(discoverSample('VOO')).toBeNull()
  })
})
