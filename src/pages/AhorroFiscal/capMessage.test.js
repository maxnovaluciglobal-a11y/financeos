import { describe, it, expect } from 'vitest'
import { capMessage } from './capMessage.js'

describe('M7 (barrido 2, 16-dic): la línea del tope no promete beneficio sin impuesto', () => {
  it('tasa marginal 0 %: no hay ahorro que prometer', () => {
    expect(capMessage({ faltaParaTope: 8232160, tope: 8232160, marginal: 0 }).key).toBe('ahorroFiscal.noTaxNow')
  })
  it('sin aporte cargado: "hasta {cap}", sin repetir la cifra', () => {
    expect(capMessage({ faltaParaTope: 100, tope: 100, marginal: 0.19 })).toEqual({ key: 'ahorroFiscal.canContributeUpTo', vars: { cap: 100 } })
  })
  it('con aporte parcial y tope alcanzado, como antes', () => {
    expect(capMessage({ faltaParaTope: 40, tope: 100, marginal: 0.19 })).toEqual({ key: 'ahorroFiscal.canContributeMore', vars: { amt: 40, cap: 100 } })
    expect(capMessage({ faltaParaTope: 0, tope: 100, marginal: 0 }).key).toBe('ahorroFiscal.capReached')
  })
})
