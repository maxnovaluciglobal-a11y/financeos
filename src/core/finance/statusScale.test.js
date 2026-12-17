// F-10 (decisión de Walter, 18-dic-2026): una sola escala de 3 niveles en todo
// Finanzas, "Bien · Atención · Revisar", con los mismos colores (verde, ámbar,
// rojo). Señales del mes, Modo Profesional (pantalla y PDF), Presupuestos, el
// IQ Score y el fondo de emergencia hablan igual. Presupuestos conserva "Sobre
// el límite" solo como detalle (la fila del monto excedido), dentro de "Revisar".
import { describe, it, expect } from 'vitest'
import { es, en, pt, de } from '../../i18n/withSections.js'
import { SCORE_LEVELS } from '../../utils/financialScore.js'
import { LEVEL_COLOR, emergencyLevel } from './policy.js'
import { COACH_CONFIG, evaluateCoach } from '../../data/coachRules.js'
import { CATEGORY_STATE_TONE } from '../../utils/budgets.js'

const DICTS = { es, en, pt, de }
const SCALE = {
  es: ['Bien', 'Atención', 'Revisar'],
  en: ['Good', 'Attention', 'Review'],
  pt: ['Bem', 'Atenção', 'Revisar'],
  de: ['Gut', 'Achtung', 'Prüfen'],
}
// Cada etiqueta de estado de Finanzas y el nivel que nombra (0 Bien · 1 Atención · 2 Revisar).
const LABELS = {
  'score.ok': 0, 'score.attention': 1, 'score.risk': 2,
  'coach.sev.info': 0, 'coach.sev.attention': 1, 'coach.sev.warning': 2,
  'coach.section.info': 0, 'coach.section.attention': 1, 'coach.section.review': 2,
  'dash.sev.info': 0, 'dash.sev.attention': 1, 'dash.sev.warning': 2,
  'adv.status.green': 0, 'adv.status.yellow': 1, 'adv.status.red': 2,
  'apdf.status.green': 0, 'apdf.status.yellow': 1, 'apdf.status.red': 2,
  'budgets.state.ok': 0, 'budgets.state.near': 1, 'budgets.state.full': 1, 'budgets.state.over': 2,
  'budgets.cat.ok': 0, 'budgets.cat.warn': 1, 'budgets.cat.over': 2,
}
// Conteos: "<nivel>: {n}".
const COUNTS = { 'coach.badge.info': 0, 'coach.badge.attention': 1, 'coach.badge.review': 2 }

describe('escala única de estado en Finanzas (F-10)', () => {
  for (const [lang, d] of Object.entries(DICTS)) {
    it(`${lang}: toda etiqueta de estado es una de las 3 palabras, con su nivel`, () => {
      for (const [k, lvl] of Object.entries(LABELS)) expect(d[k], `${lang} ${k}`).toBe(SCALE[lang][lvl])
      for (const [k, lvl] of Object.entries(COUNTS)) expect(d[k], `${lang} ${k}`).toBe(`${SCALE[lang][lvl]}: {n}`)
      expect(d['apdf.signalsSummary']).toBe(`${SCALE[lang][0]}: {green} · ${SCALE[lang][1]}: {yellow} · ${SCALE[lang][2]}: {red}`)
    })
  }

  it('no quedan nombres viejos de la escala en ninguna etiqueta de estado', () => {
    const OLD = /saludable|prioridad|riesgo|en rango|para saber|información|cerca del límite|al límite|healthy|priority|\brisk\b|on track|good to know/i
    for (const d of Object.values(DICTS)) for (const k of [...Object.keys(LABELS), ...Object.keys(COUNTS), 'apdf.signalsSummary']) expect(d[k], k).not.toMatch(OLD)
  })

  it('"Sobre el límite" queda como detalle de Presupuestos', () => {
    expect(es['budgets.col.over']).toBe('Sobre el límite')
  })

  it('mismos colores: verde, ámbar y rojo en el IQ, las barras y las señales', () => {
    expect(Object.values(SCORE_LEVELS).map(l => l.color)).toEqual(['var(--pos)', 'var(--warn)', 'var(--neg)'])
    expect(LEVEL_COLOR).toEqual({ ok: 'var(--pos)', attention: 'var(--warn)', risk: 'var(--neg)' })
    expect(COACH_CONFIG.severityColors).toEqual({ info: 'var(--grn)', attention: 'var(--amb)', warning: 'var(--red)' })
    expect(CATEGORY_STATE_TONE).toMatchObject({ ok: 'ok', near: 'warn', full: 'warn', over: 'risk' })
  })

  it('fondo de emergencia: la tarjeta de Señales dice el mismo nivel que su barra', () => {
    const base = { monthlyIncome: 1000, monthlyExpense: 800, emergencyTarget: 3, hasEmergencyGoal: true }
    for (const months of [0.5, 1.5, 2.5]) {
      const sig = evaluateCoach({ ...base, emergencyFundMonths: months }, (k) => k).find(s => s.id === 'emergency_fund_warn')
      const lvl = emergencyLevel(months, 3)
      expect(sig.severity, String(months)).toBe(lvl === 'risk' ? 'warning' : 'attention')
    }
  })
})
