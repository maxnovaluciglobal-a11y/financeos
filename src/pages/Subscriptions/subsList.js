// src/pages/Subscriptions/subsList.js — lógica pura de la lista de suscripciones.
// Pausar/activar desde la fila (con "Deshacer" en el aviso) y la fecha corta.
// Sin React, para poder probarla sola (subsList.test.js). También el costo
// mensual y anual de cada suscripción (lo usan la pestaña Suscripciones y el
// resumen de la pestaña Pagos fijos).

export function toMonthly(amount, frequency) {
  switch (frequency) {
    case 'weekly':    return amount * 4.33
    case 'monthly':   return amount
    case 'quarterly': return amount / 3
    case 'annual':    return amount / 12
    default:          return amount
  }
}

export function toAnnual(amount, frequency) {
  switch (frequency) {
    case 'weekly':    return amount * 52
    case 'monthly':   return amount * 12
    case 'quarterly': return amount * 4
    case 'annual':    return amount
    default:          return amount * 12
  }
}

// Resumen de la pestaña Pagos fijos: cuántas suscripciones activas hay y
// cuánto suman al mes (equivalente mensual, como el KPI de Suscripciones).
export function activeSubsSummary(subs) {
  const active = (Array.isArray(subs) ? subs : []).filter(x => x?.status === 'active')
  const monthly = active.reduce((sum, x) => sum + toMonthly(Number(x.amount) || 0, x.frequency), 0)
  return { n: active.length, monthly }
}

// Devuelve la suscripción con el estado invertido. Pausar = 'inactive', que
// pausa su regla de fijos (reconcileRecurringSources); activar la reabre.
export function toggledSub(sub, nowIso = new Date().toISOString()) {
  return { ...sub, status: sub.status === 'active' ? 'inactive' : 'active', updatedAt: nowIso }
}

// Claves i18n del cambio de estado: la acción del interruptor (nombra la
// suscripción para el lector de pantalla) y el aviso con "Deshacer".
export function toggleKeys(sub) {
  const active = sub?.status === 'active'
  return {
    action: active ? 'subs.list.pause' : 'subs.list.resume',
    toast: active ? 'subs.list.toast.paused' : 'subs.list.toast.resumed',
  }
}

// Fecha corta del próximo pago ("4 dic"; con año si no es el año en curso).
export function shortDate(dateStr, lang, todayStr) {
  if (!dateStr) return ''
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const sameYear = String(y) === String(todayStr || '').slice(0, 4)
  try {
    return dt.toLocaleDateString(lang, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '')
  } catch {
    return dateStr
  }
}
