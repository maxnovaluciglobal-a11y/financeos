// src/pages/Dashboard/recentMovements.js — "Últimos movimientos" del Inicio
// (revisión integral, 17-dic-2026, F-02: bloque 4 de 5). Puro, sin React.
// Los últimos registros hasta hoy (ingresos y gastos), del más nuevo al más
// viejo; a igual fecha, el último cargado primero. Sin apartados (no son
// gasto, utils/setAside.js) ni movimientos con fecha futura. Quien llama ya
// sacó los de inversión (r.inv), como useHomeData.
import { isSetAside } from '../../utils/setAside.js'

export const RECENT_LIMIT = 4

export function recentMovements({ incomes = [], expenses = [], today, limit = RECENT_LIMIT }) {
  const rows = []
  const push = (r, kind) => {
    if (!r || typeof r.date !== 'string' || isSetAside(r)) return
    if (today && r.date.slice(0, 10) > today) return
    rows.push({ kind, rec: r, key: `${kind}-${r.id ?? rows.length}` })
  }
  for (const r of incomes || []) push(r, 'income')
  for (const r of expenses || []) push(r, 'expense')
  rows.sort((a, b) => (b.rec.date.slice(0, 10).localeCompare(a.rec.date.slice(0, 10)))
    || String(b.rec.createdAt || '').localeCompare(String(a.rec.createdAt || '')))
  return rows.slice(0, Math.max(0, limit))
}
