// Cobertura de src/utils/financialScore.js — IQ Score v2 (D5, 12-dic-2026):
// Flujo de caja 30 / Colchón de emergencia 20 / Carga de deuda 20 / Metas por
// ritmo 15 / Margen para disfrutar 10 / Datos al día 5. Fija los 6 pesos,
// cada escalón de cada factor y los dos casos límite (100 y 0) para que un
// cambio futuro de pesos o umbrales no pase desapercibido.
import { describe, it, expect } from 'vitest'
import { scoreLevel, SCORE_LEVELS, calcFinancialScore, weakestFactor, nextStepMessage } from './financialScore.js'

const ACTIVE_MONTH = '2026-09'
const NOW = 1_700_000_000_000 // fijo, para que los tests de "antigüedad de sync" sean deterministas
const rawT = (key) => key // identidad: el label devuelto es la propia clave i18n

function baseInput(overrides = {}) {
  return {
    savingRate: 0,
    expenses: [],
    incomes: [],
    debts: [],
    goals: [],
    activeMonth: ACTIVE_MONTH,
    syncEnabled: false,
    lastSyncAt: null,
    now: NOW,
    ...overrides,
  }
}

describe('calcFinancialScore — estructura del modelo', () => {
  it('los 6 factores tienen los pesos de la v2 (30/20/20/15/10/5) y suman 100', () => {
    const r = calcFinancialScore(baseInput(), rawT)
    expect(r.breakdown.map(b => b.max)).toEqual([30, 20, 20, 15, 10, 5])
    expect(r.breakdown.reduce((s, b) => s + b.max, 0)).toBe(100)
  })

  it('cada entrada del breakdown usa la clave i18n del factor nuevo, en orden', () => {
    const r = calcFinancialScore(baseInput(), rawT)
    expect(r.breakdown.map(b => b.label)).toEqual([
      'score.cashFlow',
      'score.emergencyCushion',
      'score.debtLoad',
      'score.goalsProgress',
      'score.enjoyMargin',
      'score.dataConsistency',
    ])
  })

  it('sin t explícito, cae al fallback en español (paridad con los otros 3 idiomas verificada aparte en translations.js)', () => {
    const r = calcFinancialScore(baseInput({ savingRate: 0.25 }))
    expect(r.breakdown[0].label).toBe('Flujo de caja')
    expect(r.breakdown[1].label).toBe('Colchón de emergencia')
    expect(r.breakdown[2].label).toBe('Carga de deuda')
    expect(r.breakdown[3].label).toBe('Progreso de metas')
    expect(r.breakdown[4].label).toBe('Margen para disfrutar')
    expect(r.breakdown[5].label).toBe('Datos al día')
  })
})

describe('calcFinancialScore — casos límite', () => {
  it('score 100 cuando los 6 factores están al máximo', () => {
    const r = calcFinancialScore(baseInput({
      incomes: [{ date: '2026-09-01', amount: 5000 }],
      expenses: [{ date: '2026-09-05', amount: 1000, category: 'Comida' }], // flujo 80 %, 100 % categorizado
      goals: [{ name: 'Fondo de emergencia', target: 3000, saved: 5000, targetDate: '2026-12-31' }], // 5 meses y meta cumplida
      debts: [],       // sin deuda personal
      syncEnabled: false, // local-only no penaliza
    }), rawT) // margen: 1 − 1000/5000 − 15 % = 65 %
    expect(r.breakdown.map(b => b.pts)).toEqual([30, 20, 20, 15, 10, 5])
    expect(r.score).toBe(100)
    expect(r.label).toBe('score.ok')
    expect(r.level).toBe('ok')
    expect(r.color).toBe('var(--pos)')
  })

  it('score 0 cuando los 6 factores están al mínimo', () => {
    const r = calcFinancialScore(baseInput({
      savingRate: -0.3, // flujo de caja negativo
      expenses: [
        { date: '2026-09-05', amount: 100, category: 'Importado' },
        { date: '2026-09-06', amount: 100, category: 'Importado' },
      ], // 100% importado, sin categorizar
      goals: [], // sin metas → ni colchón ni progreso
      incomes: [{ date: '2026-09-01', amount: 0 }],
      debts: [{ balance: 5000, minPayment: 200 }], // ingreso $0 + cuotas > 0 = ratio máximo (personalDebtRatio)
      syncEnabled: true,
      lastSyncAt: NOW - 30 * 86400000, // 30 días sin sincronizar
    }), rawT)
    expect(r.breakdown.map(b => b.pts)).toEqual([0, 0, 0, 0, 0, 0])
    expect(r.score).toBe(0)
    expect(r.label).toBe('score.risk')
    expect(r.level).toBe('risk')
    expect(r.color).toBe('var(--neg)')
  })
})

describe('calcFinancialScore — Flujo de caja (0-30)', () => {
  it.each([
    [0.25, 30], // ≥ meta de ahorro (D2: 15 % por defecto)
    [0.15, 30], // 15 % exacto: alcanza la meta
    [0.12, 20], // ≥ piso (10 %), < meta
    [0.02, 10], // ≥ 0, < warn
    [0, 10],
    [-0.01, 0], // negativo
  ])('savingRate %f → %i pts', (savingRate, expected) => {
    const r = calcFinancialScore(baseInput({ savingRate }), rawT)
    expect(r.breakdown[0].pts).toBe(expected)
  })
})

describe('calcFinancialScore — Colchón de emergencia (0-20)', () => {
  const expenses = [{ date: '2026-09-05', amount: 1000, category: 'Comida' }] // monthlyExpense=1000

  it.each([
    [4000, 20], // 4 meses ≥ emergencyFundMonthsGood (3)
    [3000, 20], // exactamente 3 meses (borde inclusive)
    [1500, 10], // 1.5 meses ≥ emergencyFundMonthsWarn (1), < good
    [1000, 10], // exactamente 1 mes (borde inclusive)
    [300, 5],   // 0.3 meses, > 0 < warn
    [0, 0],     // meta existe pero sin progreso
  ])('meta "Fondo de emergencia" con saved=%i → %i pts', (saved, expected) => {
    const r = calcFinancialScore(baseInput({
      expenses, goals: [{ name: 'Fondo de emergencia', saved }],
    }), rawT)
    expect(r.breakdown[1].pts).toBe(expected)
  })

  it('sin ninguna meta → 0 pts', () => {
    const r = calcFinancialScore(baseInput({ expenses, goals: [] }), rawT)
    expect(r.breakdown[1].pts).toBe(0)
  })

  it('una meta con mucho ahorro pero que NO matchea el nombre de "emergencia" → 0 pts (no la confunde con progreso de metas)', () => {
    const r = calcFinancialScore(baseInput({
      expenses, goals: [{ name: 'Viaje a Europa', saved: 999999 }],
    }), rawT)
    expect(r.breakdown[1].pts).toBe(0)
  })

  it('detecta el nombre en inglés/portugués igual que Coach/Advisor/Goals ("emergency", "fundo")', () => {
    const en = calcFinancialScore(baseInput({ expenses, goals: [{ name: 'Emergency Fund', saved: 4000 }] }), rawT)
    const pt = calcFinancialScore(baseInput({ expenses, goals: [{ name: 'Fundo de emergência', saved: 4000 }] }), rawT)
    expect(en.breakdown[1].pts).toBe(20)
    expect(pt.breakdown[1].pts).toBe(20)
  })

  it('una meta "Travel fund" NO cuenta como fondo de emergencia (regresión: "fund" suelto daba falso positivo)', () => {
    const r = calcFinancialScore(baseInput({
      expenses, goals: [{ name: 'Travel fund', saved: 4000 }],
    }), rawT)
    expect(r.breakdown[1].pts).toBe(0)
  })

  it('"Car fund"/"Wedding fund"/"College fund" tampoco cuentan como fondo de emergencia', () => {
    for (const name of ['Car fund', 'Wedding fund', 'College fund']) {
      const r = calcFinancialScore(baseInput({ expenses, goals: [{ name, saved: 4000 }] }), rawT)
      expect(r.breakdown[1].pts).toBe(0)
    }
  })
})

describe('calcFinancialScore — Carga de deuda (0-20): cuotas mensuales ÷ ingreso mensual (FIN-11)', () => {
  const incomes = [{ date: '2026-09-01', amount: 1000 }] // ingreso mensual 1000

  it.each([
    [0, 20],    // sin deuda
    [100, 15],  // 10 %: ok
    [190, 15],  // 19 %: ok
    [200, 10],  // 20 %: atención (D4)
    [340, 10],  // 34 %: atención
    [350, 0],   // 35 %: alta (D4)
    [450, 0],   // 45 %: alta
  ])('cuota mínima %i (ingreso mensual 1000) → %i pts', (minPayment, expected) => {
    const debts = minPayment > 0 ? [{ balance: 50000, minPayment }] : []
    const r = calcFinancialScore(baseInput({ incomes, debts }), rawT)
    expect(r.breakdown[2].pts).toBe(expected)
  })

  it('hipoteca de 60M con dividendo de 450.000 e ingreso de 2M: no entra en la carga de consumo (D4)', () => {
    const r = calcFinancialScore(baseInput({ incomes: [{ date: '2026-09-01', amount: 2000000 }], debts: [{ debtType: 'Hipoteca', balance: 60000000, minPayment: 450000 }] }), rawT)
    expect(r.breakdown[2].pts).toBe(15)
  })

  it('una deuda saldada (saldo 0) no cuenta', () => {
    const r = calcFinancialScore(baseInput({ incomes, debts: [{ balance: 0, minPayment: 900 }] }), rawT)
    expect(r.breakdown[2].pts).toBe(20)
  })
})

describe('calcFinancialScore — Metas por ritmo (0-15, D5)', () => {
  // 2026-09 → 2027-08 = 12 meses: 1.200 piden 100 por mes.
  const goal = (id, priority, extra = {}) => ({ id, name: `Meta ${id}`, priority, target: 1200, saved: 0, targetDate: '2027-08-31', ...extra })
  it('sin metas → 0 pts', () => {
    expect(calcFinancialScore(baseInput({ goals: [] }), rawT).breakdown[3].pts).toBe(0)
  })
  it('metas sin fecha: 5 si alguna tiene algo ahorrado, 0 si no (no hay ritmo que medir)', () => {
    expect(calcFinancialScore(baseInput({ goals: [{ name: 'Viaje', saved: 100 }] }), rawT).breakdown[3].pts).toBe(5)
    expect(calcFinancialScore(baseInput({ goals: [{ name: 'Viaje', saved: 0 }] }), rawT).breakdown[3].pts).toBe(0)
  })
  it('todas al ritmo que pide su fecha → 15', () => {
    const r = calcFinancialScore(baseInput({ goals: [goal('a', 'Alta'), goal('b', 'Media')], goalAvailable: 200 }), rawT)
    expect(r.breakdown[3].pts).toBe(15)
  })
  it('una de dos al día (lo disponible alcanza solo para la de mayor prioridad) → 8', () => {
    const r = calcFinancialScore(baseInput({ goals: [goal('a', 'Alta'), goal('b', 'Media')], goalAvailable: 100 }), rawT)
    expect(r.breakdown[3].pts).toBe(8)
  })
  it('una meta cumplida cuenta como al día; una vencida, como atrasada', () => {
    const done = calcFinancialScore(baseInput({ goals: [goal('a', 'Alta', { saved: 1200 })] }), rawT)
    expect(done.breakdown[3].pts).toBe(15)
    const late = calcFinancialScore(baseInput({ goals: [goal('a', 'Alta', { targetDate: '2026-05-01' })], goalAvailable: 5000 }), rawT)
    expect(late.breakdown[3].pts).toBe(0)
  })
  it('tener algo ahorrado ya no alcanza: una meta fechada atrasada da 0 aunque tenga ahorro', () => {
    const r = calcFinancialScore(baseInput({ goals: [goal('a', 'Alta', { saved: 600 })], goalAvailable: 0 }), rawT)
    expect(r.breakdown[3].pts).toBe(0)
  })
})

describe('calcFinancialScore — Margen para disfrutar (0-10, D5)', () => {
  const inc = [{ date: '2026-09-01', amount: 1000 }]
  const ess = (amount, date = '2026-09-03') => ({ date, amount, category: 'Vivienda' })
  it.each([
    [500, 10], // 1 − 0,50 − 0,15 = 35 %
    [650, 10], // 20 % exacto
    [700, 5],  // 15 %
    [800, 0],  // 5 %
  ])('costos fijos %i sobre ingreso 1000 → %i pts', (fixed, expected) => {
    expect(calcFinancialScore(baseInput({ incomes: inc, expenses: [ess(fixed)] }), rawT).breakdown[4].pts).toBe(expected)
  })
  it('sin ingreso no hay margen → 0', () => {
    expect(calcFinancialScore(baseInput({ expenses: [ess(100)] }), rawT).breakdown[4].pts).toBe(0)
  })
  it('usa el gasto esencial promedio de 3 meses: un gasto puntual del mes no hunde el margen', () => {
    const expenses = [ess(500, '2026-06-03'), ess(500, '2026-07-03'), ess(500, '2026-08-03'), ess(900)]
    expect(calcFinancialScore(baseInput({ incomes: inc, expenses }), rawT).breakdown[4].pts).toBe(10)
  })
  it('los deseos no cuentan como costos fijos', () => {
    const expenses = [ess(500), { date: '2026-09-04', amount: 300, category: 'Ropa', type: 'Deseo' }]
    expect(calcFinancialScore(baseInput({ incomes: inc, expenses }), rawT).breakdown[4].pts).toBe(10)
  })
  it('descuenta la meta de ahorro del usuario (D2)', () => {
    const r = (pct) => calcFinancialScore(baseInput({ incomes: inc, expenses: [ess(500)], settings: { savingsTargetPct: pct } }), rawT).breakdown[4].pts
    expect(r(25)).toBe(10) // 25 %
    expect(r(35)).toBe(5)  // 15 %
  })
})

describe('calcFinancialScore — Datos al día (0-5): % categorizado (0-3) + antigüedad de sync (0-2)', () => {
  it('sin movimientos → ratio neutral (no castiga al usuario nuevo): 3 pts de categorización', () => {
    const r = calcFinancialScore(baseInput({ expenses: [], incomes: [], syncEnabled: false }), rawT)
    expect(r.breakdown[5].pts).toBe(3 + 2) // 100% categorizado (N/A) + sync no aplica
  })

  it.each([
    [0, 4, 3],  // 0/4 importado = 100% categorizado ≥ 0.95
    [2, 10, 2], // 2/10 importado = 80% ≥ 0.80
    [5, 10, 1], // 5/10 importado = 50% ≥ 0.50
    [6, 10, 0], // 6/10 importado = 40% < 0.50
  ])('%i de %i movimientos "Importado" → %i pts de categorización (sync desactivado, neutral)', (imported, total, expectedCatPts) => {
    const expenses = Array.from({ length: total }, (_, i) => ({
      date: '2026-09-01', amount: 10, category: i < imported ? 'Importado' : 'Comida',
    }))
    const r = calcFinancialScore(baseInput({ expenses, incomes: [], syncEnabled: false }), rawT)
    expect(r.breakdown[5].pts).toBe(expectedCatPts + 2) // sync desactivado = 2 pts neutrales
  })

  it('sync desactivado (local-only, DNA privacy-first): no se penaliza, suma el máximo (2 pts) aunque nunca haya sincronizado', () => {
    const r = calcFinancialScore(baseInput({ syncEnabled: false, lastSyncAt: null }), rawT)
    expect(r.breakdown[5].pts).toBe(3 + 2)
  })

  it('sync activado pero nunca corrió → 0 pts de esa parte (dato realmente desactualizado)', () => {
    const r = calcFinancialScore(baseInput({ syncEnabled: true, lastSyncAt: null }), rawT)
    expect(r.breakdown[5].pts).toBe(3 + 0)
  })

  it.each([
    [12 * 3600 * 1000, 2],       // hace 12 horas
    [24 * 3600 * 1000, 2],       // exactamente 1 día (borde inclusive)
    [5 * 86400000, 1],           // hace 5 días
    [7 * 86400000, 1],           // exactamente 7 días (borde inclusive)
    [10 * 86400000, 0],          // hace 10 días
  ])('sync activado, último sync hace %i ms → %i pts de esa parte', (ageMs, expectedSyncPts) => {
    const r = calcFinancialScore(baseInput({ syncEnabled: true, lastSyncAt: NOW - ageMs }), rawT)
    expect(r.breakdown[5].pts).toBe(3 + expectedSyncPts)
  })
})

describe('calcFinancialScore — etiqueta y color según score total', () => {
  const inc1000 = [{ date: '2026-09-01', amount: 1000 }]
  it('score 80 → bien (D3: ≥70)', () => {
    // 30 (flujo 70 %) + 0 (colchón, sin meta) + 20 (sin deuda) + 15 (meta al ritmo) + 10 (margen 55 %) + 5 (datos) = 80
    const r = calcFinancialScore(baseInput({
      incomes: inc1000,
      expenses: [{ date: '2026-09-02', amount: 300, category: 'Comida' }],
      goals: [{ id: 'v', name: 'Viaje', target: 1000, saved: 100, targetDate: '2026-12-31', priority: 'Alta' }],
      goalAvailable: 1000,
    }), rawT)
    expect(r.score).toBe(80)
    expect(r.label).toBe('score.ok')
    expect(r.level).toBe('ok')
    expect(r.color).toBe('var(--pos)')
  })

  it('score 60 → atención (D3: 40–69)', () => {
    // 30 (flujo) + 0 (colchón) + 20 (sin deuda) + 0 (sin metas) + 10 (margen) + 0 (todo importado y sync viejo) = 60
    const r = calcFinancialScore(baseInput({
      incomes: [{ date: '2026-09-01', amount: 1000, category: 'Importado' }],
      expenses: [{ date: '2026-09-02', amount: 300, category: 'Importado' }],
      syncEnabled: true,
      lastSyncAt: NOW - 10 * 86400000,
    }), rawT)
    expect(r.score).toBe(60)
    expect(r.label).toBe('score.attention')
    expect(r.level).toBe('attention')
    expect(r.color).toBe('var(--warn)')
  })

  it('score 40 (borde inclusive) → atención', () => {
    // 20 (flujo 12 %, entre piso y meta) + 0 (colchón) + 20 (sin deuda) + 0 (metas) + 0 (margen) + 0 (datos) = 40
    const r = calcFinancialScore(baseInput({
      incomes: [{ date: '2026-09-01', amount: 1000, category: 'Importado' }],
      expenses: [{ date: '2026-09-02', amount: 880, category: 'Importado' }],
      syncEnabled: true,
      lastSyncAt: NOW - 10 * 86400000,
    }), rawT)
    expect(r.score).toBe(40)
    expect(r.label).toBe('score.attention')
    expect(r.level).toBe('attention')
    expect(r.color).toBe('var(--warn)')
  })

  it('score 38 (bajo el piso de atención) → riesgo', () => {
    // 10 (flujo 2 %) + 0 (colchón) + 15 (deuda, cuota 10 %) + 8 (una de dos metas al ritmo)
    // + 0 (margen negativo) + 5 (datos) = 38
    const r = calcFinancialScore(baseInput({
      incomes: inc1000,
      expenses: [{ date: '2026-09-01', amount: 980, category: 'Comida' }],
      debts: [{ balance: 1000, minPayment: 100 }],
      goals: [
        { id: 'a', name: 'Auto', target: 1200, saved: 0, targetDate: '2027-08-31', priority: 'Alta' },
        { id: 'b', name: 'Viaje', target: 1200, saved: 0, targetDate: '2027-08-31', priority: 'Media' },
      ],
      goalAvailable: 100,
    }), rawT)
    expect(r.score).toBe(38)
    expect(r.label).toBe('score.risk')
    expect(r.level).toBe('risk')
    expect(r.color).toBe('var(--neg)')
  })
})

describe('breakdown · key estable y weakestFactor', () => {
  it('cada factor trae una key que no depende del idioma', () => {
    const r = calcFinancialScore({ savingRate: 0, expenses: [], debts: [], goals: [], incomes: [], activeMonth: '2026-10' })
    expect(r.breakdown.map(b => b.key)).toEqual(['cashFlow', 'emergencyCushion', 'debtLoad', 'goalsProgress', 'enjoyMargin', 'dataConsistency'])
  })

  it('devuelve el factor con menor proporción y, a igualdad, el primero', () => {
    expect(weakestFactor([
      { key: 'a', pts: 10, max: 30 }, { key: 'b', pts: 0, max: 20 }, { key: 'c', pts: 0, max: 15 },
    ]).key).toBe('b')
    expect(weakestFactor([{ key: 'a', pts: 15, max: 30 }, { key: 'b', pts: 10, max: 20 }]).key).toBe('a')
    expect(weakestFactor([])).toBe(null)
  })
})

describe('scoreLevel — 3 niveles de D3 (Bien ≥70 · Atención 40–69 · Riesgo <40)', () => {
  it.each([[100,'ok'],[70,'ok'],[69,'attention'],[40,'attention'],[39,'risk'],[0,'risk'],[undefined,'risk']])('%s → %s', (n, lvl) => {
    expect(scoreLevel(n)).toBe(lvl)
  })
  it('cada nivel tiene clave i18n y color semántico propio', () => {
    expect(SCORE_LEVELS.ok).toEqual({ key: 'score.ok', color: 'var(--pos)' })
    expect(SCORE_LEVELS.attention).toEqual({ key: 'score.attention', color: 'var(--warn)' })
    expect(SCORE_LEVELS.risk).toEqual({ key: 'score.risk', color: 'var(--neg)' })
  })
})

// Auditoría 360, FIN-2 (caso de t4.mjs): fondo de 1.000.000 y gasto real de
// 1.500.000 al mes (0,67 meses de colchón), sueldo de 2.000.000.
describe('calcFinancialScore — mes en curso a medio cargar (FIN-2)', () => {
  const goals = [{ name: 'Fondo de emergencia', saved: 1000000, target: 3000000 }]
  const history = { incomes: [], expenses: [] }
  for (const m of ['2026-07', '2026-08', '2026-09']) {
    history.incomes.push({ date: `${m}-01`, amount: 2000000, category: 'Salario' })
    history.expenses.push({ date: `${m}-20`, amount: 1500000, category: 'Alimentación' })
  }
  const day = (d) => new Date(2026, 9, d, 12).getTime()

  it('el día 2 (sueldo cobrado, 20.000 gastados) ya no da 100: colchón 5/20 y flujo 30/30 sobre el mes típico', () => {
    const incomes = [...history.incomes, { date: '2026-10-01', amount: 2000000, category: 'Salario' }]
    const expenses = [...history.expenses, { date: '2026-10-02', amount: 20000, category: 'Alimentación' }]
    const r = calcFinancialScore(baseInput({ incomes, expenses, goals, activeMonth: '2026-10', now: day(2), savingRate: 0.99 }), rawT)
    expect(r.breakdown.find(b => b.key === 'emergencyCushion').pts).toBe(5)
    expect(r.breakdown.find(b => b.key === 'cashFlow').pts).toBe(30)
    expect(r.score).toBeLessThan(100)
  })

  it('el mismo usuario a fin de mes da el mismo colchón (el número no oscila con el día)', () => {
    const incomes = [...history.incomes, { date: '2026-10-01', amount: 2000000, category: 'Salario' }]
    const d2 = calcFinancialScore(baseInput({ incomes, expenses: [...history.expenses, { date: '2026-10-02', amount: 20000, category: 'Alimentación' }], goals, activeMonth: '2026-10', now: day(2) }), rawT)
    const d30 = calcFinancialScore(baseInput({ incomes, expenses: [...history.expenses, { date: '2026-10-30', amount: 1500000, category: 'Alimentación' }], goals, activeMonth: '2026-10', now: day(30) }), rawT)
    expect(d2.breakdown[1].pts).toBe(d30.breakdown[1].pts)
    expect(d2.score).toBe(d30.score)
  })

  it('el día 1, antes del sueldo, el flujo usa el ingreso típico (no cae a 10/30)', () => {
    const r = calcFinancialScore(baseInput({ incomes: history.incomes, expenses: [...history.expenses, { date: '2026-10-01', amount: 5000, category: 'Alimentación' }], goals, activeMonth: '2026-10', now: day(1) }), rawT)
    expect(r.breakdown[0].pts).toBe(30)
  })

  it('un arriendo fijo pendiente cuenta en el gasto del mes', () => {
    const incomes = [{ date: '2026-10-01', amount: 1000000, category: 'Salario' }]
    const expenses = [{ date: '2026-10-02', amount: 20000, category: 'Alimentación' }]
    const sin = calcFinancialScore(baseInput({ incomes, expenses, activeMonth: '2026-10', now: day(2) }), rawT)
    const con = calcFinancialScore(baseInput({ incomes, expenses, activeMonth: '2026-10', now: day(2), pending: { income: 0, expense: 700000 } }), rawT)
    expect(con.breakdown[0].pts).toBeLessThan(sin.breakdown[0].pts)
  })
})

describe('UX-N6: siguiente paso del colchón según exista la meta', () => {
  it('sin meta de emergencia pide crearla', () => {
    const r = calcFinancialScore(baseInput({ goals: [] }), rawT)
    const f = r.breakdown.find(b => b.key === 'emergencyCushion')
    expect(f.hasGoal).toBe(false)
    expect(nextStepMessage(f).key).toBe('onboarding.v2.next.emergencyCushion')
  })
  it('con la meta creada invita a sumarle e informa los meses cubiertos', () => {
    const expenses = [{ date: `${ACTIVE_MONTH}-05`, amount: 1000, category: 'Alimentación' }]
    const goals = [{ id: 'g1', name: 'Fondo de emergencia', target: 3000, saved: 700 }]
    const r = calcFinancialScore(baseInput({ expenses, goals }), rawT)
    const f = r.breakdown.find(b => b.key === 'emergencyCushion')
    expect(f.hasGoal).toBe(true)
    const msg = nextStepMessage(f, (n) => n.toFixed(1))
    expect(msg.key).toBe('onboarding.v2.next.emergencyCushionGrow')
    expect(msg.vars.target).toBe(3)
    expect(Number(msg.vars.months)).toBeGreaterThan(0)
  })
  it('los otros factores usan su clave de siempre', () => {
    expect(nextStepMessage({ key: 'debtLoad', pts: 0, max: 20 })).toEqual({ key: 'onboarding.v2.next.debtLoad', vars: undefined })
    expect(nextStepMessage(null)).toBe(null)
  })
})
