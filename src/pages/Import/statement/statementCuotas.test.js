// Cuotas del resumen de la tarjeta → "Compras en cuotas" (Fase 3, 3.4).
import { describe, it, expect } from 'vitest'
import {
  cuotaBaseDescription, cuotaDescKey, cuotaDescMatch, cuotaAmountClose,
  findCuotaPlan, linkStatementCuotas, cuotaMissing, setAddMissing, cuotaPlanRecords, cuotaStatementDate,
} from './statementCuotas.js'
import { buildInstallmentRows, openPlans } from '../../../utils/installments.js'

const CAL = { mode: 'calendar', startDay: 1 }
const PAYDAY = { mode: 'payday', startDay: 25 }

// Fila de revisión como la deja withStatementMeta.
const row = (description, amount, date, n, of, extra = {}) => ({
  _rowIndex: 0, date, description: `${description} (${n}/${of})`, amount, type: 'expense', category: 'Hogar',
  status: 'valid', _include: true, stmt: { kind: 'charge', cuotas: { n, of }, currency: null, foreign: false }, ...extra,
})

// Compra guardada como en QuickAdd: 6 cuotas de 100 desde el 10-sep-2026.
const saved = () => buildInstallmentRows({ description: 'Falabella Televisor', category: 'Hogar', method: 'Crédito' },
  { count: 6, total: 600, start: '2026-09-10', planId: 'cuotas-tv', prefs: CAL }).map((r, i) => ({ ...r, id: `tv${i + 1}` }))

let seq = 0
const newPlanId = () => `cuotas-new${++seq}`
const importOnce = (rows, prefs = CAL) => cuotaPlanRecords(rows, { newPlanId, prefs })
  .records.map((r, i) => ({ ...r, id: `imp${seq}-${i}` }))

describe('comparar descripción y monto', () => {
  it('quita el (3/6) del lector, tildes, mayúsculas, signos y espacios; O/0 iguales', () => {
    expect(cuotaBaseDescription('FALABELLA TV (3/6)')).toBe('FALABELLA TV')
    expect(cuotaDescKey('  Cafetería   CENTRAL* (2/3)')).toBe('cafeteria central')
    expect(cuotaDescMatch('SUPERMERCAD0 LIDER', 'Supermercado Líder')).toBe(true)
    expect(cuotaDescMatch('FALABELLA', 'Falabella Televisor')).toBe(true)
    expect(cuotaDescMatch('TV', 'Falabella TV')).toBe(false)
    expect(cuotaDescMatch('Ripley', 'Paris')).toBe(false)
  })
  it('monto ±2 % o 1 unidad', () => {
    expect(cuotaAmountClose(100, 101.9)).toBe(true)
    expect(cuotaAmountClose(100, 102.5)).toBe(false)
    expect(cuotaAmountClose(20, 20.99)).toBe(true)
    expect(cuotaAmountClose(45990, 46900)).toBe(true)
    expect(cuotaAmountClose(45990, 47000)).toBe(false)
  })
})

describe('buscar la compra en cuotas', () => {
  it('encontrada: la cuota 3 ya está → linked, no se crea nada', () => {
    const r = row('FALABELLA TELEVISOR', 100, '2026-11-12', 3, 6)
    const [l] = linkStatementCuotas([r], saved(), { prefs: CAL })
    expect(l.cuotaLink).toMatchObject({ status: 'linked', plan: 'cuotas-tv', n: 3, of: 6 })
    expect(l._include).toBe(false)
    expect(importOnce([l]).length).toBe(0)
  })
  it('tolerancia de monto: 101,50 sí, 103 no', () => {
    expect(findCuotaPlan(saved(), { description: 'Falabella', amount: 101.5, date: '2026-11-05', n: 3, of: 6 }, { prefs: CAL })?.kind).toBe('linked')
    expect(findCuotaPlan(saved(), { description: 'Falabella', amount: 103, date: '2026-11-05', n: 3, of: 6 }, { prefs: CAL })).toBe(null)
  })
  it('tolerancia de período: ±1 mes por la fecha de cierre, no 2', () => {
    const q = (date) => findCuotaPlan(saved(), { description: 'Falabella televisor', amount: 100, date, n: 3, of: 6 }, { prefs: CAL })
    expect(q('2026-10-28')?.kind).toBe('linked')
    expect(q('2026-12-02')?.kind).toBe('linked')
    expect(q('2027-01-05')).toBe(null)
    expect(q('2026-09-30')).toBe(null)
  })
  it('período desde el día de cobro: cuenta por el período, no por el mes calendario', () => {
    const plan = buildInstallmentRows({ description: 'Ripley' }, { count: 3, total: 300, start: '2026-09-26', planId: 'p', prefs: PAYDAY })
    expect(findCuotaPlan(plan, { description: 'RIPLEY', amount: 100, date: '2026-10-26', n: 2, of: 3 }, { prefs: PAYDAY })?.kind).toBe('linked')
  })
  it('descripción leída con 0 en lugar de O', () => {
    const plan = buildInstallmentRows({ description: 'Supermercado Lider' }, { count: 3, total: 90, start: '2026-11-03', planId: 'sl', prefs: CAL })
    const [l] = linkStatementCuotas([row('SUPERMERCAD0 LIDER', 30, '2026-12-03', 2, 3)], plan, { prefs: CAL })
    expect(l.cuotaLink.status).toBe('linked')
  })
  it('otra cantidad de cuotas no es la misma compra', () => {
    expect(findCuotaPlan(saved(), { description: 'Falabella', amount: 100, date: '2026-11-10', n: 3, of: 12 }, { prefs: CAL })).toBe(null)
  })
})

describe('compra nueva desde el resumen', () => {
  it('no encontrada: crea las cuotas 3 a 6 con el monto de la cuota, sin las pasadas', () => {
    const rows = linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-11-15', 3, 6)], [], { prefs: CAL })
    expect(rows[0].cuotaLink).toMatchObject({ status: 'new', addMissing: true })
    expect(rows[0]._include).toBe(true)
    expect(cuotaMissing(rows, rows[0])).toEqual([4, 5, 6])
    const recs = importOnce(rows)
    expect(recs.map(r => [r.inst.n, r.inst.of, r.date, r.amount])).toEqual([
      [3, 6, '2026-11-15', 45990], [4, 6, '2026-12-15', 45990], [5, 6, '2027-01-15', 45990], [6, 6, '2027-02-15', 45990],
    ])
    expect(new Set(recs.map(r => r.inst.plan)).size).toBe(1)
    expect(recs.every(r => r.description === 'LAVADORA MABE' && r.category === 'Hogar')).toBe(true)
    expect(recs.every(r => !('free' in r.inst))).toBe(true)
  })
  it('sin "agregar las que faltan": solo esta cuota, igual como parte de la compra', () => {
    const rows = setAddMissing(linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-11-15', 3, 6)], [], { prefs: CAL }), 0, false)
    const recs = importOnce(rows)
    expect(recs.length).toBe(1)
    expect(recs[0].inst).toMatchObject({ n: 3, of: 6 })
    expect(recs[0].inst.plan).toMatch(/^cuotas-/)
  })
  it('el resumen del mes siguiente encuentra la compra y no la duplica', () => {
    const first = importOnce(linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-11-15', 3, 6)], [], { prefs: CAL }))
    const [next] = linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-12-14', 4, 6)], first, { prefs: CAL })
    expect(next.cuotaLink.status).toBe('linked')
    expect(next._include).toBe(false)
  })
  it('importada sola (sin las que faltan): la cuota siguiente se suma a esa compra', () => {
    const only = importOnce(setAddMissing(linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-11-15', 3, 6)], [], { prefs: CAL }), 0, false))
    const rows = linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-12-14', 4, 6)], only, { prefs: CAL })
    expect(rows[0].cuotaLink).toMatchObject({ status: 'join', plan: only[0].inst.plan })
    const recs = importOnce(rows)
    expect(recs.map(r => r.inst.n)).toEqual([4, 5, 6])
    expect(recs.every(r => r.inst.plan === only[0].inst.plan)).toBe(true)
  })
  it('dos filas de la misma compra en un resumen: una sola compra nueva', () => {
    const rows = linkStatementCuotas([
      { ...row('NOTEBOOK HP', 250, '2026-11-02', 2, 5), _rowIndex: 0 },
      { ...row('NOTEBOOK HP', 250, '2026-11-20', 3, 5), _rowIndex: 1 },
    ], [], { prefs: CAL })
    expect(rows[1].cuotaLink.plan).toBe(rows[0].cuotaLink.plan)
    expect(cuotaMissing(rows, rows[0])).toEqual([4, 5])
    const recs = importOnce(rows)
    expect(new Set(recs.map(r => r.inst.plan)).size).toBe(1)
    expect(recs.map(r => r.inst.n).sort()).toEqual([2, 3, 4, 5])
  })
  it('en otra moneda, con error o desmarcada por duplicado: se respeta lo de siempre', () => {
    const foreign = row('AMAZON', 20, '2026-11-15', 1, 3, { _include: false, stmt: { kind: 'charge', cuotas: { n: 1, of: 3 }, currency: 'USD', foreign: true } })
    const dup = row('ZARA', 50, '2026-11-15', 2, 3, { status: 'duplicate', _include: false })
    const rows = linkStatementCuotas([foreign, dup], [], { prefs: CAL })
    expect(rows[0].cuotaLink).toBeUndefined()
    expect(rows[0]._include).toBe(false)
    expect(rows[1]._include).toBe(false)
    const { plain, records } = cuotaPlanRecords(rows, { newPlanId, prefs: CAL })
    expect(records).toEqual([])
    expect(plain.length).toBe(2)
  })
  it('una edición conserva lo que la persona eligió', () => {
    let rows = linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-11-15', 3, 6)], [], { prefs: CAL })
    rows = setAddMissing(rows, 0, false)
    rows = linkStatementCuotas(rows.map(r => ({ ...r, description: 'LAVADORA' })), [], { prefs: CAL, prev: rows })
    expect(rows[0].cuotaLink.addMissing).toBe(false)
  })
})

describe('cuotas con la fecha de la compra original', () => {
  // Resumen de noviembre: compras del mes y cuotas impresas con la fecha en que
  // se compró ("15/08 FARMACIA 3/6").
  const nov = (cuota) => [
    { ...row('SUPERMERCADO LIDER', 30, '2026-11-18', 1, 1), stmt: { kind: 'charge', cuotas: null, currency: null, foreign: false }, _rowIndex: 0 },
    { ...cuota, _rowIndex: 1 },
  ]
  it('la fecha de la cuota pasa al período del resumen', () => {
    expect(cuotaStatementDate('2026-08-15', 3, '2026-11-18', CAL)).toBe('2026-11-15')
    expect(cuotaStatementDate('2026-08-31', 3, '2026-11-18', CAL)).toBe('2026-11-30')
    // Un período antes (fecha de cierre a mitad de mes) o la cuota 1: queda igual.
    expect(cuotaStatementDate('2026-10-25', 3, '2026-11-18', CAL)).toBe('2026-10-25')
    expect(cuotaStatementDate('2026-08-15', 1, '2026-11-18', CAL)).toBe('2026-08-15')
    expect(cuotaStatementDate('2026-08-15', 3, null, CAL)).toBe('2026-08-15')
  })
  it('"15/08 FARMACIA 3/6" en el resumen de noviembre se une a la compra guardada', () => {
    const plan = buildInstallmentRows({ description: 'Farmacia Cruz Verde', category: 'Salud' },
      { count: 6, total: 120, start: '2026-09-15', planId: 'cuotas-farmacia', prefs: CAL })
    const rows = linkStatementCuotas(nov(row('FARMACIA', 20, '2026-08-15', 3, 6)), plan, { prefs: CAL })
    expect(rows[1].cuotaLink).toMatchObject({ status: 'linked', plan: 'cuotas-farmacia', n: 3, date: '2026-11-15' })
    expect(rows[1]._include).toBe(false)
    expect(rows[0].cuotaLink).toBeUndefined()
  })
  it('también si la compra guardada empezó en el mes de la compra (cuota 3 en octubre)', () => {
    const plan = buildInstallmentRows({ description: 'Farmacia' }, { count: 6, total: 120, start: '2026-08-15', planId: 'f', prefs: CAL })
    const [, l] = linkStatementCuotas(nov(row('FARMACIA', 20, '2026-08-15', 3, 6)), plan, { prefs: CAL })
    expect(l.cuotaLink.status).toBe('linked')
  })
  it('sin compra guardada: crea las cuotas 3 a 6 de noviembre a febrero, no de agosto a noviembre', () => {
    const rows = linkStatementCuotas(nov(row('FARMACIA', 20, '2026-08-15', 3, 6)), [], { prefs: CAL })
    expect(rows[1].cuotaLink).toMatchObject({ status: 'new', date: '2026-11-15' })
    const recs = importOnce([rows[1]])
    expect(recs.map(r => [r.inst.n, r.date])).toEqual([[3, '2026-11-15'], [4, '2026-12-15'], [5, '2027-01-15'], [6, '2027-02-15']])
    expect(recs[0].fromStatement).toBe(true)
  })
  it('el resumen siguiente (diciembre, cuota 4 con la misma fecha de agosto) no la duplica', () => {
    const first = importOnce([linkStatementCuotas(nov(row('FARMACIA', 20, '2026-08-15', 3, 6)), [], { prefs: CAL })[1]])
    const dec = [{ ...row('PANADERIA', 5, '2026-12-17', 1, 1), stmt: { kind: 'charge', cuotas: null, currency: null, foreign: false } }, { ...row('FARMACIA', 20, '2026-08-15', 4, 6), _rowIndex: 1 }]
    const [, l] = linkStatementCuotas(dec, first, { prefs: CAL })
    expect(l.cuotaLink).toMatchObject({ status: 'linked', date: '2026-12-15' })
  })
  it('fecha de un período antes (resumen que cierra a mitad de mes): sin cambios', () => {
    const rows = linkStatementCuotas(nov(row('LAVADORA MABE', 45990, '2026-10-25', 3, 6)), [], { prefs: CAL })
    expect(rows[1].cuotaLink.date).toBeUndefined()
    expect(importOnce([rows[1]]).map(r => r.date)).toEqual(['2026-10-25', '2026-11-25', '2026-12-25', '2027-01-25'])
  })
})

describe('Deudas › Compras en cuotas', () => {
  it('muestra la compra creada desde el resumen con lo que queda', () => {
    const recs = importOnce(linkStatementCuotas([row('LAVADORA MABE', 45990, '2026-11-15', 3, 6)], [], { prefs: CAL }))
    const [p] = openPlans(recs, '2026-12-01')
    expect(p).toMatchObject({ name: 'LAVADORA MABE', of: 6, leftCount: 3, leftAmount: 137970, freeKnown: false })
    expect(p.next.inst.n).toBe(4)
    expect(p.next.date).toBe('2026-12-15')
  })
})
