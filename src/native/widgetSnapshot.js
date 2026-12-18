// @ts-check
// src/native/widgetSnapshot.js — lo que muestran los widgets de la app nativa
// (Fase 3, 3.2; Finanzas P8): «Disponible · por día + botón +» y «Próximos
// pagos». Lógica PURA, sin React ni Capacitor (la llamada al plugin está en
// WidgetSync.jsx, que solo se descarga dentro de la app nativa).
//
// Las cifras son las del Inicio, con las mismas funciones (paridad en
// widgetSnapshot.test.js con las personas del demo):
//   available  = availableBreakdown(...).total con el plan de fijos del período
//                (periodPlan), como useHomeData/homeMonthTotals
//   perDay     = perDayAllowance(available, periodDaysLeft(...)), como HomeKpis
//   nextPayments = pagos fijos de gasto sin pagar de hoy a 7 días, máx. 3
//                (upcomingFromRules, la lista corta del Inicio sin los vencidos)
// Siempre el período en curso (no el mes que la persona esté mirando).
//
// Contrato con los widgets (repo nativo): JSON en texto, v:1. Los montos van
// formateados en el idioma y la moneda de la persona y además en número
// (availableRaw, perDayRaw, amountRaw). Con "Ocultar montos" encendido
// (settings.hideAmounts) todo monto formateado es "•••" y los números van en
// null: el widget nunca recibe la cifra. Nada de esto sale del dispositivo.
import { periodPrefs, currentPeriodKey, periodOf } from '../utils/period.js'
import { periodPlan } from '../utils/periodPlan.js'
import { availableBreakdown } from '../utils/availableBreakdown.js'
import { periodDaysLeft, perDayAllowance } from '../utils/perDay.js'
import { upcomingFromRules } from '../pages/Dashboard/dashboardModel.js'
import { fmtMoneyFor, MINUS } from '../utils/index.js'
import { MONEY_MASK } from '../utils/money.js'
import { roundCents } from '../utils/monthFigures.js'

export const WIDGET_SNAPSHOT_VERSION = 1
export const WIDGET_DAYS = 7
export const WIDGET_MAX_PAYMENTS = 3
const MAX_NAME = 40

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0')
/** @param {Date} d */
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** @param {number} n @param {string} currency @param {string} lang */
function money(n, currency, lang) {
  const v = Number(n) || 0
  const s = fmtMoneyFor(v, currency, lang)
  return v < 0 && /[1-9]/.test(s) ? MINUS + s : s
}

/**
 * @param {{ incomes?: any[], expenses?: any[], setAsides?: any[], recurring?: any[], settings?: any, now?: Date }} data
 */
export function buildWidgetSnapshot({ incomes = [], expenses = [], setAsides = [], recurring = [], settings = {}, now = new Date() } = {}) {
  const st = settings || {}
  const lang = typeof st.language === 'string' && st.language ? st.language : 'es'
  const currency = typeof st.currency === 'string' && st.currency ? st.currency : 'USD'
  const hidden = !!st.hideAmounts
  const inc = Array.isArray(incomes) ? incomes : []
  const exp = Array.isArray(expenses) ? expenses : []
  const rules = Array.isArray(recurring) ? recurring : []
  const today = ymd(now)

  const prefs = periodPrefs(st)
  const key = currentPeriodKey(today, prefs)
  const per = periodOf(key, { prefs, now: today })
  const plan = periodPlan(rules, key, { incomes: inc, expenses: exp, today, period: per })
  const b = availableBreakdown({ incomes: inc, expenses: exp, setAsides: Array.isArray(setAsides) ? setAsides : [], plan, month: key, today }, per)
  const total = roundCents(b.total)
  const daysLeft = periodDaysLeft(key, { now: today, prefs })
  const f = b.figures
  const hasData = f.incCount > 0 || f.expCount > 0 || (f.setAsideCount || 0) > 0
  const pd = hasData ? perDayAllowance(total, daysLeft) : null

  const nextPayments = upcomingFromRules(rules, { incomes: inc, expenses: exp, today, days: WIDGET_DAYS, limit: Infinity })
    .items.filter(it => !it.overdue)
    .slice(0, WIDGET_MAX_PAYMENTS)
    .map(it => {
      const name = Array.from(String(it.name || it.occ?.rule?.category || '').trim()).slice(0, MAX_NAME).join('')
      return {
        name,
        amount: hidden ? MONEY_MASK : money(it.amount, currency, lang),
        amountRaw: hidden ? null : roundCents(it.amount),
        date: it.date,
      }
    })

  return {
    v: WIDGET_SNAPSHOT_VERSION,
    updatedAt: now.toISOString(),
    lang,
    currency,
    hidden,
    hasData,
    available: hidden ? MONEY_MASK : money(total, currency, lang),
    availableRaw: hidden ? null : total,
    perDay: pd ? (hidden ? MONEY_MASK : money(pd.perDay, currency, lang)) : null,
    perDayRaw: pd && !hidden ? roundCents(pd.perDay) : null,
    daysLeft: daysLeft ?? null,
    nextPayments,
  }
}

/**
 * Sin datos que mostrar (sesión cerrada, app bloqueada con PIN): el widget
 * queda en "Abre moyiq". Mismo formato, con `cleared: true` y sin cifras.
 * @param {{ lang?: string, currency?: string, now?: Date }} [opts]
 */
export function clearedWidgetSnapshot({ lang = 'es', currency = 'USD', now = new Date() } = {}) {
  return {
    v: WIDGET_SNAPSHOT_VERSION, updatedAt: now.toISOString(), lang, currency,
    hidden: true, hasData: false, cleared: true,
    available: MONEY_MASK, availableRaw: null, perDay: null, perDayRaw: null, daysLeft: null, nextPayments: [],
  }
}

/** El texto que recibe MoyiqNative.setWidgetSnapshot({ json }). */
/** @param {Parameters<typeof buildWidgetSnapshot>[0]} data */
export const widgetSnapshotJson = (data) => JSON.stringify(buildWidgetSnapshot(data))

/**
 * Llama a plugin.setWidgetSnapshot({ json }). Nunca lanza: sin el plugin o sin
 * el método (binario viejo) devuelve 'missing' y quien llama deja de intentar.
 * @param {any} plugin @param {string} json
 * @returns {Promise<'ok' | 'missing' | 'error'>}
 */
export async function pushWidgetSnapshot(plugin, json) {
  if (!plugin || typeof plugin.setWidgetSnapshot !== 'function') return 'missing'
  try {
    await plugin.setWidgetSnapshot({ json })
    return 'ok'
  } catch (e) {
    const code = String(/** @type {any} */ (e)?.code || '')
    const msg = String(/** @type {any} */ (e)?.message || '')
    return code === 'UNIMPLEMENTED' || /not implemented|unimplemented/i.test(msg) ? 'missing' : 'error'
  }
}
