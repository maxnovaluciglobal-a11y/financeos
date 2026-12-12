// @ts-check
// src/core/finance/policy.js — ÚNICA fuente de los umbrales financieros de la app.
//
// Antes cada pantalla tenía sus números (auditoría de reglas del 08-dic-2026):
// "mínimo de ahorro" 10 % en el Coach y 20 % en el Asesor, "cerca del límite"
// 80 % en la lógica y 90 % en el texto, deseos al 35 % con un texto que decía
// 30 %, metas "con poco avance" por porcentaje mientras Metas las mide por
// ritmo… Coach, IQ Score, Modo Asesor, Reportes, PDF, Inicio, Panorama,
// Presupuestos, Metas y los avisos del teléfono leen de acá.
//
// Cambiar un número = cambiarlo acá (y en docs/metodologia-financiera.md, que
// explica de dónde sale cada uno). policy.test.js fija los valores vigentes
// para que un cambio sea siempre a propósito.

/**
 * Ahorro (D2, decisión de Walter del 12-dic-2026): una sola meta, que la
 * persona elige una vez (`settings.savingsTargetPct`, en Presupuestos) y que
 * leen todas las pantallas. Sin elegir, el objetivo.
 */
export const SAVINGS = Object.freeze({
  /** Piso: por debajo, atención (Clason, "aparta al menos el 10 %"). */
  floorRate: 0.10,
  /** Objetivo por defecto (curso Encerrona: 15 % a invertir, reparto 75/10/15). */
  targetRate: 0.15,
  /** Excelente: 20 % o más. */
  excellentRate: 0.20,
})

/**
 * Meta de ahorro del usuario como fracción. `savingsTargetPct` es la única
 * clave (la vieja `savingGoalPct`, 25 % por defecto que nadie elegía, ya no se
 * lee). Respeta un valor elegido a propósito, incluido el 0.
 * @param {{ savingsTargetPct?: unknown } | null | undefined} settings
 */
export function savingsTarget(settings) {
  const raw = settings?.savingsTargetPct
  if (raw == null || raw === '') return SAVINGS.targetRate
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 90) / 100 : SAVINGS.targetRate
}

/** Presupuestos por categoría. */
export const BUDGET = Object.freeze({
  /** "Cerca del límite" desde el 80 % del límite (estado y Diagnóstico). */
  warnPct: 0.80,
  /** Aviso del teléfono: más tarde, al 90 %, para no avisar de más. */
  pushAlertPct: 0.90,
})

/**
 * Deuda (D4, 12-dic-2026). La carga se mide con las cuotas de CONSUMO (sin
 * hipoteca) sobre el ingreso del mes: el 36 % de referencia de la industria
 * incluye la hipoteca, así que para consumo se usa un umbral más bajo.
 */
export const DEBT = Object.freeze({
  /** Atención desde el 20 % del ingreso en cuotas de consumo. */
  loadWarn: 0.20,
  /** Alta desde el 35 %. */
  loadHigh: 0.35,
  /** Tasa anual (%) desde la que una deuda es cara, si el país no tiene referencia propia. */
  highRatePct: 15,
})

/** Tipos de deuda que no son de consumo (no entran en la carga de consumo). */
export const NON_CONSUMER_DEBT_TYPES = Object.freeze(new Set(['Hipoteca']))

/**
 * Tasa máxima convencional de Chile (Ley 18.010, art. 6 bis), tramo de
 * consumo no reajustable de 90 días o más, entre 50 y 200 UF. Fuente:
 * certificado CMF n.º 07/2026, Diario Oficial del 15-jul-2026 (34,46 % anual).
 * La CMF la publica cada mes: actualizar este valor y su fecha.
 */
export const CL_TMC = Object.freeze({ ratePct: 34.46, certificate: 'CMF 07/2026', published: '2026-07-15' })

/**
 * Tasa "cara" por país (% anual). Chile: la mitad o más de la TMC (decisión de
 * producto del 12-dic-2026, revisable). Argentina y Venezuela: con inflación
 * alta la tasa nominal no compara, así que solo cuenta la tarjeta con saldo
 * (`null`). El resto: `DEBT.highRatePct` hasta tener una referencia propia.
 */
export const HIGH_RATE_BY_COUNTRY = Object.freeze({
  CL: Math.round(CL_TMC.ratePct * 50) / 100,
  AR: null,
  VE: null,
})

/** @param {string | null | undefined} country */
export function highRateThreshold(country) {
  const c = String(country || '').toUpperCase()
  return Object.prototype.hasOwnProperty.call(HIGH_RATE_BY_COUNTRY, c) ? HIGH_RATE_BY_COUNTRY[c] : DEBT.highRatePct
}

/**
 * Fondo de emergencia escalonado (D3, 12-dic-2026), en meses de gasto
 * ESENCIAL promedio de los últimos 3 meses (core/finance/emergency.js).
 */
export const EMERGENCY = Object.freeze({
  /** Primer hito: 1 mes ("empieza con poco"). Menos es atención. */
  firstMonths: 1,
  /** Objetivo base (decisión del 10-jul-2026, se mantiene). */
  targetMonths: 3,
  /** Independientes o ingresos variables. */
  independentMonths: 6,
  /** Meses completos que promedia la base de gasto. */
  baseMonths: 3,
})

/** Perfiles (plantillas) con ingresos variables. */
export const INDEPENDENT_PROFILES = Object.freeze(new Set(['freelancer', 'pyme']))

/** @param {{ activeTemplateId?: string } | null | undefined} settings */
export const isIndependentProfile = (settings) => INDEPENDENT_PROFILES.has(String(settings?.activeTemplateId || ''))

/** Meses objetivo del fondo según el perfil: 6 si trabaja por su cuenta, 3 si no. */
export function emergencyTargetMonths(settings) {
  return isIndependentProfile(settings) ? EMERGENCY.independentMonths : EMERGENCY.targetMonths
}

/** Suscripciones: gasto mensual ÷ ingreso del mes. */
export const SUBSCRIPTIONS = Object.freeze({
  /** Menos del 3 %: bajo. */
  lowPct: 0.03,
  /** Desde el 7 %: alto (aviso). */
  highPct: 0.07,
  /** Desde el 12 %: aviso fuerte en el Diagnóstico. */
  criticalPct: 0.12,
})

/**
 * Plan de gasto consciente (D1, 12-dic-2026). Ramit Sethi, *I Will Teach You
 * to Be Rich*: costos fijos 50–60 %, inversión 10 %, ahorro para metas 5–10 %
 * y gasto sin culpa 20–35 %, todo sobre el ingreso neto. Reemplaza al
 * 50/30/20 (R1 de la auditoría). "Págate primero": la inversión y las metas
 * salen antes de gastar y NO son una categoría de gasto con límite.
 * La meta de ahorro de D2 (15 % por defecto) = inversión 10 + metas 5.
 */
export const SPENDING_PLAN = Object.freeze({
  fixed: Object.freeze({ min: 0.50, max: 0.60, target: 0.55 }),
  invest: 0.10,
  goals: Object.freeze({ min: 0.05, max: 0.10 }),
  guiltFree: Object.freeze({ min: 0.20, max: 0.35, target: 0.30 }),
})

/**
 * Reparto del plan para un ingreso y una meta de ahorro: primero se aparta la
 * meta (inversión hasta el 10 %, el resto a metas) y lo que queda para gastar
 * se reparte entre fijos y gasto sin culpa en la proporción 55:30 del plan.
 * @param {number} income @param {number} [savingsRate]
 */
export function spendingPlanSplit(income, savingsRate = SAVINGS.targetRate) {
  const inc = Math.max(0, Number(income) || 0)
  const rate = Math.min(0.9, Math.max(0, Number(savingsRate) || 0))
  const payYourself = inc * rate
  const invest = inc * Math.min(rate, SPENDING_PLAN.invest)
  const goals = payYourself - invest
  const toSpend = inc - payYourself
  const fixedShare = SPENDING_PLAN.fixed.target / (SPENDING_PLAN.fixed.target + SPENDING_PLAN.guiltFree.target)
  return { income: inc, payYourself, invest, goals, fixed: toSpend * fixedShare, guiltFree: toSpend * (1 - fixedShare), fixedShare }
}

/**
 * Ingreso de referencia de un perfil independiente (D6): promedio de los
 * últimos 3 meses completos con ingresos (core/finance/income.js).
 * Provisión de impuestos (D6): la plantilla Freelancer sugiere apartar 15 %
 * del ingreso; Pyme, 12 % (data/templates.js). Las categorías que cuentan
 * como provisión son las de las dos plantillas.
 */
export const INCOME = Object.freeze({ averageMonths: 3 })
export const TAX_PROVISION_CATEGORIES = Object.freeze(new Set(['Provisión impuestos', 'Impuestos negocio', 'Impuestos']))

/** Perfil "Salir de deudas" (D6): modo deuda primero. */
export const isDebtFirstProfile = (settings) => settings?.activeTemplateId === 'deudas'

/**
 * Margen para disfrutar (D5, IQ Score v2): la cuarta parte del bienestar
 * financiero del CFPB ("libertad para disfrutar la vida"). Lo que queda del
 * ingreso proyectado después de los costos fijos y de la meta de ahorro.
 * Con el piso del gasto sin culpa (20 %) o más, completo; desde 10 %, la mitad.
 */
export const ENJOY = Object.freeze({
  fullMargin: SPENDING_PLAN.guiltFree.min,
  partialMargin: 0.10,
})

/**
 * Pesos del IQ Score v2 (D5, 12-dic-2026). Suman 100. Los datos bajan de 15 a
 * 5 (categorizar no es salud financiera, R6) y entra el margen para disfrutar.
 */
export const SCORE_WEIGHTS = Object.freeze({
  cashFlow: 30, emergencyCushion: 20, debtLoad: 20, goalsProgress: 15, enjoyMargin: 10, dataConsistency: 5,
})

/**
 * Gastos marcados como 'Deseo' = gasto sin culpa (D1), sobre el INGRESO del
 * mes: el plan lo deja entre 20 y 35 %; por encima, el Asesor y Reportes avisan.
 */
export const WANTS = Object.freeze({
  maxIncomePct: SPENDING_PLAN.guiltFree.max,
})

/**
 * Categorías de estilo de vida: un gasto nuevo en ellas se marca 'Deseo' por
 * defecto (se cambia en Movimientos). El resto, 'Necesidad'. El asistente de
 * Presupuestos usa la misma lista para separar necesidades de gustos.
 */
export const LIFESTYLE_CATEGORIES = Object.freeze(new Set([
  'Entretención', 'Ropa', 'Viajes', 'Deporte', 'Educación',
  'Streaming', 'Música', 'Delivery',
]))

/** @param {string | null | undefined} category */
export const defaultExpenseType = (category) =>
  (category && LIFESTYLE_CATEGORIES.has(category) ? 'Deseo' : 'Necesidad')

/** @typedef {'ok' | 'attention' | 'risk'} Level */

/**
 * Nivel de la tasa de ahorro: desde la meta (o el piso, si la meta es menor)
 * ok · desde el piso atención · menos, riesgo.
 * @param {number} rate @param {number} [target]  fracción (savingsTarget)
 */
export function savingsRateLevel(rate, target = SAVINGS.targetRate) {
  const r = Number(rate) || 0
  const goal = Math.max(Number(target) || 0, SAVINGS.floorRate)
  /** @type {Level} */
  const level = r >= goal - 1e-9 ? 'ok' : r >= SAVINGS.floorRate - 1e-9 ? 'attention' : 'risk'
  return level
}

/** ¿Ahorro excelente (20 % o más)? */
export const isExcellentSavings = (rate) => (Number(rate) || 0) >= SAVINGS.excellentRate - 1e-9

/** Nivel de la carga de deuda de consumo: menos de 20 % ok · menos de 35 % atención · más, riesgo. */
export function debtLoadLevel(ratio) {
  const r = Number(ratio) || 0
  /** @type {Level} */
  const level = r < DEBT.loadWarn ? 'ok' : r < DEBT.loadHigh ? 'attention' : 'risk'
  return level
}

/**
 * Nivel del fondo de emergencia en meses: desde la meta ok · desde el primer
 * hito (1 mes) atención · menos, riesgo.
 * @param {number} months @param {number} [target]  emergencyTargetMonths(settings)
 */
export function emergencyLevel(months, target = EMERGENCY.targetMonths) {
  const m = Number(months) || 0
  /** @type {Level} */
  const level = m >= target ? 'ok' : m >= EMERGENCY.firstMonths ? 'attention' : 'risk'
  return level
}

/** Nivel de suscripciones sobre ingreso: < 7 % ok · < 12 % atención · más, riesgo. */
export function subscriptionsLevel(ratio) {
  const r = Number(ratio) || 0
  /** @type {Level} */
  const level = r < SUBSCRIPTIONS.highPct ? 'ok' : r < SUBSCRIPTIONS.criticalPct ? 'attention' : 'risk'
  return level
}

/** ¿Es una tarjeta de crédito con saldo (revolvente)? */
export const isCardWithBalance = (debt) => debt?.debtType === 'Tarjeta' && (Number(debt?.balance) || 0) > 0

/**
 * ¿La deuda es cara? `rate` en % anual, contra la referencia del país. Una
 * tarjeta con saldo es cara en todos los países (interés revolvente).
 * @param {any} debt @param {string} [country]
 */
export function isHighRateDebt(debt, country) {
  if (isCardWithBalance(debt) && (Number(debt?.rate) || 0) > 0) return true
  const limit = highRateThreshold(country)
  return limit != null && (Number(debt?.rate) || 0) >= limit
}

/** Interés mensual efectivo de una tasa anual en % (TAE). */
const monthlyFromAnnual = (ratePct) => {
  const tae = (Number(ratePct) || 0) / 100
  return tae > 0 ? Math.pow(1 + tae, 1 / 12) - 1 : 0
}

/**
 * ¿La cuota mínima no alcanza a cubrir el interés del mes? Entonces la deuda
 * nunca baja (el simulador mostraba "50 años" sin decir por qué).
 * @param {any} debt
 */
export function minPaymentCoversInterest(debt) {
  const balance = Number(debt?.balance) || 0
  const min = Number(debt?.minPayment) || 0
  if (balance <= 0 || min <= 0) return true
  return min > balance * monthlyFromAnnual(debt?.rate)
}

/** Proporción de 'Deseo' sobre el ingreso (0 sin ingreso). */
export function wantsShareOfIncome({ wants, income }) {
  const inc = Number(income) || 0
  return inc > 0 ? (Number(wants) || 0) / inc : 0
}

/** Colores CSS de cada nivel (dato, no marca). */
export const LEVEL_COLOR = Object.freeze({ ok: 'var(--pos)', attention: 'var(--warn)', risk: 'var(--neg)' })
