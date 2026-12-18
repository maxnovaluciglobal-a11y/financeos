// src/pages/Import/statement/statementImport.js — del archivo (PDF con texto)
// o de la captura (texto leído en el teléfono) a las filas de Importar.
// Todo en el dispositivo: nada de fetch ni de servidor. La persona revisa cada
// fila en el paso "Revisar" antes de importar.
import { parseStatementLines, groupOcrLines } from './statementParser.js'

import { STATEMENT_HEADERS } from './statementReview.js'

function stmtError(code) {
  const e = new Error(code)
  e.code = code
  return e
}

/**
 * Bloques con posición (OCR o PDF) → { headers, rows, totalLines, sourceType, meta }.
 * meta[_rowIndex] = { kind, cuotas, currency } para la revisión.
 */
export function statementFromBoxes(boxes, { locale, now, source = 'pdf' } = {}) {
  const lines = groupOcrLines(boxes)
  if (!lines.length) throw stmtError(source === 'pdf' ? 'stmtScanned' : 'stmtNoText')
  const rows = parseStatementLines(lines, { locale, now })
  if (!rows.length) throw stmtError('stmtEmpty')
  const meta = {}
  for (const r of rows) meta[r._rowIndex] = { kind: r.kind, cuotas: r.cuotas, currency: r.currency }
  return {
    headers: STATEMENT_HEADERS,
    rows: rows.map(r => ({ _rowIndex: r._rowIndex, fecha: r.fecha, descripcion: r.descripcion, monto: r.monto })),
    totalLines: rows.length,
    sourceType: 'statement',
    statementSource: source,
    meta,
  }
}

export async function readStatementPdf(file, { password, locale, now } = {}) {
  const { openPdf, extractPdfBoxes } = await import('../fileParser.js')
  const doc = await openPdf(file, password)
  try {
    return statementFromBoxes(await extractPdfBoxes(doc), { locale, now, source: 'pdf' })
  } finally {
    try { doc.destroy?.() } catch { /* nada que liberar */ }
  }
}

// Captura: por ruta (imagen compartida a moyiq) o por archivo elegido en Importar.
export async function readStatementImage({ path, file, locale, now, win } = {}) {
  const ocr = await import('../../../native/ocr.js')
  const lines = path ? await ocr.recognizeText(path, win) : await ocr.recognizePickedImage(file, win)
  return statementFromBoxes(lines, { locale, now, source: 'image' })
}
