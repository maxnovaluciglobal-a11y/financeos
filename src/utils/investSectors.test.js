import { describe, it, expect, beforeEach } from 'vitest'
import {
  SECTORS, FUND_SECTORS, SECTOR_FUNDS, STOCK_SECTORS, fundSectors, stockSector,
  sectorExposure, sectorSlices, topExposure, readAllocView, saveAllocView, ALLOC_VIEW_KEY,
} from './investSectors.js'
import { demoInvestRows } from '../demo/demoInvest.js'
import { sampleFundamentals } from '../demo/demoInvestAsset.js'

// Node sin DOM: un localStorage mínimo para la preferencia de vista.
const mem = new Map()
globalThis.localStorage = globalThis.localStorage || { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }

const sum = (w) => Object.values(w).reduce((a, v) => a + v, 0)
const row = (t, type, valueUsd) => ({ t, type, valueUsd })

describe('tabla de fondos', () => {
  it('cada fondo suma 100 con 1 decimal, solo sectores conocidos y fecha', () => {
    for (const [t, f] of Object.entries(FUND_SECTORS)) {
      expect(Math.round(sum(f.w) * 10) / 10, t).toBe(100)
      for (const [k, v] of Object.entries(f.w)) {
        expect(SECTORS, `${t} ${k}`).toContain(k)
        expect(Math.round(v * 10) / 10, `${t} ${k}`).toBe(v)
        expect(v).toBeGreaterThan(0)
      }
      expect(f.asOf, t).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(['GICS', 'ICB']).toContain(f.scheme)
    }
  })
  it('cubre los fondos amplios pedidos', () => {
    for (const t of ['VOO', 'SPY', 'IVV', 'SPLG', 'SPYM', 'VTI', 'ITOT', 'QQQ', 'QQQM', 'VT', 'VXUS', 'VEA', 'VWO', 'DIA']) {
      expect(fundSectors(t), t).not.toBeNull()
    }
    expect(fundSectors('voo')).toBe(FUND_SECTORS.VOO)
  })
  it('los fondos de un sector van enteros a ese sector, sin fecha', () => {
    for (const f of Object.values(SECTOR_FUNDS)) { expect(sum(f.w)).toBe(100); expect(f.asOf).toBeNull() }
  })
  it('el mapa fijo de acciones usa solo claves de sector', () => {
    for (const k of Object.values(STOCK_SECTORS)) expect(SECTORS).toContain(k)
    expect(STOCK_SECTORS.GOOGL).toBe('communication')
    expect(STOCK_SECTORS.META).toBe('communication')
  })
})

describe('stockSector', () => {
  it('prefiere los fundamentales y cae al mapa fijo', () => {
    expect(stockSector('XYZ', { sector: 'Health Care' })).toBe('healthcare')
    expect(stockSector('AAPL', null)).toBe('technology')
    expect(stockSector('AAPL', { sector: 'Rubro raro' })).toBe('technology')
    expect(stockSector('ZZZZ', null)).toBeNull()
  })
})

describe('sectorExposure (mirar dentro)', () => {
  it('reparte un fondo, suma acciones y separa la cripto', () => {
    const rows = [row('VOO', 'ETF', 1000), row('AAPL', 'Stock', 500), row('BTC-USD', 'Crypto', 500)]
    const exp = sectorExposure(rows)
    expect(exp.total).toBe(2000)
    const g = Object.fromEntries(exp.groups.map(x => [x.key, x]))
    expect(g.technology.usd).toBeCloseTo(1000 * 0.397 + 500, 6)
    expect(g.technology.funds).toEqual({ VOO: expect.closeTo(397, 6) })
    expect(g.crypto.usd).toBe(500)
    expect(g.financial.usd).toBeCloseTo(114, 6)
    expect(exp.groups[0].key).toBe('technology')
    expect(sum(Object.fromEntries(exp.groups.map(x => [x.key, x.share])))).toBeCloseTo(1, 9)
    expect(exp.lookedThrough).toEqual(['VOO'])
    expect(exp.asOf).toBe(FUND_SECTORS.VOO.asOf)
  })
  it('un fondo desconocido va a "Otros fondos" y no se adivina', () => {
    const exp = sectorExposure([row('ABCD', 'ETF', 300), row('GLD', 'ETF', 100)])
    expect(exp.groups).toEqual([expect.objectContaining({ key: 'otherFunds', usd: 400, share: 1 })])
    expect(exp.lookedThrough).toEqual([])
    expect(exp.asOf).toBeNull()
  })
  it('bonos a renta fija (lista fija o rubro de la fuente); cripto cotizada a cripto', () => {
    const exp = sectorExposure([row('BND', 'ETF', 100), row('XBND', 'ETF', 100), row('IBIT', 'ETF', 50)], { fundamentals: { XBND: { industry: 'Intermediate Core Bond' } } })
    const g = Object.fromEntries(exp.groups.map(x => [x.key, x.usd]))
    expect(g).toEqual({ fixedIncome: 200, crypto: 50 })
  })
  it('respaldos: acción sin sector, tipo Otro, filas sin valor; la fecha es la más vieja', () => {
    const exp = sectorExposure([
      row('ZZZZ', 'Stock', 100), row('CASA', 'Otro', 50), row('NOPX', 'Stock', null),
      row('SPY', 'ETF', 100), row('VT', 'ETF', 100), row('XLK', 'ETF', 100),
    ])
    const g = Object.fromEntries(exp.groups.map(x => [x.key, x]))
    expect(g.otherStocks.usd).toBe(100)
    expect(g.other.usd).toBe(50)
    expect(exp.total).toBe(450)
    expect(exp.asOf).toBe('2026-09-30')
    expect(exp.lookedThrough).toEqual(['SPY', 'VT'])
    expect(g.technology.funds.XLK).toBeUndefined() // XLK no se "mira": es todo tecnología
  })
  it('un ETF de la tabla cargado como acción se mira igual por dentro', () => {
    const exp = sectorExposure([row('QQQ', 'Stock', 100)])
    expect(exp.groups[0]).toMatchObject({ key: 'technology', usd: expect.closeTo(61.7, 6) })
  })
  it('sin filas', () => {
    expect(sectorExposure([])).toEqual({ total: 0, groups: [], lookedThrough: [], asOf: null })
    expect(topExposure(sectorExposure([]))).toBeNull()
  })
})

describe('sectorSlices y topExposure', () => {
  it('top 4 + "rest"; con 5 grupos o menos, todos con su nombre', () => {
    const exp = sectorExposure([row('VOO', 'ETF', 1000)])
    const sl = sectorSlices(exp.groups)
    expect(sl).toHaveLength(5)
    expect(sl[4].key).toBe('rest')
    expect(sl.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 9)
    expect(sl.slice(0, 4).map(x => x.key)).toEqual(['technology', 'financial', 'communication', 'healthcare'])
    const few = sectorExposure([row('AAPL', 'Stock', 1), row('BTC-USD', 'Crypto', 1)])
    expect(sectorSlices(few.groups).map(x => x.key)).not.toContain('rest')
  })
  it('nombra un fondo solo si suma a la mayor exposición', () => {
    expect(topExposure(sectorExposure([row('VOO', 'ETF', 100), row('AAPL', 'Stock', 100)]))).toMatchObject({ key: 'technology', funds: ['VOO'] })
    expect(topExposure(sectorExposure([row('BTC-USD', 'Crypto', 900), row('VOO', 'ETF', 100)]))).toMatchObject({ key: 'crypto', funds: [] })
  })
})

describe('demo', () => {
  it('reparto del ejemplo: VOO por dentro + AAPL + MSFT + BTC', () => {
    const rows = demoInvestRows()
    const fundamentals = Object.fromEntries(rows.map(r => [r.t, sampleFundamentals(r.t)]))
    const exp = sectorExposure(rows, { fundamentals })
    const top = topExposure(exp)
    expect(top.key).toBe('technology')
    expect(top.funds).toEqual(['VOO'])
    expect(top.share).toBeCloseTo((6600 * 0.397 + 2400 + 1400) / 12500, 6)
    expect(exp.groups[1]).toMatchObject({ key: 'crypto', share: 2100 / 12500 })
  })
})

describe('preferencia de vista', () => {
  beforeEach(() => localStorage.removeItem(ALLOC_VIEW_KEY))
  it('por tipo por defecto; recuerda "sector"', () => {
    expect(readAllocView()).toBe('type')
    saveAllocView('sector')
    expect(readAllocView()).toBe('sector')
    saveAllocView('otra')
    expect(readAllocView()).toBe('type')
  })
})
