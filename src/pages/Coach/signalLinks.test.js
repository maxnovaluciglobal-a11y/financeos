// Señales del mes (texto-ux, 30-nov-2026): cada acción es un botón corto que
// lleva a su pantalla; los plurales "(s)" pasan a .one/.many; la nota de cálculo
// se pliega y abre con un toque.
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { COACH_RULES, evaluateCoach, pl } from '../../data/coachRules.js'
import { SIGNAL_LINKS, signalLink } from './signalLinks.js'
import HowCalc from './HowCalc.jsx'
import { es } from '../../i18n/es.js'
import { en } from '../../i18n/en.js'
import { pt } from '../../i18n/pt.js'
import { de } from '../../i18n/de.js'

const LANGS = { es, en, pt, de }
const words = (s) => s.trim().split(/\s+/).length

describe('signalLinks', () => {
  it('cada regla con acción tiene botón; los ids existen', () => {
    const ids = COACH_RULES.map(r => r.id)
    for (const id of Object.keys(SIGNAL_LINKS)) expect(ids).toContain(id)
  })
  it('sin acción no hay botón', () => {
    expect(signalLink({ id: 'goals_good', action: null })).toBeNull()
    expect(signalLink({ id: 'budget_exceeded', action: 'x' })).toEqual({ page: 'budgets', key: 'coach.go.budgets' })
    // Barrido 16-dic (P11): el flujo positivo lleva a Cierre del mes, no a Metas.
    expect(signalLink({ id: 'cashflow_positive', action: 'x' })).toEqual({ page: 'cashflow', key: 'coach.go.flow' })
  })
  it('los rótulos existen en los 4 idiomas y tienen 2 o 3 palabras', () => {
    for (const { key } of Object.values(SIGNAL_LINKS)) {
      for (const [lang, d] of Object.entries(LANGS)) {
        expect(d[key], `${lang} ${key}`).toBeTruthy()
        expect(words(d[key]), `${lang} ${key}`).toBeLessThanOrEqual(3)
      }
    }
  })
  it('todas las reglas que hoy disparan con acción tienen destino', () => {
    const m = { monthlyIncome: 1000, monthlyExpense: 900, balance: -100, savingsRate: -0.1, subscriptionRatio: 0.2, subscriptionCount: 3,
      subscriptionMonthly: 200, budgetsExceeded: 2, budgetsNearLimit: 0, debtLoad: 0.5, debtMonthlyPayments: 500,
      emergencyFundMonths: 0, goalsStalled: 2, goalsOnTrack: 0, daysSinceBackup: 40, sym: '$' }
    for (const s of evaluateCoach(m)) if (s.action) expect(signalLink(s), s.id).not.toBeNull()
  })
})

describe('plurales reales en las señales', () => {
  it('pl elige .one o .many', () => {
    expect(pl('cr.goalsWarn.title', 1)).toBe('cr.goalsWarn.title.one')
    expect(pl('cr.goalsWarn.title', 2)).toBe('cr.goalsWarn.title.many')
    expect(pl('cr.emWarn.msg', 0.6)).toBe('cr.emWarn.msg.many')
  })
  it('las claves .one/.many existen y no quedan "(s)" en las señales', () => {
    const bases = ['cr.subsInfo.msg', 'cr.budExceeded.title', 'cr.budExceeded.msg', 'cr.budNear.title', 'cr.budNear.msg',
      'cr.emWarn.msg', 'cr.goalsWarn.title', 'cr.goalsWarn.msg', 'cr.goalsGood.msg']
    for (const [lang, d] of Object.entries(LANGS)) {
      for (const b of bases) {
        for (const f of ['one', 'many']) {
          const v = d[`${b}.${f}`]
          expect(v, `${lang} ${b}.${f}`).toBeTruthy()
          expect(v, `${lang} ${b}.${f}`).not.toMatch(/\(\w{1,3}\)/)
        }
        expect(d[b], `${lang} ${b} (vieja)`).toBeUndefined()
      }
    }
  })
  it('la señal de presupuestos dice "2 presupuestos pasaron su límite" en español', () => {
    const s = evaluateCoach({ budgetsExceeded: 2, budgetsNearLimit: 0, sym: '$' }).find(x => x.id === 'budget_exceeded')
    expect(s.title).toBe('2 presupuestos pasaron su límite')
  })
})

describe('HowCalc', () => {
  it('cerrado por defecto: botón con aria-expanded y cuerpo oculto', () => {
    const html = renderToStaticMarkup(createElement(HowCalc, { label: '¿Cómo se calcula?' }, createElement('p', null, 'detalle')))
    expect(html).toContain('aria-expanded="false"')
    expect(html).toMatch(/<div id="[^"]+" class="[^"]*" hidden="">/)
    expect(html).toContain('detalle')
    expect(html).toContain('¿Cómo se calcula?')
  })
})

describe('textos cortos de la cabecera de Presupuestos', () => {
  it('subtítulo de 8 palabras como máximo, sin mes, y la regla de inversión sigue en la hoja', () => {
    for (const [lang, d] of Object.entries(LANGS)) {
      expect(words(d['budgets.sub']), lang).toBeLessThanOrEqual(8)
      expect(d['budgets.sub'], lang).not.toContain('{month}')
      expect(d['budgets.invNote'], lang).toBeTruthy()
      expect(d['budgets.pace.today'], lang).toBeUndefined()
    }
  })
})
