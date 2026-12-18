// src/components/plan/planChecklist.js — «Completa tu plan · n de 5» (1.3 del
// benchmark de mercado, Finanzas P10, 18-dic-2026).
//
// El onboarding ya pide el país, el ingreso del mes y el primer gasto (lo que
// hace falta para ver el disponible propio). Lo demás que arma el plan pasa a
// esta lista, que reemplaza a «Primeros pasos» (cuyos pasos 1 y 2, ingreso y
// gasto, ahora se cumplen en el onboarding):
//   1. fixed   — al menos un pago fijo (regla de gasto activa; suscripciones y
//                cuotas de deudas cuentan, ya son reglas)
//   2. budget  — al menos un presupuesto
//   3. goal    — al menos una meta
//   4. period  — el período del mes elegido en Ajustes (periodMode guardado) o
//                revisado desde la lista: «Mes calendario» ya es una elección
//                válida y el selector no guarda nada si no cambia
//   5. el último depende del dispositivo:
//      account — sin cuenta («Probar sin cuenta», core/guestMode.js): respaldar
//                creando la cuenta. Se cumple al crearla (deja de ser invitado
//                y el paso pasa a ser avisos o respaldo)
//      alerts  — avisos activados donde se pueden ofrecer (push web o avisos
//                locales de la app de tienda)
//      backup  — donde no: un archivo de respaldo o el sync cifrado activo
//
// Todo sale de los datos reales, nunca de un flag de «hecho» (salvo la revisión
// del período, que no deja otro rastro). Quién la ve y cuándo desaparece se
// decide con las mismas reglas de Primeros pasos (pages/Dashboard/firstSteps.js):
// solo cuentas nuevas, 30 días, nunca más después de completarla, «Ocultar» por
// dispositivo, nunca en el demo.

export const PLAN_STEP_IDS = ['fixed', 'budget', 'goal', 'period']
export const PLAN_LAST_STEP_IDS = ['account', 'alerts', 'backup']
// Este dispositivo (localStorage): la persona abrió el período desde la lista.
export const PLAN_PERIOD_SEEN_KEY = 'fos_plan_period_seen'
export const PERIOD_MODES = ['calendar', 'payday', 'quincena']

const has = (a) => Array.isArray(a) && a.length > 0

/** ¿Ya se eligió el período? (cualquier modo guardado en Ajustes). */
export const periodChosen = (settings) => PERIOD_MODES.includes(settings?.periodMode)

/** Qué paso cierra la lista en este dispositivo. */
export function lastStepId({ guest = false, pushOffered = false } = {}) {
  if (guest) return 'account'
  return pushOffered ? 'alerts' : 'backup'
}

export function planProgress({
  budgets = [], goals = [], recurring = [], settings = {}, periodSeen = false,
  guest = false, pushOffered = false, pushOn = false, lastBackupAt = null, syncOn = false,
} = {}) {
  const rules = (Array.isArray(recurring) ? recurring : []).filter(r => r && !r.paused)
  const doneById = {
    fixed: rules.some(r => r.kind !== 'income'),
    budget: has(budgets),
    goal: has(goals),
    period: periodChosen(settings) || !!periodSeen,
    account: false,
    alerts: !!pushOn,
    backup: !!lastBackupAt || !!syncOn,
  }
  const ids = [...PLAN_STEP_IDS, lastStepId({ guest, pushOffered })]
  const steps = ids.map(id => ({ id, done: !!doneById[id] }))
  const done = steps.filter(s => s.done).length
  return {
    steps,
    done,
    total: steps.length,
    complete: done === steps.length,
    // El primer paso pendiente lleva la explicación y el botón principal.
    nextId: steps.find(s => !s.done)?.id || null,
  }
}

export function readPeriodSeen(storage = globalThis.localStorage) {
  try { return storage?.getItem(PLAN_PERIOD_SEEN_KEY) === '1' } catch { return false }
}
export function markPeriodSeen(storage = globalThis.localStorage) {
  try { storage?.setItem(PLAN_PERIOD_SEEN_KEY, '1') } catch { /* sin almacenamiento: el paso se cumple al elegir un período */ }
}
