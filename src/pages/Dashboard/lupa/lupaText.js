// src/pages/Dashboard/lupa/lupaText.js — textos de la ChartLupa (puros).
// `t` = useT().t, `fmt(n)` = monto ya formateado (y enmascarado con "ocultar
// montos"), `locale` = dateLocale() del idioma de la interfaz.
import { periodOf, periodDate } from '../../../utils/period.js'
import { parseYMD } from '../../../utils/recurring.js'

// `day` es el día de la serie: en mes calendario, el día del mes; con día de
// cobro o quincena, el día dentro del período (utils/period.js).
const dateOf = (activeMonth, day) => {
  const p = parseYMD(periodDate(periodOf(activeMonth), day))
  if (!p) { const [y, m] = String(activeMonth).split('-').map(Number); return new Date(y, m - 1, day) }
  return new Date(p.y, p.m - 1, p.d)
}
export const dayOfMonth = (activeMonth, day) => dateOf(activeMonth, day).getDate()

function fmtDate(activeMonth, day, locale, opts) {
  try { return dateOf(activeMonth, day).toLocaleDateString(locale, opts) } catch { return String(day) }
}

// "martes" / "Tuesday" / "Dienstag" / "terça-feira"
export const weekdayName = (activeMonth, day, locale) => fmtDate(activeMonth, day, locale, { weekday: 'long' })
// "martes, 10 de noviembre" / "Tuesday, November 10" / "Dienstag, 10. November"
export const longDate = (activeMonth, day, locale) => fmtDate(activeMonth, day, locale, { weekday: 'long', day: 'numeric', month: 'long' })
// "10 nov" para el eje
export const shortDate = (activeMonth, day, locale) => fmtDate(activeMonth, day, locale, { day: 'numeric', month: 'short' }).replace(/\.$/, '')

const upperFirst = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s)

// aria-valuetext del slider: lo gastado hasta ese día, lo de ese día y lo que quedaba.
export function valueText({ series, day, activeMonth, t, fmt, locale }) {
  const date = longDate(activeMonth, day, locale)
  const total = fmt(series.spentCum[day])
  const amount = fmt(series.avail[day])
  if (series.mode === 'current' && day === series.lastDay) return t('home.lupa.vt.today', { date, total, amount })
  return t('home.lupa.vt.past', { date, total, spent: fmt(series.spent[day]), amount })
}

// Rótulo y línea de abajo de la cifra grande mientras se inspecciona un día:
// "El martes 10 llevabas gastado" / "ese día gastaste $Y · te quedaban $Z".
export function inspectLines({ series, day, activeMonth, t, fmt, locale }) {
  const label = t('home.lupa.label.past', { weekday: weekdayName(activeMonth, day, locale), day: dayOfMonth(activeMonth, day) })
  const parts = [series.spent[day] > 0
    ? t('home.lupa.sub.spent', { spent: fmt(series.spent[day]) })
    : t('home.lupa.sub.nothing')]
  parts.push(t('home.lupa.sub.left', { amount: fmt(series.avail[day]) }))
  return { label: upperFirst(label), sub: parts.join(' · ') }
}

// El margen repite la cifra grande ("Te queda") el último día del mes, donde
// gap = pool − usado = left por definición, o cuando las dos cuentas coinciden
// por redondeo. Ahí la píldora y el rótulo del gráfico no agregan nada.
export function repeatsLeft(pace) {
  if (!pace) return false
  if (Number.isFinite(pace.today) && Number.isFinite(pace.days) && pace.today >= pace.days) return true
  return Number.isFinite(pace.left) && Number.isFinite(pace.gap) && Math.abs(pace.gap - pace.left) < 1
}

// P-15 (revisión 17-dic-2026): con pagos fijos vencidos, el mensaje principal
// lo dice primero ("Tienes 3 pagos vencidos por $568.000"), nunca una
// felicitación por el ritmo. `overdue` = overdueExpenses() (utils/recurring.js).
export function overdueLine(overdue, { t, fmt }) {
  const n = Number(overdue?.count) || 0
  if (n <= 0) return null
  return { kind: 'overdue', text: t(n === 1 ? 'home.overdue.line.one' : 'home.overdue.line.many', { n, amount: fmt(Number(overdue.amount) || 0) }) }
}

// `pace` = paceToday(): ideal(hoy) − gastado(hoy), la misma cuenta que el anillo.
export function paceLine(pace, { t, fmt, overdue = null }) {
  const late = overdueLine(overdue, { t, fmt })
  if (late) return late
  if (!pace) return null
  // I-22: fijos + apartado se llevan todo el ingreso; no hay ritmo que medir.
  if (pace.cause === 'fixed') return { kind: 'fixed', text: t('pulse.fixed') }
  if (repeatsLeft(pace)) return null
  const gap = pace.gap
  if (pace.even) return { kind: 'even', text: t('home.lupa.pace.even') }
  return gap > 0
    ? { kind: 'ahead', text: t('home.lupa.pace.ahead', { amount: fmt(gap) }) }
    : { kind: 'behind', text: t('home.lupa.pace.behind', { amount: fmt(-gap) }) }
}

// Rótulo sobre el gráfico: "$639.144 de más" o "de margen" frente al ritmo
// de hoy. null si el ritmo va parejo, si los fijos se llevan todo el ingreso
// (no hay ritmo que medir) o si repetiría "Te queda". Claves en i18n/ahead.
export function paceGap(pace, { t, fmt }) {
  if (!pace || pace.cause === 'fixed' || pace.even || !Number.isFinite(pace.gap) || pace.gap === 0) return null
  if (repeatsLeft(pace)) return null
  return pace.gap > 0
    ? { kind: 'under', text: t('ahead.pace.under', { amount: fmt(pace.gap) }) }
    : { kind: 'over', text: t('ahead.pace.over', { amount: fmt(-pace.gap) }) }
}

export const sheetTitle = (activeMonth, day, locale) => upperFirst(longDate(activeMonth, day, locale))
