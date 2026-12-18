// @ts-check
// src/pages/Import/statement/statementParser.js — resumen de la tarjeta de
// crédito (benchmark 18-dic-2026, LatAm P10; Fase 3, punto 3.4). Lógica PURA:
// sin red, sin DOM, sin Capacitor. Se carga con import() al elegir el archivo.
//
// Entrada: las líneas de texto del resumen, ya ordenadas de arriba abajo
// (del PDF con texto o de la lectura de una captura en el teléfono, agrupadas
// por altura con groupOcrLines). Salida: filas con la misma forma que el resto
// de Importar ({fecha, descripcion, monto}) más datos para la revisión (cuotas,
// moneda, si es un pago de la tarjeta). La persona revisa cada fila antes de
// importar: esto es una lectura heurística, nunca se importa nada solo.
//
// Formatos que entiende (los más comunes de los resúmenes de LatAm, Brasil y en
// inglés):
//   fecha        15/11 · 15/11/2026 · 15-11-26 · 2026-11-15 · 15 nov. · 15 NOV 26
//                · 15 de noviembre · Nov 15 · 15 dez
//   monto        45.990 · 1.234,56 · 1,234.56 · $ 1.234,56 · US$ 12,50 · R$ 89,90
//                · -1.234,56 · 1.234,56- · (1.234,56)
//   cuotas       CUOTA 03/06 · C.03/06 · Parcela 3/6 · 3 de 6 (con la palabra) ·
//                3/6 suelto antes del monto
// Sin año en la fecha: se toma el del cierre del resumen (la fecha completa más
// reciente del documento) o, si no hay, el de hoy; un mes posterior al cierre
// es del año anterior.

export const MAX_STATEMENT_ROWS = 1000

// ── Texto ────────────────────────────────────────────────────────────────────
/** Mayúsculas, sin tildes ni signos raros: para comparar palabras clave. @param {string} s */
export function norm(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
}

// ── Meses ────────────────────────────────────────────────────────────────────
// es, pt, en y de, con y sin abreviar. 'mar' y 'may' valen igual en varios idiomas.
const MONTHS = /** @type {Record<string, number>} */ ({})
;[
  [1, 'ene enero jan janeiro january januar jän'],
  [2, 'feb febrero fev fevereiro february februar'],
  [3, 'mar marzo marco march marz maerz mrz'],
  [4, 'abr abril apr april'],
  [5, 'may mayo mai maio'],
  [6, 'jun junio junho june juni'],
  [7, 'jul julio julho july juli'],
  [8, 'ago agosto aug august'],
  [9, 'sep sept set septiembre setiembre setembro september'],
  [10, 'oct octubre out outubro october okt oktober'],
  [11, 'nov noviembre novembro november'],
  [12, 'dic diciembre dez dezembro dec december dezember'],
].forEach(([m, names]) => String(names).split(' ').forEach(n => { MONTHS[norm(n)] = Number(m) }))

/** Número de mes de un nombre ('nov.', 'Dezembro') o 0. @param {string} name */
export function monthFromName(name) {
  return MONTHS[norm(name).replace(/\.$/, '')] || 0
}

const MONTH_WORD = '([A-Za-zÀ-ÿ]{3,10})\\.?'
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0')

/** @typedef {{ d: number, m: number, y: number | null, len: number }} DateHit */

// Una fecha al principio de `s` (después de espacios). null si no hay.
/** @param {string} s @param {'DMY'|'MDY'} order @returns {DateHit | null} */
export function dateAtStart(s, order = 'DMY') {
  const lead = (s.match(/^\s*/) || [''])[0].length
  const t = s.slice(lead)
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?!\d)/)
  if (m) return valid({ y: +m[1], m: +m[2], d: +m[3], len: lead + m[0].length })
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?![\d.,])/)
  if (m) {
    const [a, b] = [+m[1], +m[2]]
    const [d, mo] = order === 'MDY' ? [b, a] : [a, b]
    return valid({ d, m: mo, y: m[3] ? fullYear(m[3]) : null, len: lead + m[0].length })
  }
  // "15 nov." · "15 de noviembre" · "15-NOV-26" · "15 NOV 2026"
  m = t.match(new RegExp(`^(\\d{1,2})(?:\\s+de)?[\\s/-]*${MONTH_WORD}(?:(?:\\s+de\\s+|[/-]|\\s+)(\\d{4}|\\d{2})(?=$|\\s+[^\\d\\s]|\\s*$))?`))
  if (m && monthFromName(m[2])) {
    return valid({ d: +m[1], m: monthFromName(m[2]), y: m[3] ? fullYear(m[3]) : null, len: lead + m[0].length })
  }
  // "Nov 15" · "Nov 15, 2026"
  m = t.match(new RegExp(`^${MONTH_WORD}\\s+(\\d{1,2})(?!\\d)(?:,?\\s+(\\d{4}))?`))
  if (m && monthFromName(m[1])) {
    return valid({ d: +m[2], m: monthFromName(m[1]), y: m[3] ? +m[3] : null, len: lead + m[0].length })
  }
  return null
}

/** @param {string} y */
function fullYear(y) { return y.length === 2 ? 2000 + Number(y) : Number(y) }
/** @param {DateHit} h */
function valid(h) { return h.m >= 1 && h.m <= 12 && h.d >= 1 && h.d <= 31 && (h.y === null || (h.y >= 1990 && h.y <= 2100)) ? h : null }

// ¿DD/MM o MM/DD? Evidencia del documento (un campo > 12 no es mes); si es
// ambiguo, el de la región (en-US → MM/DD), y si no, DD/MM.
/** @param {string[]} lines @param {string} [locale] @returns {'DMY'|'MDY'} */
export function statementDateOrder(lines, locale = '') {
  let first = false, second = false
  for (const l of lines) {
    const m = String(l).match(/^\s*(\d{1,2})[/.-](\d{1,2})(?![\d.,])/)
    if (!m) continue
    if (+m[1] > 12) first = true
    if (+m[2] > 12) second = true
  }
  if (first && !second) return 'DMY'
  if (second && !first) return 'MDY'
  return String(locale).split(/[-_]/)[1]?.toUpperCase() === 'US' ? 'MDY' : 'DMY'
}

// Fecha de cierre: la fecha completa (con año) más reciente del documento, en
// cualquier parte de la línea ("Fecha de cierre 20/11/2026", "Período …"). Las
// de más de un mes en el futuro no cuentan (un vencimiento lejano, un error).
/** @param {string[]} lines @param {'DMY'|'MDY'} order @param {Date} now */
export function statementClosing(lines, order, now) {
  const limit = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate())
  let best = null
  for (const l of lines) {
    const s = String(l)
    for (let i = 0; i < s.length; i++) {
      if (i > 0 && /[\w]/.test(s[i - 1])) continue
      const h = dateAtStart(s.slice(i), order)
      if (!h || h.y === null) continue
      const dt = new Date(h.y, h.m - 1, h.d)
      if (dt > limit) continue
      if (!best || dt > best) best = dt
    }
  }
  return best
}

/** Año de una fecha sin año, según el cierre. @param {number} m @param {Date} ref */
export function yearFor(m, ref) {
  return m > ref.getMonth() + 1 ? ref.getFullYear() - 1 : ref.getFullYear()
}

// ── Montos ───────────────────────────────────────────────────────────────────
const CUR = '(?:US\\$|U\\$S|U\\$D|R\\$|S\\/\\.?|USD|EUR|BRL|ARS|CLP|COP|PEN|MXN|UYU|PYG|BOB|VES|Bs\\.?|€|\\$)'
const NUM = '(?:\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d+[.,]\\d{1,2}|\\d+)'
// Signo antes o después, paréntesis, moneda antes o después (con o sin espacio).
const AMOUNT_RE = new RegExp(`(\\()?(-)?\\s?(${CUR})?\\s?(-)?(${NUM})(-)?(\\))?(?:\\s?(${CUR}|CR|DB)\\b)?`, 'g')

const CURRENCY_OF = /** @type {Record<string, string>} */ ({
  'US$': 'USD', 'U$S': 'USD', 'U$D': 'USD', USD: 'USD', 'R$': 'BRL', BRL: 'BRL', '€': 'EUR', EUR: 'EUR',
  ARS: 'ARS', CLP: 'CLP', COP: 'COP', PEN: 'PEN', 'S/': 'PEN', 'S/.': 'PEN', MXN: 'MXN', UYU: 'UYU',
  PYG: 'PYG', BOB: 'BOB', VES: 'VES', BS: 'VES', 'BS.': 'VES',
})

/** Código de moneda de un símbolo; '$' solo no dice cuál (null). @param {string | undefined} sym */
export function currencyOf(sym) {
  if (!sym) return null
  return CURRENCY_OF[sym.toUpperCase()] || null
}

/**
 * Número de un texto de monto: 45.990 → 45990, 1.234,56 → 1234.56,
 * 1,234.56 → 1234.56, 12,5 → 12.5. null si no es un número.
 * @param {string} raw
 */
export function amountValue(raw) {
  const s = String(raw ?? '').replace(/[^\d.,]/g, '')
  if (!s || !/\d/.test(s)) return null
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',')
  const sepIdx = Math.max(lastDot, lastComma)
  let intPart = s, dec = ''
  if (sepIdx >= 0) {
    const after = s.slice(sepIdx + 1)
    // Separador decimal: 1 o 2 dígitos al final. Tres dígitos tras el último
    // separador = miles (45.990, 1,234).
    if (after.length >= 1 && after.length <= 2) { intPart = s.slice(0, sepIdx); dec = after }
  }
  const n = Number(intPart.replace(/[.,]/g, '') + (dec ? `.${dec}` : ''))
  return Number.isFinite(n) ? n : null
}

/**
 * @typedef {{ value: number, negative: boolean, currency: string | null, start: number, end: number, text: string, hasSep: boolean, hasCur: boolean }} AmountHit
 */

/** Montos de `s` (desde `from`), en orden. @param {string} s @param {number} [from] @returns {AmountHit[]} */
export function findAmounts(s, from = 0) {
  const out = []
  AMOUNT_RE.lastIndex = from
  let m
  while ((m = AMOUNT_RE.exec(s))) {
    if (!m[0].trim()) { AMOUNT_RE.lastIndex++; continue }
    const start = m.index + (m[0].length - m[0].trimStart().length)
    const before = start > 0 ? s[start - 1] : ' '
    const afterIdx = m.index + m[0].length
    const after = afterIdx < s.length ? s[afterIdx] : ' '
    // Pegado a letras o a "/" no es un monto (A123, 03/06, 4x).
    if (/[A-Za-zÀ-ÿ/]/.test(before) && !m[3]) continue
    if (/[A-Za-zÀ-ÿ/]/.test(after) && !m[8]) continue
    const value = amountValue(m[5])
    if (value === null) continue
    const sym = m[3] || (m[8] && m[8] !== 'CR' && m[8] !== 'DB' ? m[8] : undefined)
    out.push({
      value,
      negative: !!(m[2] || m[4] || m[6] || (m[1] && m[7]) || m[8] === 'CR'),
      currency: currencyOf(sym),
      start, end: afterIdx, text: m[0].trim(),
      hasSep: /[.,]/.test(m[5]), hasCur: !!sym,
    })
  }
  return out
}

// ── Cuotas ───────────────────────────────────────────────────────────────────
const INST_WORD = /\b(?:CUOTAS?|CTA\.?|C\.|PARCELAS?|PARC\.?|PARCELA|INSTALL?MENTS?|INST\.?|RATE)\s*:?\s*(\d{1,2})\s*(?:\/|DE|OF|VON)\s*(\d{1,2})\b/i
const INST_BARE = /(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/

/**
 * Cuota "n de of" en la línea, o null. Con la palabra (CUOTA 03/06) siempre;
 * suelta (03/06) solo si n ≤ of y of entre 2 y 60.
 * @param {string} s
 * @returns {{ n: number, of: number, start: number, end: number } | null}
 */
export function findInstallment(s) {
  let m = s.match(INST_WORD)
  if (m && m.index !== undefined) {
    const n = +m[1], of = +m[2]
    if (n >= 1 && of >= 1 && n <= of && of <= 60) return { n, of, start: m.index, end: m.index + m[0].length }
  }
  m = s.match(INST_BARE)
  if (m && m.index !== undefined) {
    const n = +m[1], of = +m[2]
    const start = m.index + (m[0].length - m[0].trimStart().length)
    if (n >= 1 && n <= of && of >= 2 && of <= 60) return { n, of, start, end: m.index + m[0].length }
  }
  return null
}

// ── Palabras clave ───────────────────────────────────────────────────────────
// Líneas de resumen (no son movimientos): totales, saldos, límites, fechas.
const SUMMARY = /^(SUB ?TOTAL|TOTAL|SALDO|PAGO MINIMO|PAGAMENTO MINIMO|MINIMUM PAYMENT|MINDESTBETRAG|LIMITE|LIMIT|CUPO|DISPONIBLE|VENCIMIENTO|VENCIMENTO|VTO|DUE DATE|FECHA DE (CIERRE|VENCIMIENTO|PAGO)|CIERRE|PERIODO|TASA|CAE|TEA|TNA|CFT|STATEMENT|CLOSING|NEW BALANCE|PREVIOUS BALANCE|BALANCE|SUMME|KONTOSTAND)\b/
// Pago de la tarjeta: no es un ingreso, es plata que ya salió de otra cuenta.
const PAYMENT = /\b(SU PAGO|PAGO (DE |DEL |A )?(LA )?TARJETA|PAGO RECIBIDO|PAGO EN LINEA|PAGO GRACIAS|GRACIAS POR SU PAGO|PAGAMENTO (RECEBIDO|EFETUADO|DA FATURA)|PAYMENT (RECEIVED|THANK YOU)|AUTOPAY|ZAHLUNG ERHALTEN)\b/
const PAYMENT_START = /^(PAGO|PAGAMENTO|PAYMENT|ZAHLUNG)\b/
// Devoluciones: restan gasto, entran como ingreso.
const REFUND = /\b(DEVOLUCION|REVERSO|REVERSA|REVERSION|ANULACION|REEMBOLSO|REINTEGRO|BONIFICACION|ESTORNO|CREDITO|NOTA DE CREDITO|REFUND|REVERSAL|CASHBACK|GUTSCHRIFT|ERSTATTUNG)\b/

/**
 * La lectura de capturas a veces toma la O por un cero dentro de una palabra
 * ("SUPERMERCAD0"). Solo en la descripción (nunca en fechas ni montos): un 0
 * pegado a letras en una palabra con al menos dos letras pasa a O.
 * @param {string} s
 */
export function fixOcrZeros(s) {
  return String(s).replace(/[A-Za-zÀ-ÿ0-9]+/g, w => {
    if (!/0/.test(w) || (w.match(/[A-Za-zÀ-ÿ]/g) || []).length < 2 || /\d[1-9]|[1-9]\d/.test(w)) return w
    return w.replace(/(?<=[A-Za-zÀ-ÿ])0+|0+(?=[A-Za-zÀ-ÿ])/g, z => (/[a-zà-ÿ]/.test(w) && !/[A-Z]/.test(w) ? 'o' : 'O').repeat(z.length))
  })
}

/**
 * @typedef {{ _rowIndex: number, fecha: string, descripcion: string, monto: string,
 *   amount: number, kind: 'charge'|'credit'|'payment', cuotas: { n: number, of: number } | null,
 *   currency: string | null, line: string }} StatementRow
 */

/**
 * Una línea → movimiento, o null si no lo es.
 * @param {string} line
 * @param {{ order?: 'DMY'|'MDY', ref?: Date }} [opts]
 * @returns {Omit<StatementRow, '_rowIndex'> | null}
 */
export function parseStatementLine(line, { order = 'DMY', ref = new Date() } = {}) {
  const raw = String(line ?? '').replace(/\s+/g, ' ').trim()
  if (raw.length < 6) return null
  // Un número de comprobante corto antes de la fecha ("001234 15/11 …").
  let s = raw
  const pre = s.match(/^[\d*#-]{3,12}\s+(?=\d)/)
  let hit = dateAtStart(s, order)
  if (!hit && pre) { s = s.slice(pre[0].length); hit = dateAtStart(s, order) }
  if (!hit) return null
  let rest = s.slice(hit.len)
  // Segunda fecha (de proceso u origen) seguida de la primera: se descarta.
  for (let k = 0; k < 2; k++) {
    const h2 = dateAtStart(rest, order)
    if (!h2 || !/^\s*\S/.test(rest)) break
    rest = rest.slice(h2.len)
  }
  rest = ' ' + rest.trim() + ' '
  const inst = findInstallment(rest)
  const amounts = findAmounts(rest).filter(a => !inst || a.end <= inst.start || a.start >= inst.end)
  // Montos "de verdad": con separador o con moneda; un entero suelto solo si
  // es lo último de la línea (resúmenes sin separador de miles).
  const strong = amounts.filter(a => a.hasSep || a.hasCur)
  const last = amounts[amounts.length - 1]
  const lastIsTail = last && !rest.slice(last.end).trim().replace(/^(CR|DB)\b/i, '')
  const pool = strong.length ? strong : (lastIsTail && last.value >= 1 ? [last] : [])
  if (!pool.length) return null
  // El último monto es el que se cobra en este resumen (con cuotas, el valor
  // de la cuota; con pesos y dólares, la columna que trae dato).
  const amt = pool[pool.length - 1]
  if (!amt.value) return null
  const descStart = 0
  const descEnd = inst && inst.start < amt.start ? Math.min(inst.start, pool[0].start) : pool[0].start
  let desc = rest.slice(descStart, Math.max(descStart, descEnd))
  if (inst && inst.start >= descEnd) { /* cuota después del monto: ya fuera */ }
  desc = desc.replace(INST_WORD, ' ').replace(/[|·•]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–:*]+|[\s\-–:*]+$/g, '').trim()
  desc = fixOcrZeros(desc)
  const key = norm(desc)
  if (!key || !/[A-Z]/.test(key)) return null
  if (SUMMARY.test(key)) return null
  const credit = amt.negative || REFUND.test(key)
  const kind = PAYMENT.test(key) || (credit && PAYMENT_START.test(key)) ? 'payment' : credit ? 'credit' : 'charge'
  const y = hit.y ?? yearFor(hit.m, ref)
  const signed = kind === 'charge' ? -amt.value : amt.value
  const cuotas = inst ? { n: inst.n, of: inst.of } : null
  return {
    fecha: `${y}-${pad(hit.m)}-${pad(hit.d)}`,
    descripcion: cuotas ? `${desc} (${cuotas.n}/${cuotas.of})` : desc,
    monto: String(Math.round(signed * 100) / 100),
    amount: amt.value,
    kind,
    cuotas,
    currency: amt.currency,
    line: raw,
  }
}

/**
 * Todas las líneas → movimientos.
 * @param {string[]} lines
 * @param {{ locale?: string, now?: Date }} [opts]
 * @returns {StatementRow[]}
 */
export function parseStatementLines(lines, { locale = '', now = new Date() } = {}) {
  const list = (lines || []).map(l => String(l ?? '')).filter(l => l.trim())
  const order = statementDateOrder(list, locale)
  const ref = statementClosing(list, order, now) || now
  /** @type {StatementRow[]} */
  const rows = []
  for (const l of list) {
    const r = parseStatementLine(l, { order, ref })
    if (r) rows.push({ _rowIndex: rows.length, ...r })
    if (rows.length >= MAX_STATEMENT_ROWS) break
  }
  return rows
}

// ── Captura: líneas leídas en el teléfono → renglones ─────────────────────────
/**
 * @typedef {{ text: string, top?: number, left?: number, width?: number, height?: number }} OcrLine
 */

/**
 * Agrupa las líneas que devuelve el reconocimiento de texto (coordenadas de 0 a
 * 1, desde arriba a la izquierda) en renglones: las que se solapan en altura
 * van juntas, de izquierda a derecha. Así "15/11", "SUPERMERCADO" y "45.990",
 * que el teléfono devuelve como tres fragmentos con tops apenas distintos
 * (0,3065 · 0,300 · 0,302), quedan en una línea. Sin coordenadas, cada texto
 * es su propio renglón, en el orden recibido.
 * @param {OcrLine[]} lines
 * @param {{ minOverlap?: number }} [opts]  solape vertical mínimo, en fracción del alto menor (0,4)
 * @returns {string[]}
 */
export function groupOcrLines(lines, { minOverlap = 0.4 } = {}) {
  const num = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const items = []
  const loose = []
  for (const l of Array.isArray(lines) ? lines : []) {
    const text = String(l?.text ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    const top = num(l?.top), left = num(l?.left), h = num(l?.height)
    if (top === null || left === null) { loose.push(text); continue }
    const height = h !== null && h > 0 ? h : 0.012
    items.push({ text, left, top, bottom: top + height, h: height })
  }
  if (!items.length) return loose
  items.sort((a, b) => (a.top + a.bottom) - (b.top + b.bottom) || a.left - b.left)
  /** @type {{ top: number, bottom: number, parts: typeof items }[]} */
  const rows = []
  for (const it of items) {
    const r = rows[rows.length - 1]
    if (r) {
      const rh = r.bottom - r.top
      const overlap = Math.min(r.bottom, it.bottom) - Math.max(r.top, it.top)
      if (overlap >= minOverlap * Math.min(rh, it.h)) {
        r.parts.push(it)
        // Franja del renglón = promedio de sus partes (no la unión: así no se encadenan renglones).
        r.top = r.parts.reduce((s, p) => s + p.top, 0) / r.parts.length
        r.bottom = r.parts.reduce((s, p) => s + p.bottom, 0) / r.parts.length
        continue
      }
    }
    rows.push({ top: it.top, bottom: it.bottom, parts: [it] })
  }
  return [...rows.map(r => r.parts.sort((a, b) => a.left - b.left).map(p => p.text).join(' ')), ...loose]
}
