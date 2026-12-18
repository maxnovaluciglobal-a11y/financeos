// Fase 2 · 2.2 (benchmark LatAm P3): moneda por movimiento y «tu tasa».
import { describe, it, expect } from 'vitest'
import {
  pairKey, currencyChoices, isForeign, toMain, fxFields, withoutFx, fxOptions, fxLoaders,
  resolveFx, fxPrefsPatch, fmtRateNumber,
} from './fx.js'
import { CACHE_KEYS } from './refRate.js'
import { monthLeft } from './monthLeft.js'

const VE = JSON.stringify({ oficial: 52.3, paralelo: 61.1, paraleloDisponible: true, ts: 10, at: 1000, paraleloAt: 900, source: 'api' })
const AR = JSON.stringify({ oficial: 1510, blue: 1545, mep: 1521.6, ts: 10, at: 2000, source: 'api' })
const FIX = JSON.stringify({ rates: { USD: 1, COP: 4000, EUR: 0.9, VES: 50 }, ts: 3000, source: 'fixer' })
const reader = (map) => (k) => map[k] ?? null
const all = reader({ [CACHE_KEYS.VE]: VE, [CACHE_KEYS.AR]: AR, [CACHE_KEYS.FIXER]: FIX })

describe('fx: lo básico', () => {
  it('par, selector y conversión', () => {
    expect(pairKey('usd', 'ves')).toBe('USD/VES')
    expect(currencyChoices('COP')[0]).toBe('COP')
    expect(currencyChoices('COP').filter(c => c === 'COP')).toHaveLength(1)
    expect(currencyChoices('GBP')).toContain('USD')
    expect(toMain(12, 52.3, 2)).toBe(627.6)
    expect(toMain(10, 4000, 0)).toBe(40000)
    expect(toMain(0, 52.3)).toBe(0)
    expect(toMain(5, 0)).toBe(0)
  })
  it('un movimiento viejo (sin campos) está en la moneda principal', () => {
    expect(isForeign({ amount: 100 })).toBe(false)
    const rec = { amount: 627.6, ...fxFields({ origAmount: 12, currency: 'usd', fx: { rate: 52.3, source: 'bcv', at: 1000 } }) }
    expect(rec).toMatchObject({ origAmount: 12, origCurrency: 'USD', fxRate: 52.3, fxSource: 'bcv', fxAt: 1000 })
    expect(isForeign(rec)).toBe(true)
    expect(withoutFx(rec)).toEqual({ amount: 627.6 })
  })
  it('las cuentas siguen sumando `amount` (ya convertido)', () => {
    const expenses = [
      { id: 1, date: '2026-12-02', amount: 1000 },
      { id: 2, date: '2026-12-03', amount: 627.6, ...fxFields({ origAmount: 12, currency: 'USD', fx: { rate: 52.3 } }) },
    ]
    expect(monthLeft({ incomes: [], expenses, month: '2026-12' }).spent).toBe(1627.6)
  })
})

describe('fx: tasas consultadas (caché de los loaders)', () => {
  it('VE: BCV y paralelo, con su fecha; también al revés (cuenta en US$)', () => {
    expect(fxOptions('USD', 'VES', all)).toEqual([{ source: 'bcv', rate: 52.3, at: 1000 }, { source: 'paralelo', rate: 61.1, at: 900 }])
    const inv = fxOptions('VES', 'USD', all)
    expect(inv[0].source).toBe('bcv')
    expect(inv[0].rate).toBeCloseTo(1 / 52.3, 10)
  })
  it('AR: oficial, blue y MEP', () => {
    expect(fxOptions('USD', 'ARS', all).map(o => o.source)).toEqual(['oficial', 'blue', 'mep'])
  })
  it('el resto: la de referencia, cruzada por el US$', () => {
    expect(fxOptions('EUR', 'COP', all)).toEqual([{ source: 'fixer', rate: 4000 / 0.9, at: 3000 }])
    expect(fxOptions('USD', 'COP', all)).toEqual([{ source: 'fixer', rate: 4000, at: 3000 }])
  })
  it('sin consulta, o con el respaldo fijo, no hay tasas: nunca se inventan', () => {
    expect(fxOptions('USD', 'VES', reader({}))).toEqual([])
    expect(fxOptions('USD', 'VES', reader({ [CACHE_KEYS.VE]: JSON.stringify({ oficial: 771, source: 'fallback' }) }))).toEqual([])
    expect(fxOptions('USD', 'USD', all)).toEqual([])
    expect(fxOptions('USD', 'VES', reader({ [CACHE_KEYS.VE]: JSON.stringify({ oficial: 52, paralelo: null, paraleloDisponible: false, ts: 1, source: 'api' }) })).map(o => o.source)).toEqual(['bcv'])
  })
  it('loaders por par', () => {
    expect(fxLoaders('USD', 'VES')).toEqual(['ve'])
    expect(fxLoaders('ARS', 'USD')).toEqual(['ar'])
    expect(fxLoaders('EUR', 'COP')).toEqual(['fixer'])
    expect(fxLoaders('COP', 'COP')).toEqual([])
  })
})

describe('fx: «tu tasa»', () => {
  const ve = { currency: 'VES', country: 'VE' }
  const opts = fxOptions('USD', 'VES', all)
  it('por defecto, la BCV (VE) o el oficial (AR)', () => {
    expect(resolveFx(ve, 'USD', opts)).toEqual(opts[0])
    expect(resolveFx({ currency: 'ARS' }, 'USD', fxOptions('USD', 'ARS', all)).source).toBe('oficial')
    expect(resolveFx({ currency: 'COP' }, 'EUR', fxOptions('EUR', 'COP', all)).source).toBe('fixer')
  })
  it('la elegida por la persona manda (paralelo, MEP o la suya)', () => {
    const s1 = { ...ve, fxPrefs: fxPrefsPatch(ve, 'USD', { source: 'paralelo' }) }
    expect(s1.fxPrefs).toEqual({ 'USD/VES': { source: 'paralelo' } })
    expect(resolveFx(s1, 'USD', opts).rate).toBe(61.1)
    const s2 = { ...ve, fxPrefs: fxPrefsPatch(s1, 'USD', { source: 'manual', rate: 55, at: 5 }) }
    expect(resolveFx(s2, 'USD', [])).toEqual({ source: 'manual', rate: 55, at: 5 })
  })
  it('para el US$ sin elección, la fuente de la tasa de referencia del Inicio', () => {
    const s = { ...ve, usdRate: 60, usdRateAt: 800, usdRateSource: 'paralelo' }
    expect(resolveFx(s, 'USD', opts).rate).toBe(61.1) // misma fuente, valor más nuevo
    expect(resolveFx(s, 'USD', [])).toEqual({ source: 'paralelo', rate: 60, at: 800 })
    expect(resolveFx({ ...ve, usdRate: 58, usdRateAt: 1, usdRateSource: 'manual' }, 'USD', opts)).toEqual({ source: 'manual', rate: 58, at: 1 })
  })
  it('sin nada consultado ni escrito: null (la persona escribe la suya)', () => {
    expect(resolveFx(ve, 'USD', [])).toBe(null)
    expect(resolveFx(ve, 'VES', opts)).toBe(null)
  })
  it('la tasa como texto no pierde precisión bajo 1', () => {
    expect(fmtRateNumber(52.3, 'es-VE')).toBe('52,30')
    expect(fmtRateNumber(1510, 'es-AR')).toBe('1.510,00')
    expect(fmtRateNumber(1 / 52.3, 'es-VE')).toBe('0,01912')
    expect(fmtRateNumber(0, 'es-VE')).toBe('')
  })
})
