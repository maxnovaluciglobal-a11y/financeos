// @ts-check
// src/utils/yearRecap.js — «Tu año en moyiq» (benchmark 18-dic-2026, LatAm P7;
// Fase 2, punto 2.5). Lógica PURA, en el dispositivo: nada sale del teléfono.
//
// Disponible del 1 de diciembre al 31 de enero: en diciembre resume el año en
// curso y en enero el que terminó. Tarjetas (storyCards): total gastado y
// ganado · categoría principal · mes más ahorrador · metas · constancia ·
// inversiones (si el módulo está encendido y hubo aportes) · una frase para el
// año que viene. Sin movimientos de inversión (`inv`) en lo gastado y ganado.
//
// La imagen para compartir (shareLines) lleva SOLO porcentajes salvo que la
// persona encienda «Incluir montos»; con «Ocultar montos» nunca lleva cifras.
import { roundCents } from './monthFigures.js'
import { addDays, parseYMD } from './recurring.js'

export const YEAR_CARD_KEY = 'fos_recap_year_'

/**
 * Año que se resume hoy, o null fuera de la ventana (1-dic a 31-ene).
 * @param {Date} [now]
 */
export function yearRecapYear(now = new Date()) {
  const m = now.getMonth()
  if (m === 11) return now.getFullYear()
  if (m === 0) return now.getFullYear() - 1
  return null
}

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0')
/** Lunes de la semana de `s` ('AAAA-MM-DD'). @param {string} s */
function weekOf(s) {
  const p = parseYMD(s)
  if (!p) return null
  const back = (new Date(p.y, p.m - 1, p.d).getDay() + 6) % 7
  return addDays(s, -back)
}

/**
 * Semanas seguidas con al menos un movimiento: la racha más larga del año.
 * @param {string[]} dates
 */
export function longestWeekStreak(dates) {
  const weeks = [...new Set(dates.map(weekOf).filter(Boolean))].sort()
  let best = 0, run = 0, prev = null
  for (const w of weeks) {
    run = prev && addDays(prev, 7) === w ? run + 1 : 1
    if (run > best) best = run
    prev = w
  }
  return best
}

/**
 * @param {{ incomes?: any[], expenses?: any[], goals?: any[], year: number, investOn?: boolean }} p
 */
export function yearRecap({ incomes = [], expenses = [], goals = [], year, investOn = false }) {
  const y = String(year)
  const inYear = (/** @type {any} */ r) => r && typeof r.date === 'string' && r.date.slice(0, 4) === y
  const inc = (incomes || []).filter(r => inYear(r) && !r.inv)
  const exp = (expenses || []).filter(r => inYear(r) && !r.inv)
  const sum = (/** @type {any[]} */ rows) => roundCents(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0))

  const income = sum(inc)
  const spent = sum(exp)
  const saved = roundCents(income - spent)
  const saveRate = income > 0 ? saved / income : null

  /** @type {Record<string, number>} */
  const byCat = {}
  for (const e of exp) byCat[e.category || ''] = (byCat[e.category || ''] || 0) + (Number(e.amount) || 0)
  const topEntry = Object.entries(byCat).filter(([, a]) => a > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  const topCat = topEntry && spent > 0 ? { cat: topEntry[0], amount: roundCents(topEntry[1]), share: topEntry[1] / spent } : null

  /** @type {Record<string, { income: number, spent: number }>} */
  const byMonth = {}
  for (const [rows, k] of /** @type {[any[], 'income' | 'spent'][]} */ ([[inc, 'income'], [exp, 'spent']])) {
    for (const r of rows) {
      const ym = r.date.slice(0, 7)
      byMonth[ym] = byMonth[ym] || { income: 0, spent: 0 }
      byMonth[ym][k] += Number(r.amount) || 0
    }
  }
  const months = Object.keys(byMonth).sort()
  let bestMonth = null
  for (const ym of months) {
    const mo = byMonth[ym]
    if (!(mo.income > 0)) continue
    const rate = (mo.income - mo.spent) / mo.income
    if (rate > 0 && (!bestMonth || rate > bestMonth.saveRate)) bestMonth = { ym, saveRate: rate, saved: roundCents(mo.income - mo.spent) }
  }

  const gs = (goals || []).filter(g => g && Number(g.target) > 0)
  const goalsDone = gs.filter(g => (Number(g.saved) || 0) >= Number(g.target)).length
  const goalsSaved = roundCents(gs.reduce((s, g) => s + Math.max(0, Number(g.saved) || 0), 0))
  const goalsTarget = roundCents(gs.reduce((s, g) => s + Number(g.target), 0))
  const goalsInfo = gs.length ? { total: gs.length, done: goalsDone, progress: goalsTarget > 0 ? Math.min(1, goalsSaved / goalsTarget) : 0, saved: goalsSaved } : null

  const dates = [...inc, ...exp].map(r => r.date.slice(0, 10))
  const streak = { weeks: longestWeekStreak(dates), days: new Set(dates).size }

  let invest = null
  if (investOn) {
    const contributed = roundCents((expenses || []).filter(r => inYear(r) && r.inv).reduce((s, r) => s + (Number(r.amount) || 0), 0))
    if (contributed > 0) invest = { amount: contributed, share: income > 0 ? contributed / income : null }
  }

  return {
    year, income, spent, saved, saveRate, topCat, bestMonth, goals: goalsInfo, streak, invest,
    monthsWithData: months.length,
    next: nextYearLine(saveRate),
    hasData: inc.length + exp.length > 0,
  }
}

/**
 * La frase para el año que viene: un paso concreto según cómo terminó este.
 * @param {number | null} saveRate
 * @returns {{ key: string, vars?: any }}
 */
export function nextYearLine(saveRate) {
  if (saveRate == null) return { key: 'start' }
  if (saveRate <= 0) return { key: 'reset' }
  if (saveRate < 0.2) return { key: 'step', vars: { pct: Math.min(0.2, Math.ceil((saveRate + 0.05) * 20) / 20) } }
  return { key: 'keep' }
}

/** Tarjetas de la historia, en orden (5 a 7). @param {ReturnType<typeof yearRecap>} r */
export function storyCards(r) {
  const out = ['totals']
  if (r.topCat) out.push('category')
  if (r.bestMonth) out.push('bestMonth')
  if (r.goals) out.push('goals')
  out.push('streak')
  if (r.invest) out.push('invest')
  out.push('next')
  return out
}

/**
 * Líneas de la imagen para compartir. Sin `amounts` (por defecto) solo hay
 * porcentajes y conteos: `money` ni se llama.
 * @param {ReturnType<typeof yearRecap>} r
 * @param {{ t: (k: string, v?: any) => string, pct: (n: number) => string, money: (n: number) => string,
 *   cat: (c: string) => string, month: (ym: string) => string, amounts?: boolean }} f
 * @returns {Array<{ label: string, value: string }>}
 */
export function shareLines(r, { t, pct, money, cat, month, amounts = false }) {
  const lines = []
  if (amounts) {
    lines.push({ label: t('recap.share.income'), value: money(r.income) })
    lines.push({ label: t('recap.share.spent'), value: money(r.spent) })
  }
  if (r.saveRate != null) lines.push({ label: t('recap.share.saveRate'), value: pct(r.saveRate) })
  if (r.topCat) lines.push({ label: t('recap.share.topCat', { cat: cat(r.topCat.cat) }), value: pct(r.topCat.share) })
  if (r.bestMonth) lines.push({ label: t('recap.share.bestMonth', { month: month(r.bestMonth.ym) }), value: pct(r.bestMonth.saveRate) })
  if (r.goals) lines.push({ label: t('recap.share.goals'), value: r.goals.done > 0 ? t('recap.share.goalsDone', { done: r.goals.done, total: r.goals.total }) : pct(r.goals.progress) })
  if (r.streak.weeks > 0) lines.push({ label: t('recap.share.streak'), value: t(r.streak.weeks === 1 ? 'recap.streak.value.one' : 'recap.streak.value.many', { n: r.streak.weeks }) })
  if (r.invest && (amounts || r.invest.share != null)) lines.push({ label: t('recap.share.invest'), value: amounts ? money(r.invest.amount) : pct(/** @type {number} */ (r.invest.share)) })
  return lines
}

/** 'AAAA-MM' → mes largo en el idioma. @param {string} ym @param {string} locale */
export function monthName(ym, locale) {
  const [y, m] = ym.split('-').map(Number)
  try { return new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(y, m - 1, 1)) } catch { return `${pad(m)}/${y}` }
}
