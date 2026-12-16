// src/pages/Investments/portfolio/recordOperation.js — registrar una operación
// (fase 3: un solo camino para Portafolio y la ficha del activo).
//
// Primero la operación; después la posición (planTrade en utils/investTrade.js
// decide el efecto: crear, actualizar, cerrar o "varios lotes"). Si la posición
// no se pudo ajustar, la operación queda guardada y se avisa (effectFailed).
// store: core/investData.js o la tienda del demo (demo/demoInvestBook.js), con
// la misma forma. No recarga nada: cada pantalla refresca lo suyo.
import { newOperationUid } from '../../../core/investData.js'
import { planTrade, localToday } from '../../../utils/investTrade.js'
import { readArsKind } from '../../../utils/investValuation.js'

// Dólar argentino elegido en Portafolio (MEP u Oficial): la ficha lo usa para
// el tipo de cambio de la operación, igual que Portafolio. Solo se lee.
export function arsKindHere() {
  return readArsKind((k) => { try { return localStorage.getItem(k) } catch { return null } })
}

// → { ok: false, error: 'invalid', fields } | { ok: false, error, ... } (de la tienda)
//   | { ok: true, op, effect, effectFailed }
export async function recordOperation(store, form, { holdings = [], ops = [], quoteCcy = null, rates = {}, today = localToday(), uid = newOperationUid() } = {}) {
  const t = String(form?.ticker || '').toUpperCase().trim()
  const lots = (holdings || []).filter(h => h.t === t)
  const plan = planTrade(form || {}, { lots, ops, quoteCcy, rates, today, uid })
  if (!plan.ok) return { ok: false, error: 'invalid', fields: plan.errors }
  const saved = await store.saveOperations([plan.op])
  if (!saved.ok) return saved
  const e = plan.effect
  let effectOk = true
  if (e.kind === 'create') effectOk = (await store.addHolding(e.input, { allowZeroCost: e.input.cost === 0 })).ok
  else if (e.kind === 'update') effectOk = (await store.updateHolding(e.prev, e.input)).ok
  return { ok: true, op: plan.op, effect: e, effectFailed: !effectOk }
}

// El aviso después de guardar (mismas claves que Portafolio, text.*.js).
// → { key, vars, tone, close } ; close: vendió todo y hay que preguntar si se
// quita la posición.
export function recordNotice(r) {
  const tk = r?.op?.ticker || ''
  const kind = r?.effect?.kind
  if (r?.effectFailed) return { key: 'pf.toast.effectFailed', vars: { t: tk }, tone: 'error', close: false }
  if (kind === 'close') return { key: 'pf.toast.soldAll', vars: { t: tk }, tone: 'ok', close: true }
  if (kind === 'create') return { key: 'pf.toast.created', vars: { t: tk }, tone: 'ok', close: false }
  if (kind === 'lots') return { key: 'pf.toast.lots', vars: { t: tk, n: r.effect.count }, tone: 'error', close: false }
  return { key: 'pf.toast.opSaved', vars: {}, tone: 'ok', close: false }
}
