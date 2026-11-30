// src/pages/Subscriptions/subsList.js — lógica pura de la lista de suscripciones.
// Pausar/activar desde la fila (con "Deshacer" en el aviso) y la fecha corta.
// Sin React, para poder probarla sola (subsList.test.js).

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
