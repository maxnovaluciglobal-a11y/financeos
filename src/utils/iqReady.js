// src/utils/iqReady.js — ¿ya se muestra el IQ Score? (C-26, 18-dic-2026, decisión de Walter)
//
// Con uno o dos movimientos (normalmente un gasto sin ingreso) el puntaje sale
// bajo y con el estado más bajo: el primer momento de valor empezaba con una mala noticia
// que no refleja a la persona. Hasta tener al menos 1 ingreso y 3 gastos
// personales, el IQ Score no muestra número ni estado: se dice «Tu IQ Score
// aparece con más datos» y qué falta registrar.
//
// Regla única para todas las pantallas del primer uso (resultado del onboarding,
// chip del Inicio, tarjetas): importar de acá, no repetir la cuenta.
// Cuenta los movimientos personales de cualquier mes (sin los de Inversiones,
// `inv`), así que una vez cumplida no se vuelve a ocultar al cambiar de mes.

export const IQ_MIN_INCOMES = 1
export const IQ_MIN_EXPENSES = 3

const personal = (rows) => (Array.isArray(rows) ? rows.filter(r => r && !r.inv) : [])

/** Cuántos ingresos y gastos faltan para mostrar el IQ Score. */
export function iqMissing({ incomes, expenses } = {}) {
  return {
    incomes: Math.max(0, IQ_MIN_INCOMES - personal(incomes).length),
    expenses: Math.max(0, IQ_MIN_EXPENSES - personal(expenses).length),
  }
}

/** true cuando hay datos suficientes para mostrar número y estado. */
export function iqReady(data) {
  const m = iqMissing(data)
  return m.incomes === 0 && m.expenses === 0
}

/**
 * Siguiente paso mientras el IQ Score no se muestra: { key, vars } para t(),
 * o null si ya está listo. Claves iq.pending.need.* en los 4 idiomas.
 */
export function iqNextStep(data) {
  const m = iqMissing(data)
  if (m.incomes === 0 && m.expenses === 0) return null
  const many = m.expenses > 1
  if (m.incomes > 0 && m.expenses > 0) return { key: many ? 'iq.pending.need.both.many' : 'iq.pending.need.both.one', vars: { n: m.expenses } }
  if (m.incomes > 0) return { key: 'iq.pending.need.income', vars: {} }
  return { key: many ? 'iq.pending.need.expense.many' : 'iq.pending.need.expense.one', vars: { n: m.expenses } }
}
