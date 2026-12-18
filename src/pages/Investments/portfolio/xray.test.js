// Rayos X por empresa (benchmark 18-dic-2026, P5 / Fase 2.6): suma lo directo
// y lo que hay dentro de los fondos con las 10 mayores que publica cada
// gestora (con fecha y fuente), deja aparte el resto y nunca inventa el
// contenido de un fondo que no está en la tabla.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ALLOC_VIEWS, COMPANY_NAMES, FUND_HOLDINGS, companyExposure, companyKey, companyName, companyParts,
  fundHoldings, readAllocView3, saveAllocView3, topConcentration,
} from './xray.js'
import { FUND_SECTORS } from '../../../utils/investSectors.js'
import { demoInvestRows } from '../../../demo/demoInvest.js'
import es from '../i18n/strings.es.js'
import en from '../i18n/strings.en.js'
import pt from '../i18n/strings.pt.js'
import de from '../i18n/strings.de.js'

vi.mock('../../../components/Money.jsx', () => ({ default: ({ children }) => children, useMoney: () => ({ m: (x) => x, hidden: false }) }))
const { default: CompanyView } = await import('./CompanyView.jsx')
const { ViewChips } = await import('./Positions.jsx')
const { ptFor } = await import('./text.js')

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')

describe('xray: datos de las gestoras', () => {
  it('cada fondo trae fecha, gestora, a lo sumo 10 empresas y pesos que no pasan el 100 %', () => {
    for (const [t, f] of Object.entries(FUND_HOLDINGS)) {
      expect(f.asOf, t).toMatch(/^2026-\d{2}-\d{2}$/)
      expect(f.issuer, t).toBeTruthy()
      const ws = Object.values(f.top)
      expect(ws.length, t).toBeGreaterThan(0)
      expect(ws.length, t).toBeLessThanOrEqual(10)
      expect(ws.reduce((a, w) => a + w, 0), t).toBeLessThan(60)
      for (const k of Object.keys(f.top)) expect(COMPANY_NAMES[k], `${t}/${k}`).toBeTruthy()
    }
    // Solo fondos que también están en la tabla de sectores (misma fuente y ritmo).
    for (const t of Object.keys(FUND_HOLDINGS)) expect(FUND_SECTORS[t], t).toBeTruthy()
  })
  it('cada fondo cita su fuente (URL y fecha) en el código', () => {
    const code = read('./xray.js')
    expect(code).toContain('https://fund-docs.vanguard.com/F0968.pdf')
    expect(code).toContain('holdings-daily-us-en-spy.xlsx')
    expect(code).toContain('holdings-daily-us-en-dia.xlsx')
    expect(code.match(/as of \d{2}-\w{3}-2026/g).length).toBeGreaterThanOrEqual(8)
  })
  it('VOO al 30-sep-2026 según Vanguard', () => {
    expect(fundHoldings('voo')).toMatchObject({ asOf: '2026-09-30', issuer: 'Vanguard' })
    expect(FUND_HOLDINGS.VOO.top.AAPL).toBe(7.4)
    expect(FUND_HOLDINGS.VOO.top.NVDA).toBe(8.4)
  })
  it('IVV e ITOT (iShares) y QQQ/QQQM (Invesco) al 16-dic-2026', () => {
    expect(fundHoldings('ivv')).toMatchObject({ asOf: '2026-12-16', issuer: 'iShares' })
    expect(fundHoldings('ITOT')).toMatchObject({ asOf: '2026-12-16', issuer: 'iShares' })
    expect(fundHoldings('QQQ')).toMatchObject({ asOf: '2026-12-16', issuer: 'Invesco' })
    expect(fundHoldings('QQQM')).toBe(fundHoldings('QQQ')) // mismo índice, misma lista
    expect(FUND_HOLDINGS.IVV.top.AAPL).toBe(7.92)
    expect(FUND_HOLDINGS.IVV.top.GOOGL).toBe(4.66) // 2,59 + 2,07
    expect(FUND_HOLDINGS.ITOT.top.AAPL).toBe(7.03)
    expect(FUND_HOLDINGS.QQQ.top.AAPL).toBe(8.37)
    expect(Object.keys(FUND_HOLDINGS.QQQ.top)).toHaveLength(10)
    const code = read('./xray.js')
    expect(code).toContain('https://www.ishares.com/us/products/239726/ishares-core-sp-500-etf')
    expect(code).toContain('https://www.ishares.com/us/products/239724/ishares-core-sp-total-us-stock-market-etf')
    expect(code).toContain('shareclasses/46090E103/holdings/fund')
  })
  it('fondos sin lista publicada no se inventan', () => {
    for (const t of ['XLK', 'SCHD', 'VGT']) expect(fundHoldings(t), t).toBe(null)
  })
  it('alias: las dos clases de Alphabet y de Berkshire son la misma empresa', () => {
    expect(companyKey('goog')).toBe('GOOGL')
    expect(companyKey('BRK.B')).toBe('BRK-B')
    expect(companyKey('AAPL')).toBe('AAPL')
    expect(companyName('AAPL')).toBe('Apple')
    expect(companyName('XYZ', { XYZ: 'Xyz Corp.' })).toBe('Xyz Corp.')
    expect(companyName('XYZ')).toBe('XYZ')
  })
})

describe('xray: cuenta', () => {
  it('demo: Apple 23 % = 19 % directo + 4 % vía VOO; Microsoft 14 %; cripto aparte', () => {
    const e = companyExposure(demoInvestRows())
    expect(e.total).toBe(12500)
    const [a, m, n] = e.companies
    expect(a.key).toBe('AAPL')
    expect(a.direct).toBe(2400)
    expect(a.via.VOO).toBeCloseTo(6600 * 0.074, 6)
    expect(a.share).toBeCloseTo((2400 + 488.4) / 12500, 6)
    expect(m.key).toBe('MSFT')
    expect(m.usd).toBeCloseTo(1400 + 6600 * 0.058, 6)
    expect(n.key).toBe('NVDA')
    expect(n.direct).toBe(0)
    expect(e.groups.crypto).toBe(2100)
    expect(e.groups.fundRest).toBeCloseTo(6600 * (1 - 0.405), 6) // la lista suma 40,5 (la ficha redondea el total a 40,6)
    expect(e.lookedThrough).toEqual(['VOO'])
    expect(e.asOf).toBe('2026-09-30')
    // Todo suma el total.
    const sum = e.companies.reduce((x, c) => x + c.usd, 0) + Object.values(e.groups).reduce((x, v) => x + v, 0)
    expect(sum).toBeCloseTo(12500, 6)
    expect(topConcentration(e).key).toBe('AAPL')
    expect(companyParts(a, e.total).map(p => p.fund)).toEqual([null, 'VOO'])
  })
  it('un fondo que no está en la tabla va a "Otros fondos"; bonos y otros, aparte', () => {
    const e = companyExposure([
      { t: 'SCHD', type: 'ETF', valueUsd: 500 }, { t: 'BND', type: 'ETF', valueUsd: 300 },
      { t: 'GOOG', type: 'Stock', valueUsd: 100, name: 'Alphabet Inc.' }, { t: 'GLD', type: 'Otro', valueUsd: 100 },
    ])
    expect(e.groups.otherFunds).toBe(500)
    expect(e.groups.fixedIncome).toBe(300)
    expect(e.groups.other).toBe(100)
    expect(e.companies).toHaveLength(1)
    expect(e.companies[0].key).toBe('GOOGL')
    expect(e.lookedThrough).toEqual([])
    expect(e.asOf).toBe(null)
  })
  it('QQQ mira por dentro con la lista de Invesco; el resto del fondo queda aparte', () => {
    const e = companyExposure([{ t: 'QQQ', type: 'ETF', valueUsd: 1000 }, { t: 'IVV', type: 'ETF', valueUsd: 1000 }])
    expect(e.groups.otherFunds).toBe(0)
    expect(e.lookedThrough).toEqual(['IVV', 'QQQ'])
    expect(e.asOf).toBe('2026-12-16')
    expect(e.companies.find(c => c.key === 'AAPL').usd).toBeCloseTo(83.7 + 79.2, 6)
    expect(e.companies.find(c => c.key === 'SPCX').via).toEqual({ QQQ: expect.any(Number) })
    const sum = e.companies.reduce((x, c) => x + c.usd, 0) + Object.values(e.groups).reduce((x, v) => x + v, 0)
    expect(sum).toBeCloseTo(2000, 6)
  })
  it('dos fondos suman a la misma empresa y la fecha es la más vieja', () => {
    const e = companyExposure([{ t: 'VOO', type: 'ETF', valueUsd: 1000 }, { t: 'SPY', type: 'ETF', valueUsd: 1000 }])
    const apple = e.companies.find(c => c.key === 'AAPL')
    expect(apple.usd).toBeCloseTo(74 + 79, 6)
    expect(Object.keys(apple.via).sort()).toEqual(['SPY', 'VOO'])
    expect(e.asOf).toBe('2026-09-30')
  })
  it('concentración solo sobre el 10 %', () => {
    expect(topConcentration({ companies: [{ key: 'A', share: 0.1 }] })).toBe(null)
    expect(topConcentration({ companies: [{ key: 'A', share: 0.11 }] }).key).toBe('A')
    expect(topConcentration({ companies: [] })).toBe(null)
  })
})

describe('xray: vista recordada', () => {
  beforeEach(() => {
    const mem = new Map()
    vi.stubGlobal('localStorage', { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) })
  })
  afterEach(() => vi.unstubAllGlobals())
  it('tipo, sector o empresa; cualquier otra cosa vuelve a tipo', () => {
    expect(ALLOC_VIEWS).toEqual(['type', 'sector', 'company'])
    expect(readAllocView3()).toBe('type')
    saveAllocView3('company')
    expect(readAllocView3()).toBe('company')
    saveAllocView3('otra')
    expect(readAllocView3()).toBe('type')
  })
})

describe('CompanyView y chips', () => {
  const html = renderToStaticMarkup(h(CompanyView, { rows: demoInvestRows(), pct: (f) => `${Math.round(f * 100)} %`, date: (d) => d }))
  it('título, Apple primero con su desglose, concentración, grupos y fuente con fecha', () => {
    expect(html).toContain('Tus 10 empresas más grandes, contando lo que hay dentro de tus fondos')
    expect(html.indexOf('data-company="AAPL"')).toBeLessThan(html.indexOf('data-company="MSFT"'))
    expect(html).toContain('19 % directo + 4 % vía VOO')
    expect(html).toContain('todo vía VOO')
    expect(html).toContain('Apple pesa el 23 % del valor de tus posiciones, contando lo que hay dentro de tus fondos.')
    expect(html).toContain('data-group="fundRest"')
    expect(html).toContain('data-group="crypto"')
    expect(html).toContain('VOO (Vanguard, al 2026-09-30)')
    expect((html.match(/data-company=/g) || []).length).toBe(10)
  })
  it('sin empresas: lo dice, sin inventar', () => {
    const none = renderToStaticMarkup(h(CompanyView, { rows: [{ t: 'SCHD', type: 'ETF', valueUsd: 10 }], pct: () => '100 %', date: (d) => d }))
    expect(none).toContain('Todavía no hay empresas para mostrar')
    expect(none).not.toContain('data-company=')
  })
  it('tres chips: Por tipo, Por sector, Por empresa', () => {
    const { t } = ptFor('es')
    const chips = renderToStaticMarkup(h(ViewChips, { view: 'company', onChange: () => {}, t }))
    expect(chips).toMatch(/aria-pressed="true"[^>]*>Por empresa</)
    expect((chips.match(/<button /g) || []).length).toBe(3)
  })
  it('textos en 4 idiomas, sin consejos de compra o venta', () => {
    const keys = Object.keys(es).filter(k => k.startsWith('invest.xray.'))
    const buySell = /\b(compra|vende|comprar|vender|buy|sell|kaufen|verkaufen|deberías|should|sollten|recomend|recommend|empfehl|conviene|reduce|reducir)\b/i
    for (const d of [es, en, pt, de]) for (const k of keys) {
      expect(d[k], k).toBeTruthy()
      expect(buySell.test(d[k]), `${k}: ${d[k]}`).toBe(false)
    }
  })
})
