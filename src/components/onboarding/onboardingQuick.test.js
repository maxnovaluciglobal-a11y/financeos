// Onboarding corto (1.3): 3 preguntas (país, ingreso, primer gasto) y el Inicio.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseIncomeAmount } from './incomeAmount.js'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'

const src = readFileSync(new URL('../Onboarding.jsx', import.meta.url), 'utf8')

describe('parseIncomeAmount', () => {
  it('miles y decimales según la moneda', () => {
    expect(parseIncomeAmount('1.200.000', 0)).toBe(1200000)
    expect(parseIncomeAmount('$ 850,000', 0)).toBe(850000)
    expect(parseIncomeAmount('2.500,50', 2)).toBe(2500.5)
    expect(parseIncomeAmount('2,500.5', 2)).toBe(2500.5)
    expect(parseIncomeAmount('1.500', 2)).toBe(1500)
    expect(parseIncomeAmount('', 2)).toBe(0)
    expect(parseIncomeAmount('abc', 0)).toBe(0)
  })
})

describe('onboarding · primer valor en menos de un minuto', () => {
  it('3 pasos: país, ingreso (opcional) y primer gasto con el alta rápida', () => {
    expect(src).toMatch(/const TOTAL = 3/)
    expect(src).toMatch(/t\('onb3\.income\.title'\)/)
    expect(src).toMatch(/t\('onb3\.income\.variable'\)/)
    expect(src).toMatch(/<QuickAddForm defaultType="expense"/)
    // «¿Trabajas por tu cuenta?» sale del flujo (sigue en Ajustes › Plantillas).
    expect(src).not.toMatch(/onboarding\.v2\.selfEmployed/)
  })
  it('el ingreso no se anota dos veces al volver atrás', () => {
    expect(src).toMatch(/savedIncome && updateIncome/)
  })
  it('el cierre muestra el disponible con la cuenta única (monthLeft) y solo con la prueba ofrecible', () => {
    expect(src).toMatch(/monthLeft\(/)
    expect(src).toMatch(/if \(showTrial\) setClosing\(true\)/)
  })
  it('textos en los 4 idiomas, mismas claves', () => {
    const keys = Object.keys(es).sort()
    for (const d of [en, pt, de]) expect(Object.keys(d).sort()).toEqual(keys)
  })
})
