import { describe, it, expect } from 'vitest'
import {
  COUNTRY_CURRENCY, toolCurrencyFor, dataCurrencyOf, canPrefillFrom, prefillRecords, safePct, canSaveToolRate, offerableFreshRate,
} from './toolPrefill.js'
import { annualIncomeEstimate } from './annualIncome.js'
import { autofillGastos, getDeduccionesConfig } from './deduccionesEngine.js'

// Sofía (demo es/pt) lleva sus montos en COP; cambiar el país en Ajustes no
// cambia la moneda. Ninguna herramienta de otro país puede leerlos.
const sofia = { country: 'PE', currency: 'COP' }
const incomes = [
  { date: '2026-11-05', amount: 4_280_000, category: 'Sueldo' },
  { date: '2026-10-05', amount: 4_280_000, category: 'Sueldo' },
]
const expenses = [{ date: '2026-03-01', amount: 2_315_000, category: 'Salud' }]

describe('toolPrefill — regla de precarga por moneda', () => {
  it('cada país con herramienta tiene su moneda', () => {
    expect(toolCurrencyFor('cl')).toBe('CLP')
    expect(toolCurrencyFor('PE')).toBe('PEN')
    expect(toolCurrencyFor('DE')).toBe('EUR')
    expect(toolCurrencyFor('MX')).toBe('MXN')
    expect(toolCurrencyFor('AR')).toBe('ARS')
    expect(toolCurrencyFor('VE')).toBe('VES')
    expect(toolCurrencyFor('XX')).toBeNull()
    expect(Object.isFrozen(COUNTRY_CURRENCY)).toBe(true)
  })

  it('solo precarga si la moneda de los datos es la de la herramienta', () => {
    expect(canPrefillFrom('EUR', 'EUR')).toBe(true)
    expect(canPrefillFrom('eur', 'EUR')).toBe(true)
    expect(canPrefillFrom('COP', 'PEN')).toBe(false)
    expect(canPrefillFrom('COP', 'EUR')).toBe(false)
    expect(canPrefillFrom('', 'EUR')).toBe(false)
    expect(canPrefillFrom('EUR', null)).toBe(false)
  })

  it('sin moneda guardada vale el default de la app (CLP)', () => {
    expect(dataCurrencyOf({})).toBe('CLP')
    expect(dataCurrencyOf(undefined)).toBe('CLP')
    expect(dataCurrencyOf({ currency: 'usd' })).toBe('USD')
  })

  it('moneda distinta → sin registros (la herramienta arranca vacía)', () => {
    expect(prefillRecords(incomes, sofia, 'PEN')).toEqual([])
    expect(prefillRecords(expenses, { ...sofia, country: 'DE' }, 'EUR')).toEqual([])
    expect(prefillRecords(incomes, sofia, undefined)).toEqual([])
  })

  it('misma moneda → los registros pasan', () => {
    expect(prefillRecords(incomes, { currency: 'COP' }, 'COP')).toHaveLength(2)
    expect(prefillRecords(null, { currency: 'COP' }, 'COP')).toEqual([])
  })

  it('un registro con su propia moneda distinta queda afuera', () => {
    const mixed = [{ amount: 10, currency: 'USD' }, { amount: 20, currency: 'VES' }, { amount: 30 }, null]
    expect(prefillRecords(mixed, { currency: 'VES' }, 'VES').map(r => r.amount)).toEqual([20, 30])
  })

  it('Sofía con el país en México: Ahorro fiscal y RESICO no ven sus pesos colombianos', () => {
    const own = prefillRecords(incomes, { country: 'MX', currency: 'COP' }, 'MXN')
    expect(annualIncomeEstimate(own, '2026-11')).toEqual({ amount: 0, months: 0 })
  })

  it('Sofía con el país en Perú: Deducciones arranca con gastos en cero', () => {
    const config = getDeduccionesConfig('PE')
    const g = autofillGastos(config, prefillRecords(expenses, sofia, config.moneda), '2026')
    expect(Object.values(g).every(v => v === 0)).toBe(true)
  })

  it('Steuer: con COP no hay Werbungskosten precargados (antes "55712 %")', () => {
    const config = getDeduccionesConfig('DE')
    const cop = [{ date: '2026-02-01', amount: 6_992_000, category: 'Vivienda' }, { date: '2026-02-02', amount: 372_000, category: 'Educación' }]
    const g = autofillGastos(config, prefillRecords(cop, { country: 'DE', currency: 'COP' }, config.moneda), '2026')
    const total = Object.values(g).reduce((s, v) => s + v, 0)
    expect(total).toBe(0)
    // Sin la regla, esos pesos entraban como euros.
    const raw = Object.values(autofillGastos(config, cop, '2026')).reduce((s, v) => s + v, 0)
    expect(raw).toBeGreaterThan(1230)
    expect(safePct(total, 1230)).toBe(0)
  })
})

describe('safePct', () => {
  it('calcula el porcentaje normal', () => {
    expect(safePct(615, 1230)).toBe(50)
    expect(safePct(2460, 1230)).toBe(200)
  })
  it('base cero, negativa o no numérica → 0, nunca NaN ni Infinity', () => {
    expect(safePct(5, 0)).toBe(0)
    expect(safePct(5, -1)).toBe(0)
    expect(safePct(5, 'x')).toBe(0)
    expect(safePct(undefined, 10)).toBe(0)
    expect(safePct(Infinity, 10)).toBe(0)
  })
})

// M3 (ronda 3, 1-dic-2026): "Usar" de Multimoneda/Multidólar guardaba Bs o ARS
// por US$ como tasa de una cuenta en otra moneda.
describe('tasa nueva de las herramientas VE/AR: solo se ofrece y guarda con la misma moneda', () => {
  const fresh = { rate: 120, source: 'bcv', at: '2026-12-01' }
  it('cuenta en VES: Multimoneda ofrece y guarda; Multidólar (ARS) no', () => {
    const s = { currency: 'VES', country: 'VE' }
    expect(canSaveToolRate(s, 'VES')).toBe(true)
    expect(offerableFreshRate(fresh, s, 'VES')).toBe(fresh)
    expect(offerableFreshRate(fresh, s, 'ARS')).toBe(null)
  })
  it('cuenta en COP con el país en VE o AR: no se ofrece ni se guarda', () => {
    for (const country of ['VE', 'AR']) {
      const s = { currency: 'COP', country }
      expect(canSaveToolRate(s, 'VES')).toBe(false)
      expect(canSaveToolRate(s, 'ARS')).toBe(false)
      expect(offerableFreshRate(fresh, s, 'VES')).toBe(null)
      expect(offerableFreshRate(fresh, s, 'ARS')).toBe(null)
    }
  })
  it('cuenta en USD: tampoco (la tasa sería Bs por US$ en una cuenta en dólares)', () => {
    expect(offerableFreshRate(fresh, { currency: 'USD', country: 'VE' }, 'VES')).toBe(null)
    expect(offerableFreshRate(null, { currency: 'VES' }, 'VES')).toBe(null)
  })
})
