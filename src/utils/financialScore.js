// src/utils/financialScore.js
// IQ Score — puntaje de salud financiera 0-100. Migrado al modelo del brand
// book de moyiq: 5 factores con pesos NO uniformes (el modelo anterior era
// 5 × 20pts parejos; ver historial de este archivo en git para esa versión):
//   1. Flujo de caja          — 30 pts
//   2. Colchón de emergencia  — 20 pts
//   3. Carga de deuda         — 20 pts
//   4. Progreso de metas      — 15 pts
//   5. Consistencia de datos  — 15 pts
// Resultado es orientativo — no constituye asesoría financiera.

// Import de solo es.js (no del agregador translations.js con los 4 idiomas):
// esFallback solo se usa cuando el caller no pasa `t` (fallback de seguridad,
// en la práctica todos los callers reales pasan t() de useT()), así que nunca
// necesita otro idioma que no sea español.
import { es } from '../i18n/es.js'
import { personalDebtRatio } from './personal.js'
import { SAVINGS, savingsTarget, emergencyTargetMonths, debtLoadLevel } from '../core/finance/policy.js'
import { findEmergencyGoal } from './emergencyGoal.js'
import { projectEndOfMonth } from './projection.js'
import { emergencyMonthlyBase, emergencyMonths as coverMonths } from '../core/finance/emergency.js'

function esFallback(key) { return es?.[key] ?? key }

export function calcFinancialScore({
  savingRate, expenses, debts, goals, incomes, activeMonth,
  syncEnabled, lastSyncAt, now, pending, plan, settings = null,
}, t) {
  const tr = t || esFallback
  let score = 0
  const breakdown = []

  const expArr = Array.isArray(expenses) ? expenses : []
  const incArr = Array.isArray(incomes) ? incomes : []
  const nowMs = typeof now === 'number' ? now : Date.now()

  // Mes de referencia (auditoría 360, FIN-2): con el mes en curso a medio
  // cargar, el gasto y el ingreso del mes son los PROYECTADOS a fin de mes
  // (ritmo, promedio de meses completos y fijos pendientes, projection.js),
  // no lo registrado hasta hoy. El día 2 ya no da colchón "de 50 meses" ni
  // flujo del 98 %. Un mes cerrado usa su resultado real.
  const ref = activeMonth
    ? projectEndOfMonth({ incomes: incArr, expenses: expArr, activeMonth, pending, plan, now: nowMs })
    : { projInc: 0, projExp: 0 }
  const monthlyExpense = ref.projExp
  const monthlyIncome = ref.projInc

  // 1. Flujo de caja (0-30) — misma señal que la vieja "tasa de ahorro"
  // (balance/ingreso del mes activo, ya calculado en Dashboard como
  // kpis.savingRate), reescalada de 20 a 30 pts con un escalón intermedio
  // nuevo. Umbrales reusados de COACH_CONFIG (savingsRateGood/Warn) en vez
  // de inventar otros: es el mismo criterio de "bueno"/"atención" que ya
  // usa el Coach para la misma métrica.
  const sr = monthlyIncome > 0 ? (monthlyIncome - monthlyExpense) / monthlyIncome : (Number(savingRate) || 0)
  // D2: contra la meta de ahorro que eligió la persona (y el piso del 10 %).
  const goal = Math.max(savingsTarget(settings), SAVINGS.floorRate)
  const cashFlowPts = sr >= goal - 1e-9 ? 30 : sr >= SAVINGS.floorRate - 1e-9 ? 20 : sr >= 0 ? 10 : 0
  score += cashFlowPts
  breakdown.push({ key: 'cashFlow', label: tr('score.cashFlow'), pts: cashFlowPts, max: 30 })

  // 2. Colchón de emergencia (0-20) — factor NUEVO del brand book, sin
  // equivalente en el modelo anterior. Reusa la detección de meta de
  // emergencia por nombre (findEmergencyGoal, utils/emergencyGoal.js) y los
  // mismos umbrales de "meses de gasto cubiertos" que ya usa el Coach
  // (emergencyFundMonthsGood/Warn) — así el Coach y el score nunca dicen
  // cosas distintas sobre el mismo fondo.
  const emergencyGoal = findEmergencyGoal(goals)
  // Base única con el Coach, el Asesor y Metas (core/finance/emergency.js).
  const emergencyBase = activeMonth ? emergencyMonthlyBase({ expenses: expArr, activeMonth, fallback: monthlyExpense }) : 0
  const emergencyMonths = coverMonths(emergencyGoal, emergencyBase)
  // D3: meta según el perfil (6 meses si trabaja por su cuenta) y primer hito de 1 mes.
  const emergencyFundMonthsGood = emergencyTargetMonths(settings)
  const emergencyPts = emergencyMonths >= emergencyFundMonthsGood ? 20
    : emergencyMonths >= 1 ? 10
    : emergencyMonths > 0 ? 5
    : 0
  score += emergencyPts
  // hasGoal/months/target: el "siguiente paso" no pide crear la meta si ya existe (UX-N6).
  breakdown.push({ key: 'emergencyCushion', label: tr('score.emergencyCushion'), pts: emergencyPts, max: 20,
    hasGoal: !!emergencyGoal, months: emergencyMonths, target: emergencyFundMonthsGood })

  // 3. Carga de deuda (0-20) — SIN CAMBIOS de lógica ni de peso: ya era
  // 20pts (=20%) en el modelo anterior y coincide con el brand book.
  // personalDebtRatio() es la fuente única compartida con el Modo Asesor
  // y el Coach (ver utils/personal.js).
  // FIN-11 (19-oct-2026): cuotas mensuales ÷ ingreso mensual del mes de
  // referencia. Sin deuda 20; menos de 20 % 15; menos de 35 % 10; más, 0.
  const { totalDebt, ratio: debtLoad } = personalDebtRatio(debts, monthlyIncome)
  // D4: carga de consumo, atención desde 20 % y alta desde 35 %.
  const debtLevel = debtLoadLevel(debtLoad)
  const debtPts = totalDebt === 0 ? 20 : debtLevel === 'ok' ? 15 : debtLevel === 'attention' ? 10 : 0
  score += debtPts
  breakdown.push({ key: 'debtLoad', label: tr('score.debtLoad'), pts: debtPts, max: 20 })

  // 4. Progreso de metas (0-15) — misma lógica que el viejo factor "Metas
  // activas" (20pts: ≥1 meta con progreso→máximo, hay metas sin progreso→
  // mitad, sin metas→0), reescalada a 15.
  const goalArr = Array.isArray(goals) ? goals : []
  const goalsWithProgress = goalArr.filter(g => Number(g.saved) > 0).length
  const goalPts = goalsWithProgress > 0 ? 15 : goalArr.length > 0 ? 7 : 0
  score += goalPts
  breakdown.push({ key: 'goalsProgress', label: tr('score.goalsProgress'), pts: goalPts, max: 15 })

  // 5. Consistencia de datos (0-15) — factor NUEVO del brand book, sin
  // equivalente previo. No existe una señal real de "% de cuentas
  // sincronizadas" (FinanceOS no tiene bank-linking desde que se retiró
  // Plaid — ver memoria financeos_audit_plaid_valor_20260821), así que se
  // construye con DOS señales reales que sí existen hoy:
  //   a) % de movimientos categorizados: los importados sin columna de
  //      categoría mapeada caen al literal 'Importado' (ver
  //      Import/fileParser.js) — cuenta expenses+incomes combinados. 9pts.
  //   b) antigüedad del último sync a la nube (core/sync.js: syncMeta()).
  //      El sync es opt-in y apagado por defecto (DNA privacy-first) — NO
  //      tenerlo activado no es "inconsistencia de datos", es una elección
  //      de privacidad válida, así que ese sub-puntaje queda neutral
  //      (máximo) cuando el usuario nunca lo activó en vez de castigarlo.
  //      6pts. syncEnabled/lastSyncAt se calculan en el call site
  //      (Dashboard) para mantener esta función pura y testeable sin tocar
  //      localStorage acá.
  const allRecords = [...expArr, ...incArr]
  const importedCount = allRecords.filter(r => r?.category === 'Importado').length
  const categorizedRatio = allRecords.length > 0 ? 1 - importedCount / allRecords.length : 1
  const catPts = categorizedRatio >= 0.95 ? 9 : categorizedRatio >= 0.80 ? 6 : categorizedRatio >= 0.50 ? 3 : 0

  let syncPts
  if (!syncEnabled) {
    syncPts = 6 // local-only por elección — no aplica, no se penaliza
  } else if (!lastSyncAt) {
    syncPts = 0 // activado pero nunca corrió un sync — sí es dato desactualizado
  } else {
    const ageDays = (nowMs - lastSyncAt) / 86400000
    syncPts = ageDays <= 1 ? 6 : ageDays <= 7 ? 3 : 0
  }
  const consistencyPts = catPts + syncPts
  score += consistencyPts
  breakdown.push({ key: 'dataConsistency', label: tr('score.dataConsistency'), pts: consistencyPts, max: 15 })

  const level = scoreLevel(score)
  const label = tr(SCORE_LEVELS[level].key)
  const color = SCORE_LEVELS[level].color

  return { score, level, label, color, breakdown }
}

// ── Estados del score (D3, 07-oct-2026) ───────────────────────────────────────
// 3 niveles del brand book, con ícono + palabra + color (components/ScoreState.jsx):
//   Bien ≥70 · Atención 40–69 · Riesgo <40
// Antes eran 4 (Excelente ≥80 · Bueno ≥60 · Regular ≥40 · Crítico). Solo cambian
// las ETIQUETAS: el número no se recalcula, así que el historial semanal
// (fos_score_history, Dashboard) sigue siendo comparable — solo guarda números.
// Coach usa la misma escala (pages/Coach).
export const SCORE_LEVELS = {
  ok:        { key: 'score.ok',        color: 'var(--pos)'  },
  attention: { key: 'score.attention', color: 'var(--warn)' },
  risk:      { key: 'score.risk',      color: 'var(--neg)'  },
}

export function scoreLevel(score) {
  const n = Number(score) || 0
  return n >= 70 ? 'ok' : n >= 40 ? 'attention' : 'risk'
}

// Factor con menor proporción pts/max — el "siguiente paso sugerido" del
// onboarding. A igual proporción gana el primero del modelo (el de más peso).
// Texto del "siguiente paso" para el factor más débil: clave i18n y variables.
// Con la meta de emergencia ya creada, invita a sumarle en vez de crearla
// (UX-N6). `fmt` formatea los meses (p. ej. fmtDecimal).
export function nextStepMessage(factor, fmt = (n) => String(n)) {
  if (!factor?.key) return null
  if (factor.key === 'emergencyCushion' && factor.hasGoal) {
    return { key: 'onboarding.v2.next.emergencyCushionGrow', vars: { months: fmt(Number(factor.months) || 0), target: factor.target } }
  }
  return { key: `onboarding.v2.next.${factor.key}`, vars: undefined }
}

export function weakestFactor(breakdown) {
  let worst = null
  for (const b of Array.isArray(breakdown) ? breakdown : []) {
    if (!b?.max) continue
    if (!worst || b.pts / b.max < worst.pts / worst.max) worst = b
  }
  return worst
}
