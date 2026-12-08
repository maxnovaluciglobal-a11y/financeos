// src/pages/Coach/signalLinks.js — a dónde lleva cada señal de Señales del mes.
// Antes cada señal cerraba con una oración ("→ Revisa la sección Presupuestos
// para ver qué categorías se excedieron."). Desde el 30-nov-2026 (texto-ux,
// patrón P6) la acción es un botón corto que abre esa pantalla. Solo las
// reglas que traen acción (`signal.action`) muestran botón.

// id de regla (data/coachRules.js) → pantalla y rótulo del botón.
export const SIGNAL_LINKS = {
  cashflow_positive:   { page: 'goals',         key: 'coach.go.goals' },
  cashflow_negative:   { page: 'movements',     key: 'coach.go.expenses' },
  no_income:           { page: 'income',        key: 'coach.go.income' },
  savings_good:        { page: 'goals',         key: 'coach.go.goals' },
  savings_warn:        { page: 'movements',     key: 'coach.go.expenses' },
  savings_negative:    { page: 'movements',     key: 'coach.go.expenses' },
  subscriptions_high:  { page: 'subscriptions', key: 'coach.go.subs' },
  subscriptions_warn:  { page: 'subscriptions', key: 'coach.go.subs' },
  budget_exceeded:     { page: 'budgets',       key: 'coach.go.budgets' },
  budget_near:         { page: 'budgets',       key: 'coach.go.budgets' },
  debt_high:           { page: 'debts',         key: 'coach.go.debts' },
  debt_warn:           { page: 'debts',         key: 'coach.go.debts' },
  emergency_fund_warn: { page: 'goals',         key: 'coach.go.goals' },
  emergency_fund_none: { page: 'goals',         key: 'coach.go.goals' },
  emergency_fund_empty: { page: 'goals',        key: 'coach.go.goals' },
  goals_progress_warn: { page: 'goals',         key: 'coach.go.goals' },
  backup_warn:         { page: 'settings',      key: 'coach.go.settings' },
  backup_high:         { page: 'settings',      key: 'coach.go.settings' },
}

/** @returns {{ page: string, key: string } | null} */
export function signalLink(signal) {
  if (!signal || !signal.action) return null
  return SIGNAL_LINKS[signal.id] || null
}
