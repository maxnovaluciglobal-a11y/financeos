// Resumen de la tarjeta (3.4): lectura de líneas en es/pt/en, cuotas, monedas,
// pagos, años y agrupado de lo leído en una captura. Sin red.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  parseStatementLines, parseStatementLine, groupOcrLines, amountValue, findInstallment,
  dateAtStart, statementDateOrder, fixOcrZeros,
} from './statementParser.js'
import { statementFromBoxes } from './statementImport.js'
import { withStatementMeta, editStatementRow, STATEMENT_MAPPING, STATEMENT_CONFIG } from './statementReview.js'
import { validateRows, detectDuplicates } from '../fileParser.js'

const NOW = new Date(2026, 11, 18) // 18-dic-2026
const fetchSpy = vi.fn(() => { throw new Error('sin red') })
beforeEach(() => { fetchSpy.mockClear(); vi.stubGlobal('fetch', fetchSpy) })
afterEach(() => { expect(fetchSpy).not.toHaveBeenCalled(); vi.unstubAllGlobals() })

const short = (r) => [r.fecha, r.descripcion, r.monto, r.kind, r.currency, r.cuotas ? `${r.cuotas.n}/${r.cuotas.of}` : '']

describe('montos', () => {
  it.each([
    ['45.990', 45990], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['89,90', 89.9],
    ['12.50', 12.5], ['1.234.567', 1234567], ['7850', 7850], ['1,234', 1234],
  ])('%s → %s', (raw, n) => expect(amountValue(raw)).toBe(n))
})

describe('fechas', () => {
  it('numérica, con mes en palabras (es/pt/en) e ISO', () => {
    expect(dateAtStart('15/11 X')).toMatchObject({ d: 15, m: 11, y: null })
    expect(dateAtStart('15 nov. COMPRA')).toMatchObject({ d: 15, m: 11, y: null })
    expect(dateAtStart('05 dez PADARIA')).toMatchObject({ d: 5, m: 12 })
    expect(dateAtStart('15 de noviembre de 2026 X')).toMatchObject({ d: 15, m: 11, y: 2026 })
    expect(dateAtStart('15-NOV-26 TIENDA')).toMatchObject({ d: 15, m: 11, y: 2026 })
    expect(dateAtStart('Nov 21, 2026 COFFEE')).toMatchObject({ d: 21, m: 11, y: 2026 })
    expect(dateAtStart('2026-11-15 X')).toMatchObject({ d: 15, m: 11, y: 2026 })
    expect(dateAtStart('SUPERMERCADO 15/11')).toBeNull()
  })
  it('MM/DD solo con evidencia o región de EE. UU.', () => {
    expect(statementDateOrder(['11/25 STORE 10.00'])).toBe('MDY')
    expect(statementDateOrder(['25/11 TIENDA 10,00'])).toBe('DMY')
    expect(statementDateOrder(['01/02 X 1,00'], 'en-US')).toBe('MDY')
    expect(statementDateOrder(['01/02 X 1,00'], 'es-CL')).toBe('DMY')
  })
})

describe('cuotas', () => {
  it('con la palabra o sueltas antes del monto', () => {
    expect(findInstallment(' FARMACIA CUOTA 03/06 20.000 ')).toMatchObject({ n: 3, of: 6 })
    expect(findInstallment(' LOJA Parcela 2 de 10 R$ 50,00 ')).toMatchObject({ n: 2, of: 10 })
    expect(findInstallment(' TIENDA C.04/12 10.000 ')).toMatchObject({ n: 4, of: 12 })
    expect(findInstallment(' TIENDA 03/06 15.000 ')).toMatchObject({ n: 3, of: 6 })
    expect(findInstallment(' TIENDA 12/11 15.000 ')).toBeNull() // n > of: no es cuota
  })
})

describe('resumen completo', () => {
  const es = [
    'ESTADO DE CUENTA TARJETA DE CRÉDITO',
    'Fecha de cierre 20/11/2026   Vencimiento 05/12/2026',
    'FECHA  DESCRIPCIÓN  MONTO',
    '15/11 SUPERMERCADO LIDER 45.990',
    '16/11 FARMACIA CENTRAL CUOTA 03/06 120.000 20.000',
    '15 nov. COMPRA PANADERIA SOL $ 1.234,56',
    '02/11/2026 01/11 TIENDA ROPA 03/06 $ 15.000,00',
    '17/11 SU PAGO GRACIAS -300.000',
    '18/11 DEVOLUCION TIENDA ROPA 5.000',
    '19/11 SERVICIO STREAMING US$ 12,99',
    '12/11 SALDO ANTERIOR 100.000',
    'TOTAL A PAGAR 512.345',
    'PAGO MÍNIMO 25.000',
    '001234 22/11 UBER TRIP 7.850',
  ]
  it('español (Chile/Argentina): fecha, comercio, monto, cuotas, pagos y devoluciones', () => {
    const rows = parseStatementLines(es, { now: NOW }).map(short)
    expect(rows).toEqual([
      ['2026-11-15', 'SUPERMERCADO LIDER', '-45990', 'charge', null, ''],
      ['2026-11-16', 'FARMACIA CENTRAL (3/6)', '-20000', 'charge', null, '3/6'],
      ['2026-11-15', 'COMPRA PANADERIA SOL', '-1234.56', 'charge', null, ''],
      ['2026-11-02', 'TIENDA ROPA (3/6)', '-15000', 'charge', null, '3/6'],
      ['2026-11-17', 'SU PAGO GRACIAS', '300000', 'payment', null, ''],
      ['2026-11-18', 'DEVOLUCION TIENDA ROPA', '5000', 'credit', null, ''],
      ['2026-11-19', 'SERVICIO STREAMING', '-12.99', 'charge', 'USD', ''],
      ['2026-11-22', 'UBER TRIP', '-7850', 'charge', null, ''],
    ])
  })
  it('portugués (Brasil): mês por extenso, R$ e parcelas; dezembro antes do fechamento é do ano anterior', () => {
    const pt = ['Fatura fechada em 20/11/2026', '05 dez PADARIA PAO QUENTE R$ 89,90', '23/10 POSTO NORTE Parcela 2/10 R$ 150,00', '24/10 ESTORNO LOJA R$ 30,00', '25/10 PAGAMENTO RECEBIDO -R$ 900,00']
    expect(parseStatementLines(pt, { now: NOW }).map(short)).toEqual([
      ['2025-12-05', 'PADARIA PAO QUENTE', '-89.9', 'charge', 'BRL', ''],
      ['2026-10-23', 'POSTO NORTE (2/10)', '-150', 'charge', 'BRL', '2/10'],
      ['2026-10-24', 'ESTORNO LOJA', '30', 'credit', 'BRL', ''],
      ['2026-10-25', 'PAGAMENTO RECEBIDO', '900', 'payment', 'BRL', ''],
    ])
  })
  it('inglés: Nov 21, 1,234.56, refund y payment thank you', () => {
    const en = ['Statement closing date 11/20/2026', 'Nov 21 COFFEE SHOP 4.50', '11/18 HARDWARE STORE 1,234.56', '11/19 REFUND HARDWARE STORE 34.56', '11/19 PAYMENT THANK YOU -500.00', 'New balance 1,200.00']
    expect(parseStatementLines(en, { now: NOW, locale: 'en-US' }).map(short)).toEqual([
      ['2026-11-21', 'COFFEE SHOP', '-4.5', 'charge', null, ''],
      ['2026-11-18', 'HARDWARE STORE', '-1234.56', 'charge', null, ''],
      ['2026-11-19', 'REFUND HARDWARE STORE', '34.56', 'credit', null, ''],
      ['2026-11-19', 'PAYMENT THANK YOU', '500', 'payment', null, ''],
    ])
  })
  it('sin fecha de cierre, el año sale de hoy', () => {
    expect(parseStatementLine('03/12 KIOSCO 2.500', { ref: NOW }).fecha).toBe('2026-12-03')
  })
  it('una línea sin fecha o sin monto no es un movimiento', () => {
    expect(parseStatementLine('SUPERMERCADO 45.990')).toBeNull()
    expect(parseStatementLine('15/11 SUPERMERCADO')).toBeNull()
  })
  it('lectura de captura: el 0 por O solo en la descripción', () => {
    expect(fixOcrZeros('SUPERMERCAD0 L1DER')).toBe('SUPERMERCADO L1DER')
    expect(fixOcrZeros('LOCAL 200 AV200')).toBe('LOCAL 200 AV200')
    const r = parseStatementLine('16/10 SUPERMERCAD0 NORTE 10.500', { ref: NOW })
    expect(r.descripcion).toBe('SUPERMERCADO NORTE')
    expect(r.monto).toBe('-10500')
    expect(r.fecha).toBe('2026-10-16')
  })
})

describe('captura: renglones por solape vertical', () => {
  it('fragmentos con tops apenas distintos (iOS) forman un renglón, de izquierda a derecha', () => {
    const lines = [
      { text: 'SUPERMERCADO', top: 0.30, left: 0.2438, width: 0.3, height: 0.016 },
      { text: '45.990', top: 0.302, left: 0.7495, width: 0.1, height: 0.016 },
      { text: '15/11', top: 0.3065, left: 0.0608, width: 0.08, height: 0.016 },
      { text: '16/11 FARMACIA', top: 0.33, left: 0.06, width: 0.3, height: 0.016 },
      { text: '12.500', top: 0.331, left: 0.75, width: 0.1, height: 0.016 },
      { text: 'Fecha de cierre 20/11/2026', top: 0.10, left: 0.05, width: 0.5, height: 0.016 },
    ]
    expect(groupOcrLines(lines)).toEqual(['Fecha de cierre 20/11/2026', '15/11 SUPERMERCADO 45.990', '16/11 FARMACIA 12.500'])
  })
  it('sin coordenadas: cada texto es su renglón', () => {
    expect(groupOcrLines([{ text: 'a' }, { text: ' ' }, { text: 'b' }])).toEqual(['a', 'b'])
  })
  it('de la captura a las filas de Importar, con la revisión de siempre', () => {
    const boxes = [
      { text: 'Cierre 20/11/2026', top: 0.05, left: 0.1, height: 0.02 },
      { text: '15/11', top: 0.3065, left: 0.06, height: 0.016 },
      { text: 'SUPERMERCADO', top: 0.30, left: 0.24, height: 0.016 },
      { text: '45.990', top: 0.302, left: 0.75, height: 0.016 },
      { text: '17/11 SU PAGO GRACIAS', top: 0.40, left: 0.06, height: 0.016 },
      { text: '-300.000', top: 0.401, left: 0.75, height: 0.016 },
      { text: '19/11 STREAMING USD 12,99', top: 0.45, left: 0.06, height: 0.016 },
    ]
    const parsed = statementFromBoxes(boxes, { now: NOW, source: 'image' })
    expect(parsed.rows.map(r => [r.fecha, r.descripcion, r.monto])).toEqual([
      ['2026-11-15', 'SUPERMERCADO', '-45990'],
      ['2026-11-17', 'SU PAGO GRACIAS', '300000'],
      ['2026-11-19', 'STREAMING', '-12.99'],
    ])
    const validated = validateRows(parsed.rows, STATEMENT_MAPPING, STATEMENT_CONFIG)
    const existing = [{ date: '2026-11-15', description: 'super', amount: 45990 }]
    const dup = detectDuplicates(validated, existing).map(r => ({ ...r, _include: r.status === 'valid' }))
    const rows = withStatementMeta(dup, parsed.meta, 'CLP')
    expect(rows.map(r => [r.type, r.amount, r.status, r._include])).toEqual([
      ['expense', 45990, 'duplicate', false], // ya registrado a mano: marcado como duplicado
      ['income', 300000, 'valid', false],     // pago de la tarjeta: sin marcar
      ['expense', 12.99, 'valid', false],     // en USD con cuenta en CLP: sin marcar
    ])
    expect(rows[1].stmt.kind).toBe('payment')
    expect(rows[2].stmt).toMatchObject({ currency: 'USD', foreign: true })
  })
  it('sin texto o sin movimientos: errores con código', () => {
    expect(() => statementFromBoxes([], { source: 'pdf' })).toThrow(expect.objectContaining({ code: 'stmtScanned' }))
    expect(() => statementFromBoxes([], { source: 'image' })).toThrow(expect.objectContaining({ code: 'stmtNoText' }))
    expect(() => statementFromBoxes([{ text: 'hola' }])).toThrow(expect.objectContaining({ code: 'stmtEmpty' }))
  })
})

describe('editar una fila en la revisión', () => {
  const row = { _rowIndex: 0, date: '2026-11-15', description: 'SUPERMERCAD0', amount: 4599, type: 'expense', status: 'valid', errors: [], _include: true }
  it('corrige monto y descripción y vuelve a buscar duplicados', () => {
    const existing = [{ date: '2026-11-15', description: 'super', amount: 45990 }]
    const r = editStatementRow(row, { description: 'SUPERMERCADO', amount: 45990 }, existing)
    expect(r).toMatchObject({ description: 'SUPERMERCADO', amount: 45990, status: 'duplicate', isProbableDuplicate: true })
  })
  it('un monto en otra moneda corregido deja de marcarse como de otra moneda', () => {
    const foreign = { ...row, amount: 12.99, stmt: { kind: 'charge', currency: 'USD', foreign: true } }
    expect(editStatementRow(foreign, { amount: 52000 }, []).stmt.foreign).toBe(false)
    expect(editStatementRow(foreign, { description: 'X' }, []).stmt.foreign).toBe(true)
  })
  it('una fecha o monto inválido deja la fila con error y sin marcar', () => {
    expect(editStatementRow(row, { date: '', amount: 0 }, [])).toMatchObject({ status: 'error', errors: ['date', 'amount'], _include: false })
  })
})
