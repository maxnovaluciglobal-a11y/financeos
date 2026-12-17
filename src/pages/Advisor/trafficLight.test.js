// D-05 / D-06 (revisión 17-dic-2026): el semáforo de Modo Profesional mira las
// cuotas vencidas ("Carga de deuda") y los gastos fijos que faltan ("Flujo del mes").
import { describe, it, expect } from 'vitest'
import { calcTrafficLight } from './trafficLight.js'

const t = (k, v) => (v ? `${k} ${JSON.stringify(v)}` : k)
const base = {
  savingRate: 0.2, savingTarget: 0.2, debtRatio: 0.07, mBalance: 119200, pendingFixed: 0, sym: '$',
  goals: [], goalStatus: {}, budgets: [], overBudgetCount: 0, debtDue: [],
}
const light = (m, id) => calcTrafficLight({ ...base, ...m }, t).find(s => s.id === id)

describe('Carga de deuda (D-05)', () => {
  it('sin vencidas y carga baja: Saludable', () => {
    expect(light({}, 'debt').status).toBe('green')
  })
  it('con cuotas vencidas baja al menos a amarillo y lo dice', () => {
    const s = light({ debtDue: [{ name: 'Crédito de consumo', overdue: true }, { name: 'Tarjeta de crédito', overdue: true }] }, 'debt')
    expect(s.status).toBe('yellow')
    expect(s.note).toMatch(/^adv\.tl\.debt\.overdue\.many/)
    expect(s.note).toContain('"n":2')
  })
  it('una sola vencida usa el singular; las que solo vencen pronto no cuentan', () => {
    const s = light({ debtDue: [{ name: 'A', overdue: true }, { name: 'B' }] }, 'debt')
    expect(s.status).toBe('yellow')
    expect(s.note).toMatch(/^adv\.tl\.debt\.overdue\.one/)
    expect(light({ debtDue: [{ name: 'B' }] }, 'debt').status).toBe('green')
  })
  it('con carga alta sigue en rojo', () => {
    expect(light({ debtRatio: 0.9, debtDue: [{ name: 'A', overdue: true }] }, 'debt').status).toBe('red')
  })
})

describe('Disponible del mes (D-06; revisión integral 17-dic: la cifra del Inicio)', () => {
  it('positivo y sin fijos pendientes: verde', () => {
    expect(light({}, 'flow').status).toBe('green')
  })
  it('positivo pero los fijos que faltan lo vuelven negativo: no es verde', () => {
    const s = light({ mBalance: 119200, pendingFixed: 686800 }, 'flow')
    expect(s.status).toBe('yellow')
    expect(s.note).toMatch(/^adv\.tl\.flow\.pending/)
    expect(s.value).toBe('−$567.600')
  })
  it('con fijos pendientes que todavía caben, sigue verde', () => {
    expect(light({ mBalance: 119200, pendingFixed: 10000 }, 'flow').status).toBe('green')
  })
  it('negativo ya registrado: rojo como antes', () => {
    expect(light({ mBalance: -5000, pendingFixed: 1000 }, 'flow').status).toBe('red')
  })
})

describe('Modo Profesional usa "Disponible del mes" del Inicio (misma base, mismo número)', () => {
  it('el valor es monthLeft().left: ingresos − gastos − apartado − fijos por pagar', async () => {
    const { monthLeft } = await import('../../utils/monthLeft.js')
    const ml = monthLeft({
      incomes: [{ date: '2026-12-01', amount: 1000000 }],
      expenses: [{ date: '2026-12-03', amount: 300000 }],
      setAsides: [{ kind: 'setAside', date: '2026-12-04', amount: 100000, dest: 'goal' }],
      month: '2026-12',
    })
    const s = light({ mBalance: 700000, available: ml.left, availableReal: ml.leftReal }, 'flow')
    expect(ml.left).toBe(600000)
    expect(s.value).toBe('$600.000')
    expect(s.label).toBe('adv.tl.flow')
  })
  it('negativo con lo registrado ya negativo: rojo', () => {
    expect(light({ available: -50, availableReal: -10, pendingFixed: 40 }, 'flow').status).toBe('red')
  })
})
