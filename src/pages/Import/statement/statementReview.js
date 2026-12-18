// src/pages/Import/statement/statementReview.js — lo que la pantalla Importar
// necesita del resumen de la tarjeta sin cargar el lector (statementImport.js
// y statementParser.js llegan con import() al elegir el archivo).
import { detectDuplicates } from '../fileParser.js'

export const STATEMENT_HEADERS = ['fecha', 'descripcion', 'monto']
export const STATEMENT_MAPPING = Object.freeze({ date: 'fecha', description: 'descripcion', amount: 'monto', debit: '', credit: '', category: '', account: '' })
// Cargos con signo negativo (gasto), devoluciones y pagos positivos.
export const STATEMENT_CONFIG = Object.freeze({ mode: 'single', negativeIsExpense: true, dateOrder: 'DMY' })

// Revisión: fila validada + datos del resumen. Pagos de la tarjeta y montos en
// otra moneda quedan sin marcar (la persona decide); el resto, como siempre.
export function withStatementMeta(rows, meta, mainCurrency) {
  const main = String(mainCurrency || '').toUpperCase()
  return rows.map(r => {
    const m = meta?.[r._rowIndex]
    if (!m) return r
    const foreign = !!m.currency && !!main && m.currency !== main
    const hold = m.kind === 'payment' || foreign
    return { ...r, stmt: { kind: m.kind, cuotas: m.cuotas, currency: m.currency, foreign }, _include: hold ? false : r._include }
  })
}

// Una fila del resumen editada en la revisión: se vuelve a validar y a buscar
// duplicados (contra lo ya guardado). Un error la deja sin marcar.
export function editStatementRow(row, patch, existing) {
  const next = { ...row, ...patch }
  // Monto en otra moneda corregido a mano: ya está en la moneda principal.
  if (next.stmt?.foreign && patch.amount !== undefined && Number(patch.amount) !== Number(row.amount)) next.stmt = { ...next.stmt, foreign: false }
  const errors = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(next.date || ''))) errors.push('date')
  if (!(Number(next.amount) > 0)) errors.push('amount')
  if (!String(next.description || '').trim()) errors.push('description')
  if (errors.length) return { ...next, status: 'error', errors, _include: false }
  const [checked] = detectDuplicates([{ ...next, originalDescription: next.description, status: 'valid', errors: [] }], existing || [])
  return checked
}

