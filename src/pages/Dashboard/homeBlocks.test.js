// Revisión integral (17-dic-2026, F-02/F-03/P-01/P-04, decisión de Walter): el
// Inicio en 5 bloques y nada perdido. Lo que salió del cuerpo del Inicio se
// alcanza en un toque desde Más (o desde "Para hacer").
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { recentMovements, RECENT_LIMIT } from './recentMovements.js'
import { requestAsk, takeAskRequest, ASK_REQUEST_KEY } from './ask/askRequest.js'
import { moreSections } from '../../components/layout/navConfig.js'
import { es, en, pt, de } from '../../i18n/withSections.js'

const home = readFileSync(new URL('./index.jsx', import.meta.url), 'utf8')
const order = (...needles) => needles.map(n => { const i = home.indexOf(n); expect(i, n).toBeGreaterThan(-1); return i })

describe('el Inicio en 5 bloques', () => {
  it('1 · cifra del mes → 2 · Para hacer → 3 · cuentas → 4 · últimos movimientos → 5 · atajos', () => {
    const idx = order('<InicioScene', "t('home.todo.title')", '<InvestShortcut', '<RecentMovements', 'hs.shortcuts')
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
  })
  it('"Para hacer" junta pagos (vencidos primero), por revisar en una fila y los avisos de hoy, sin repetir el fijo de mañana', () => {
    const start = home.indexOf("t('home.todo.title')")
    const end = home.indexOf('<InvestShortcut')
    const block = home.slice(start, end)
    expect(block).toContain('<UpcomingPayments')
    expect(block).toContain('<ReviewInbox sym={sym} compact />')
    expect(block).toContain('<LocalAlertsCard')
    expect(block).toContain('skip={TODO_SKIP_ALERTS}')
    expect(home).toContain("const TODO_SKIP_ALERTS = ['fixedDue']")
    // Señales del mes, a un toque desde el título.
    expect(block).toContain("setPage('coach')")
  })
  it('Pregúntale a moyiq, la lectura del mes, el IQ Score y los presupuestos por categoría salieron del cuerpo del Inicio', () => {
    for (const gone of ['<AskCard', '<MonthReading ', '<BudgetByCategory', '<ScoreCard']) expect(home, gone).not.toContain(gone)
    // La hoja de preguntas sigue: la abre la cabecera y la fila de Más.
    expect(home).toContain('<AskSheet')
    expect(home).toContain('takeAskRequest()')
  })
  it('textos nuevos en los 4 idiomas', () => {
    for (const d of [es, en, pt, de]) for (const k of ['home.todo.title', 'home.recent.title', 'home.recent.viewAll', 'home.recent.empty']) expect(d[k], k).toBeTruthy()
    expect(es['home.todo.title']).toBe('Para hacer')
  })
})

describe('nada se pierde: todo a un toque desde Más', () => {
  it('Más tiene Panorama (cabecera que abre el índice, F-12), Señales del mes y Pregúntale a moyiq', () => {
    for (const country of ['CL', 'AR', 'MX', 'US']) {
      const ids = moreSections(country, {}).flatMap(s => [s.page, ...s.items.map(i => i.id)]).filter(Boolean)
      for (const id of ['panorama', 'coach', 'ask']) expect(ids, `${country}:${id}`).toContain(id)
    }
  })
})

describe('Pregúntale a moyiq desde Más', () => {
  const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m } }
  it('el pedido se toma una sola vez', () => {
    const s = mem()
    expect(takeAskRequest(s)).toBe(false)
    requestAsk(s)
    expect(s.m.get(ASK_REQUEST_KEY)).toBe('1')
    expect(takeAskRequest(s)).toBe(true)
    expect(takeAskRequest(s)).toBe(false)
  })
  it('sin almacenamiento no rompe', () => {
    const broken = { getItem() { throw new Error('x') }, setItem() { throw new Error('x') }, removeItem() {} }
    expect(() => requestAsk(broken)).not.toThrow()
    expect(takeAskRequest(broken)).toBe(false)
  })
})

describe('últimos movimientos', () => {
  const incomes = [{ id: 'i1', date: '2026-12-01', amount: 1000, createdAt: '2026-12-01T10:00:00Z' }]
  const expenses = [
    { id: 'e1', date: '2026-12-10', amount: 50, createdAt: '2026-12-10T09:00:00Z' },
    { id: 'e2', date: '2026-12-10', amount: 70, createdAt: '2026-12-10T18:00:00Z' },
    { id: 'e3', date: '2026-12-15', amount: 20 },
    { id: 'fut', date: '2026-12-30', amount: 999 },
    { id: 'sa', date: '2026-12-16', amount: 300, kind: 'setAside' },
    { id: 'e0', date: '2026-11-28', amount: 5 },
  ]
  it('del más nuevo al más viejo; a igual fecha, el último cargado primero; sin futuros ni apartados', () => {
    const rows = recentMovements({ incomes, expenses, today: '2026-12-17' })
    expect(rows.map(r => r.rec.id)).toEqual(['e3', 'e2', 'e1', 'i1'])
    expect(rows).toHaveLength(RECENT_LIMIT)
    expect(rows[3].kind).toBe('income')
  })
  it('sin movimientos, lista vacía', () => {
    expect(recentMovements({ today: '2026-12-17' })).toEqual([])
  })
})
