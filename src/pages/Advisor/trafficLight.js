// src/pages/Advisor/trafficLight.js — semáforo de Modo Profesional (puro,
// sin React), separado de la página para poder probarlo (revisión 17-dic-2026:
// D-05 cuotas vencidas, D-06 fijos pendientes, D-07 metas).
import { fmtMoney, fmtSignedMoney, fmtPct } from '../../utils/index.js'
import { roundCents } from '../../utils/monthFigures.js'
import { savingsRateLevel, debtLoadLevel, SAVINGS } from '../../core/finance/policy.js'

// ── SEMÁFORO — reglas de cálculo ─────────────────────────────────────────────
// Verde:    condición saludable
// Amarillo: atención recomendada
// Rojo:     riesgo detectado
export function calcTrafficLight(metrics, t) {
  const signals = []

  // Umbrales: core/finance/policy.js (los mismos del Coach y el IQ Score).
  const LIGHT = { ok: 'green', attention: 'yellow', risk: 'red' }

  // 1. Tasa de ahorro
  const savingLight = LIGHT[savingsRateLevel(metrics.savingRate, metrics.savingTarget)]
  if (savingLight === 'green') {
    signals.push({ id: 'saving', label: t('adv.tl.saving'), status: 'green',  value: fmtPct(metrics.savingRate), note: t('adv.tl.saving.green', { pct: fmtPct(metrics.savingRate), goal: fmtPct(metrics.savingTarget) }) })
  } else if (savingLight === 'yellow') {
    signals.push({ id: 'saving', label: t('adv.tl.saving'), status: 'yellow', value: fmtPct(metrics.savingRate), note: t('adv.tl.saving.yellow', { pct: fmtPct(metrics.savingRate), min: fmtPct(SAVINGS.floorRate), goal: fmtPct(metrics.savingTarget) }) })
  } else {
    signals.push({ id: 'saving', label: t('adv.tl.saving'), status: 'red',    value: fmtPct(metrics.savingRate), note: t('adv.tl.saving.red', { pct: fmtPct(metrics.savingRate), min: fmtPct(SAVINGS.floorRate) }) })
  }

  // 2. Ratio deuda / ingreso anual — ya viene calculado en metrics.debtRatio
  // (personalDebtRatio, utils/personal.js): con ingreso $0 y deuda, es carga
  // máxima (1), no 0 — antes este semáforo decía "Saludable" en verde
  // exactamente cuando el score daba 0 de 20 puntos para la misma situación.
  const debtRatio = metrics.debtRatio ?? 0
  const debtLight = LIGHT[debtLoadLevel(debtRatio)]
  // D-05 (revisión 17-dic-2026): con cuotas vencidas la carga de deuda no es
  // "Saludable" aunque la proporción esté en rango: baja al menos a amarillo.
  const overdueDebt = (metrics.debtDue || []).filter(i => i.overdue).length
  if (overdueDebt > 0) {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: debtLight === 'red' ? 'red' : 'yellow', value: fmtPct(debtRatio), note: t(overdueDebt === 1 ? 'adv.tl.debt.overdue.one' : 'adv.tl.debt.overdue.many', { pct: fmtPct(debtRatio), n: overdueDebt }) })
  } else if (debtLight === 'green') {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: 'green',  value: fmtPct(debtRatio), note: t('adv.tl.debt.green', { pct: fmtPct(debtRatio) }) })
  } else if (debtLight === 'yellow') {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: 'yellow', value: fmtPct(debtRatio), note: t('adv.tl.debt.yellow', { pct: fmtPct(debtRatio) }) })
  } else {
    signals.push({ id: 'debt', label: t('adv.tl.debt'), status: 'red',    value: fmtPct(debtRatio), note: t('adv.tl.debt.red', { pct: fmtPct(debtRatio) }) })
  }

  // 3. Flujo neto del mes
  // D-06 (revisión 17-dic-2026): lo registrado no se juzga en verde si los
  // gastos fijos que faltan este mes (los mismos que descuenta "Te queda" del
  // Inicio, utils/monthLeft.js) lo vuelven cero o negativo.
  const pendingFixed = Number(metrics.pendingFixed) || 0
  const flowAfter = roundCents(metrics.mBalance - pendingFixed)
  if (pendingFixed > 0 && metrics.mBalance >= 0 && flowAfter <= 0) {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'yellow', value: fmtSignedMoney(flowAfter, metrics.sym), note: t('adv.tl.flow.pending', { real: fmtSignedMoney(metrics.mBalance, metrics.sym), pending: fmtMoney(pendingFixed, metrics.sym), after: fmtSignedMoney(flowAfter, metrics.sym) }) })
  } else if (metrics.mBalance > 0) {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'green',  value: fmtMoney(metrics.mBalance, metrics.sym), note: t('adv.tl.flow.green') })
  } else if (metrics.mBalance === 0) {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'yellow', value: fmtMoney(0, metrics.sym), note: t('adv.tl.flow.yellow') })
  } else {
    signals.push({ id: 'flow', label: t('adv.tl.flow'), status: 'red',    value: fmtMoney(metrics.mBalance, metrics.sym), note: t('adv.tl.flow.red') })
  }

  // 4. Metas al día: por ritmo, como la página Metas (goalStatus.js). Antes era
  // "al menos 25 % ahorrado", y una meta recién creada contaba como problema.
  const goalsOk = metrics.goals.filter(g => metrics.goalStatus?.[g.id] !== 'behind').length
  const goalsTotal = metrics.goals.length
  if (goalsTotal === 0) {
    signals.push({ id: 'goals', label: t('adv.tl.goals'), status: 'yellow', value: t('adv.tl.goals.none'), note: t('adv.tl.goals.noneNote') })
  } else if (goalsOk >= goalsTotal * 0.5) {
    signals.push({ id: 'goals', label: t('adv.tl.goals'), status: 'green',  value: `${goalsOk}/${goalsTotal}`, note: t('adv.tl.goals.okNote', { ok: goalsOk, total: goalsTotal }) })
  } else {
    signals.push({ id: 'goals', label: t('adv.tl.goals'), status: 'yellow', value: `${goalsOk}/${goalsTotal}`, note: t(`adv.tl.goals.lowNote.${goalsOk === 0 ? 'zero' : goalsOk === 1 ? 'one' : 'many'}`, { ok: goalsOk, total: goalsTotal }) })
  }

  // 5. Presupuestos excedidos
  const overBudget = metrics.overBudgetCount
  if (overBudget === 0 && metrics.budgets.length > 0) {
    signals.push({ id: 'budgets', label: t('adv.tl.budgets'), status: 'green',  value: t('adv.tl.budgets.ok'), note: t('adv.tl.budgets.okNote') })
  } else if (overBudget > 0) {
    signals.push({ id: 'budgets', label: t('adv.tl.budgets'), status: overBudget >= 2 ? 'red' : 'yellow', value: t('adv.tl.budgets.over', { n: overBudget }), note: t(overBudget === 1 ? 'adv.tl.budgets.overNote.one' : 'adv.tl.budgets.overNote.many', { n: overBudget }) })
  }

  return signals
}
