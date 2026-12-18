// src/demo/DemoContext.jsx
// Contexto de demo — replica la interfaz de AppContext pero vive 100% en memoria
// NUNCA escribe en IndexedDB — los datos se descartan al cerrar la pestaña
// Se activa cuando la URL contiene ?demo=true

import { setPeriodPrefs } from '../utils/period.js'
import { encryptBackupFile } from '../utils/backupFile.js'
import { createContext, useContext, useReducer, useCallback, useEffect, useRef, useMemo } from 'react'
import { buildDemoState, pickDemoPersonaId, scenarioIncomes } from './demoData.js'
import { currentDemoLanguage, storeDemoLang } from './demoLanguage.js'
import { setMoneyLocale, setDateLocale, fmtMoney, currencySymbol, catName, recurrenceLabel, methodLabel, localDateStr } from '../utils/index.js'
import { reconcileRules } from '../utils/recurringSources.js'
import { splitSetAsides } from '../utils/setAside.js'
import { buildSetAside, goalWithSetAside, goalWithoutSetAside, setAsideRoom } from '../utils/setAsideGoal.js'
import { splitDebts } from '../utils/debtDirection.js'
import { planConfirmations } from '../utils/recurringConfirm.js'
import { ruleFromRecord, withAmountFrom, ruleAfterLinkedRecord } from '../utils/recurring.js'
import { translate } from '../i18n/translate.js'
import { loadLang } from '../i18n/langCache.js'
import { applyTheme, watchSystemTheme } from '../utils/theme.js'
import { saveBlob, SAVED } from '../native/saveFile.js'

export const DemoContext = createContext(null)

// Suscripciones y Deudas tienen su regla de fijos también en el demo: después
// de cada cambio en el origen, las reglas se alinean en memoria (misma
// reconcileRules que la app real).
const SOURCE_ACTIONS = new Set(['ADD_SUB', 'DEL_SUB', 'UPDATE_SUB', 'ADD_DEBT', 'DEL_DEBT', 'UPDATE_DEBT'])
// Borrar el registro de una ocurrencia la deja omitida; re-agregarlo (deshacer) la reabre.
const RECORD_DEL = { DEL_INCOME: 'incomes', DEL_EXPENSE: 'expenses' }
const RECORD_ADD = { ADD_INCOME: true, ADD_EXPENSE: true }
function withLinkedSkip(prev, next, action) {
  let rec = null, deleted
  if (RECORD_DEL[action.type]) { rec = (prev[RECORD_DEL[action.type]] || []).find(r => r.id === action.id); deleted = true }
  else if (RECORD_ADD[action.type]) { rec = action.item; deleted = false }
  const rule = rec ? ruleAfterLinkedRecord(next.recurring || [], rec, { deleted }) : null
  return rule ? { ...next, recurring: next.recurring.map(r => r.id === rule.id ? rule : r) } : next
}

export function demoReducer(state, action) {
  const next = withLinkedSkip(state, baseReducer(state, action), action)
  if (!SOURCE_ACTIONS.has(action.type) || next === state) return next
  const ups = reconcileRules(next.recurring || [], next.subscriptions || [], next.debts || [], { today: localDateStr() })
  if (!ups.length) return next
  const ids = new Set(ups.map(r => r.id))
  return { ...next, recurring: [...(next.recurring || []).filter(r => !ids.has(r.id)), ...ups] }
}

// Replica el mismo reducer que AppContext para compatibilidad total
function baseReducer(state, action) {
  switch (action.type) {
    case 'HYDRATE':      return { ...state, ...action.payload, loading: false }
    case 'ADD_INCOME':   return { ...state, incomes:  [action.item, ...state.incomes] }
    case 'DEL_INCOME':   return { ...state, incomes:  state.incomes.filter(r => r.id !== action.id) }
    case 'ADD_EXPENSE':  return { ...state, expenses: [action.item, ...state.expenses] }
    case 'DEL_EXPENSE':  return { ...state, expenses: state.expenses.filter(r => r.id !== action.id) }
    case 'ADD_BUDGET':   return { ...state, budgets:  [...state.budgets, action.item] }
    case 'DEL_BUDGET':   return { ...state, budgets:  state.budgets.filter(b => b.id !== action.id) }
    case 'ADD_DEBT':     return { ...state, debts:    [...state.debts, action.item] }
    case 'DEL_DEBT':     return { ...state, debts:    state.debts.filter(d => d.id !== action.id) }
    case 'UPDATE_INCOME':  return { ...state, incomes:  state.incomes.map(r => r.id === action.item.id ? action.item : r) }
    case 'UPDATE_EXPENSE': return { ...state, expenses: state.expenses.map(r => r.id === action.item.id ? action.item : r) }
    case 'UPDATE_BUDGET':  return { ...state, budgets:  state.budgets.map(b => b.id === action.item.id ? action.item : b) }
    case 'ADD_SUB':        return { ...state, subscriptions: [action.item, ...(state.subscriptions||[])] }
    case 'DEL_SUB':        return { ...state, subscriptions: (state.subscriptions||[]).filter(s => s.id !== action.id) }
    case 'UPDATE_SUB':     return { ...state, subscriptions: (state.subscriptions||[]).map(s => s.id === action.item.id ? action.item : s) }
    case 'UPDATE_DEBT':    return { ...state, debts:    state.debts.map(d => d.id === action.item.id ? action.item : d) }
    case 'ADD_GOAL':     return { ...state, goals:    [...state.goals, action.item] }
    case 'DEL_GOAL':     return { ...state, goals:    state.goals.filter(g => g.id !== action.id) }
    case 'UPDATE_GOAL':  return { ...state, goals:    state.goals.map(g => g.id === action.item.id ? action.item : g) }
    case 'SET_RECURRING':return { ...state, recurring: action.items }
    case 'UPSERT_RULE':  return { ...state, recurring: [...(state.recurring || []).filter(r => r.id !== action.item.id), action.item] }
    case 'DEL_RULE':     return { ...state, recurring: (state.recurring || []).filter(r => r.id !== action.id) }
    // Deshacer "Pagado": saca los registros sin marcar la ocurrencia omitida.
    case 'REMOVE_RECORDS': {
      const ids = new Set(action.ids)
      return { ...state, incomes: state.incomes.filter(r => !ids.has(r.id)), expenses: state.expenses.filter(r => !ids.has(r.id)) }
    }
    // Confirmar ocurrencias en memoria: registros nuevos + deudas con saldo bajado.
    case 'APPLY_CONFIRMATIONS': {
      const inc = action.writes.filter(w => w.store === 'incomes').map(w => w.record)
      const exp = action.writes.filter(w => w.store === 'expenses').map(w => w.record)
      const debts = new Map(action.writes.filter(w => w.debt).map(w => [w.debt.id, w.debt]))
      return { ...state,
        incomes: [...inc, ...state.incomes],
        expenses: [...exp, ...state.expenses],
        debts: state.debts.map(d => debts.get(d.id) || d),
      }
    }
    case 'SAVE_SETTINGS':return { ...state, settings: action.settings }
    // En demo, "borrar todo" recarga los datos de la misma persona (y conserva el idioma elegido)
    case 'CLEAR_ALL':    return { ...state, ...buildDemoState(state.personaId, state.settings?.language) }
    // FN-UX-1: mismo filtro que la carga inicial, sin ingresos con fecha futura.
    case 'SET_SCENARIO': return { ...state, incomes: scenarioIncomes(state.personaId, action.scenario) }
    case 'SET_TOAST':    return { ...state, toast: action.toast }
    default:             return state
  }
}

const uid = () => Math.random().toString(36).slice(2, 10)

export function DemoProvider({ children }) {
  // Persona: ?persona=<id> en la URL o, si no, el idioma y la región del
  // navegador (en → EE. UU./USD, de → Alemania/EUR, es-VE → Venezuela/VES,
  // resto de es/pt → Sofía/COP; ver pickDemoPersonaId). Arranca en el mes positivo (aspiracional); el toggle
  // lleva a 'mes difícil'.
  // Idioma: ?lang=, luego el de ?persona=, luego el elegido antes en el demo y
  // por último el del navegador (demoLanguage.js, UX-N3).
  const [state, dispatch] = useReducer(demoReducer, null, () => {
    const language = currentDemoLanguage()
    return {
      ...buildDemoState(pickDemoPersonaId(language, {
        search: typeof window !== 'undefined' ? window.location.search : '',
        locales: typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : [],
      }), language, 'exitoso'),
      loading: false,
      toast: null,
    }
  })

  // Aplica idioma/moneda iniciales del demo una vez al montar (antes solo se
  // aplicaban al cambiar settings, así que el idioma detectado del navegador
  // no llegaba a fechas, formato de miles ni al <html lang>).
  useEffect(() => {
    const st = state.settings || {}
    document.documentElement.setAttribute('lang', st.language || 'es')
    setMoneyLocale(st.currency || 'CLP', st.language || 'es')
    setDateLocale(st.language || 'es')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Formato de dinero sincrónico en el render (mismo criterio que AppContext):
  // la persona de EE. UU. tiene que pintar "$1,250.00" desde el primer frame.
  setMoneyLocale(state.settings?.currency || 'CLP', state.settings?.language || 'es')
  setPeriodPrefs(state.settings)

  // Mismo criterio que AppContext: textos en el idioma activo vía ref.
  const langRef = useRef(state.settings?.language || 'es')
  langRef.current = state.settings?.language || 'es'
  useEffect(() => { loadLang(langRef.current) }, [state.settings?.language])
  // N4: con "Sistema", el demo también sigue a prefers-color-scheme en vivo.
  const themeSetting = state.settings?.theme
  useEffect(() => {
    if (themeSetting !== 'system') return undefined
    return watchSystemTheme(() => applyTheme('system'))
  }, [themeSetting])
  const tr = useCallback((key, vars) => translate(langRef.current, key, vars), [])

  const showToast = useCallback((msg, type = 'ok', action = null) => {
    dispatch({ type: 'SET_TOAST', toast: { msg, type, action } })
    setTimeout(() => dispatch({ type: 'SET_TOAST', toast: null }), action ? 6000 : 3500)
  }, [])
  const dismissToast = useCallback(() => dispatch({ type: 'SET_TOAST', toast: null }), [])

  // Borrado con deshacer en demo (en memoria: re-dispatch del ADD con el mismo item)
  // `linked`: mismo contrato que AppContext — registros que se borran y se
  // restauran junto con el principal (ingresos de los cobros de "Me deben").
  const deleteWithUndo = useCallback((store, item, deletedMsg, undoLabel, linked = []) => {
    const DEL = { incomes:'DEL_INCOME', expenses:'DEL_EXPENSE', budgets:'DEL_BUDGET', debts:'DEL_DEBT', goals:'DEL_GOAL', subscriptions:'DEL_SUB', recurring:'DEL_RULE' }
    const ADD = { incomes:'ADD_INCOME', expenses:'ADD_EXPENSE', budgets:'ADD_BUDGET', debts:'ADD_DEBT', goals:'ADD_GOAL', subscriptions:'ADD_SUB', recurring:'UPSERT_RULE' }
    if (!DEL[store] || !item?.id) return
    const all = [{ store, item }, ...(Array.isArray(linked) ? linked : []).filter(l => DEL[l?.store] && l?.item?.id)]
    for (const l of all) dispatch({ type: DEL[l.store], id: l.item.id })
    showToast(deletedMsg || tr('common.deleted'), 'ok', { label: undoLabel || tr('common.undo'), onAction: () => { for (const l of all) dispatch({ type: ADD[l.store], item: l.item }) } })
  }, [showToast, tr])

  // Todas las operaciones son en memoria — sin await, sin IndexedDB
  const addIncome    = useCallback((item) => { const it = { ...item, id: uid() }; dispatch({ type: 'ADD_INCOME',  item: it }); showToast(tr('demo.toast.added.income'), 'ok'); return it }, [showToast, tr])
  const updateIncome = useCallback((item) => { dispatch({ type: 'UPDATE_INCOME', item }) }, [])
  const delIncome   = useCallback((id)   => { dispatch({ type: 'DEL_INCOME',  id }) }, [])
  const addExpense  = useCallback((item) => { const it = { ...item, id: uid() }; dispatch({ type: 'ADD_EXPENSE', item: it }); showToast(tr('demo.toast.added.expense'), 'ok'); return it }, [showToast, tr])
  const delExpense    = useCallback((id)   => { dispatch({ type: 'DEL_EXPENSE', id }) }, [])
  const updateExpense = useCallback((item) => { dispatch({ type: 'UPDATE_EXPENSE', item }) }, [])
  const addBudget   = useCallback((item) => { dispatch({ type: 'ADD_BUDGET',  item: { ...item, id: uid() } }); showToast(tr('demo.toast.added.budget'), 'ok') }, [showToast, tr])
  const delBudget   = useCallback((id)   => { dispatch({ type: 'DEL_BUDGET',  id }) }, [])
  const addDebt     = useCallback((item) => { dispatch({ type: 'ADD_DEBT',    item: { ...item, id: uid() } }); showToast(tr('demo.toast.added.debt'), 'ok') }, [showToast, tr])
  const delDebt     = useCallback((id)   => { dispatch({ type: 'DEL_DEBT',    id }) }, [])
  const updateDebt   = useCallback((item) => { dispatch({ type: 'UPDATE_DEBT', item }) }, [])
  const updateBudget = useCallback((item) => { dispatch({ type: 'UPDATE_BUDGET', item }) }, [])
  const addGoal     = useCallback((item) => { dispatch({ type: 'ADD_GOAL',    item: { ...item, id: uid() } }); showToast(tr('demo.toast.added.goal'), 'ok') }, [showToast, tr])
  const delGoal     = useCallback((id)   => { dispatch({ type: 'DEL_GOAL',    id }) }, [])
  const updateGoal  = useCallback((item) => { dispatch({ type: 'UPDATE_GOAL', item }) }, [])
  const addSubscription    = useCallback((item) => { dispatch({ type: 'ADD_SUB', item: { ...item, id: 'sub-' + Math.random().toString(36).slice(2,9) } }); showToast(tr('demo.toast.added.subscription'), 'ok') }, [showToast, tr])
  const deleteSubscription = useCallback((id)   => { dispatch({ type: 'DEL_SUB', id }) }, [])
  const updateSubscription = useCallback((item) => { dispatch({ type: 'UPDATE_SUB', item }) }, [])

  // ── Movimientos fijos (en memoria) ──
  const stateRef = useRef(state)
  stateRef.current = state
  const saveRule = useCallback((rule) => {
    const item = { ...rule, id: rule.id || 'rec-' + uid(), createdAt: rule.createdAt || new Date().toISOString() }
    dispatch({ type: 'UPSERT_RULE', item })
    return item
  }, [])
  const confirmOccurrences = useCallback((items) => {
    const st = stateRef.current
    const debtsById = new Map((st.debts || []).map(d => [d.id, d]))
    const writes = planConfirmations(items, [...st.incomes, ...st.expenses], debtsById, { today: localDateStr(), now: new Date().toISOString() })
    if (writes.length) dispatch({ type: 'APPLY_CONFIRMATIONS', writes })
    // Una deuda saldada termina su regla (como en la app real).
    if (writes.some(w => w.debt)) dispatch({ type: 'UPDATE_DEBT', item: writes.filter(w => w.debt).slice(-1)[0].debt })
    return { records: writes.map(w => w.record), debts: writes.filter(w => w.debt).map(w => w.debt) }
  }, [])
  // "Deshacer" de "Pagado": mismo contrato que AppContext, en memoria.
  const undoConfirmations = useCallback((res, prevDebts = []) => {
    const ids = (res?.records || []).map(r => r.id)
    if (ids.length) dispatch({ type: 'REMOVE_RECORDS', ids })
    for (const d of prevDebts || []) if (d?.id) dispatch({ type: 'UPDATE_DEBT', item: d })
  }, [])
  const skipOccurrence = useCallback((rule, date, skip = true) => {
    const skipped = new Set(rule.skipped || [])
    if (skip) skipped.add(date); else skipped.delete(date)
    return saveRule({ ...rule, skipped: [...skipped].sort() })
  }, [saveRule])
  const setRuleAmountFrom = useCallback((rule, ym, amount) => saveRule(withAmountFrom(rule, ym, amount)), [saveRule])
  const addWithRule = useCallback((kind, data, freq = 'monthly') => {
    const rule = saveRule(ruleFromRecord(data, { kind, freq, id: 'rec-' + uid() }))
    const linked = { ...data, recurringId: rule.id, occurrenceDate: data.date }
    dispatch({ type: kind === 'income' ? 'ADD_INCOME' : 'ADD_EXPENSE', item: { ...linked, id: uid() } })
    showToast(tr(kind === 'income' ? 'demo.toast.added.income' : 'demo.toast.added.expense'), 'ok')
    return rule
  }, [saveRule, showToast, tr])

  const updateSettings = useCallback((settings) => {
    dispatch({ type: 'SAVE_SETTINGS', settings })
    storeDemoLang(settings.language)
    applyTheme(settings.theme)
    document.documentElement.setAttribute('lang', settings.language || 'es')
    // El demo también debe respetar el formato de miles de la moneda elegida
    // (AppContext lo hace en un efecto; aquí el provider es independiente).
    setMoneyLocale(settings.currency || 'CLP', settings.language || 'es')
    setDateLocale(settings.language || 'es')
  }, [])

  // En demo, "borrar todo" recarga datos demo — no puede dejar vacío
  const clearAll = useCallback(() => {
    dispatch({ type: 'CLEAR_ALL' })
    showToast(tr('demo.toast.reset'), 'ok')
  }, [showToast, tr])

  // loadDemo en demo = recarga los datos originales
  const loadDemo = useCallback(() => {
    dispatch({ type: 'HYDRATE', payload: buildDemoState(state.personaId, state.settings?.language) })
    showToast(tr('demo.toast.reloaded'), 'ok')
  }, [showToast, tr, state.personaId, state.settings?.language])

  // Export funciona normalmente — usa datos demo
  const exportCSV = useCallback(async () => {
    const rows = [
      ['type', 'date', 'description', 'category', 'amount', 'method', 'recurrence'].map(c => tr(`csv.col.${c}`)),
      ...state.incomes.map(r  => [tr('csv.type.income'),  r.date, r.source,      catName(r.category, langRef.current), r.amount,  '',                                     recurrenceLabel(r.recurrence, langRef.current)]),
      // Apartar no es gasto: fila propia, como en AppContext.exportCSV.
      ...splitSetAsides(state.expenses).expenses.map(r => [tr('csv.type.expense'), r.date, r.description, catName(r.category, langRef.current), -r.amount, methodLabel(r.method, langRef.current), recurrenceLabel(r.recurrence, langRef.current)]),
      ...splitSetAsides(state.expenses).setAsides.map(r => [tr('csv.type.setAside'), r.date, r.description || '', r.dest === 'invest' ? tr('csv.setAside.invest') : tr('csv.setAside.goal'), Number(r.amount) || 0, '', '']),
    ]
    const csv  = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    try {
      const r = await saveBlob(blob, 'moyiq-demo-data.csv')
      showToast(r === SAVED ? tr('demo.toast.csv') : tr('toast.saveCancelled'), r === SAVED ? 'ok' : 'info')
      return r
    } catch (e) {
      showToast(tr('toast.csvError'), 'error')
      throw e
    }
  }, [state.incomes, state.expenses, showToast, tr])

  const exportData = useCallback(async (opts) => {
    const { personaId: _personaId, ...data } = buildDemoState(state.personaId, state.settings?.language)
    const passphrase = typeof opts?.passphrase === 'string' ? opts.passphrase : null
    const blob = passphrase
      ? new Blob([await encryptBackupFile(data, passphrase)], { type: 'text/plain' })
      : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    try {
      const r = await saveBlob(blob, passphrase ? 'moyiq-demo-backup.enc.txt' : 'moyiq-demo-backup.json')
      showToast(r === SAVED ? tr('demo.toast.json') : tr('toast.saveCancelled'), r === SAVED ? 'ok' : 'info')
      return r
    } catch (e) {
      showToast(tr('toast.backupError'), 'error')
      throw e
    }
  }, [showToast, tr, state.personaId, state.settings?.language])

  // Import en demo: solo memoria, no persiste
  const importData = useCallback(async (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result)
          dispatch({ type: 'HYDRATE', payload: data })
          showToast(tr('demo.toast.imported'), 'ok')
          resolve()
        } catch {
          showToast(tr('toast.readError'), 'error')
          reject()
        }
      }
      reader.readAsText(file)
    })
  }, [showToast, tr])

  const setScenario = useCallback((scenario) => {
    dispatch({ type: 'SET_SCENARIO', scenario })
    // Total de ingresos del mes activo de ese escenario (antes iba fijo en el texto).
    const month = state.settings?.activeMonth || ''
    const list = scenarioIncomes(state.personaId, scenario)
    const total = list.filter(r => r.date?.startsWith(month)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
    const sym = currencySymbol(state.settings?.currency, state.settings?.language)
    showToast(tr(scenario === 'exitoso' ? 'demo.toast.scenarioGood' : 'demo.toast.scenarioHard', { amount: fmtMoney(total, sym) }), 'ok')
  }, [showToast, tr, state.personaId, state.settings?.activeMonth, state.settings?.currency, state.settings?.language])

  // Apartar (F-1): mismo contrato que AppContext, en memoria y sin el aviso de
  // "gasto agregado" (no es un gasto).
  const addSetAside = useCallback(({ amount, date, dest, goalId = null, reserveId = null, description = '', method = '' }) => {
    const goal = dest === 'goal' ? (stateRef.current.goals || []).find(g => g.id === goalId) : null
    if (dest === 'goal' && !goal) return null
    const amt = goal ? setAsideRoom(goal, amount) : amount
    const rec = buildSetAside({ amount: amt, date, dest, goalId, reserveId, description: description || goal?.name || '', method })
    if (!rec) return null
    const item = { ...rec, id: uid() }
    dispatch({ type: 'ADD_EXPENSE', item })
    if (goal) {
      const next = goalWithSetAside(goal, { amount: item.amount, date: item.date, method, ref: item.id })
      if (next) dispatch({ type: 'UPDATE_GOAL', item: next })
    }
    return item
  }, [])
  const delSetAside = useCallback((id) => {
    const rec = (stateRef.current.expenses || []).find(r => r.id === id)
    dispatch({ type: 'DEL_EXPENSE', id })
    if (rec?.dest === 'goal') {
      const next = goalWithoutSetAside((stateRef.current.goals || []).find(g => g.id === rec.goalId), rec)
      if (next) dispatch({ type: 'UPDATE_GOAL', item: next })
    }
    return rec || null
  }, [])
  const setAsideSplit = useMemo(() => splitSetAsides(state.expenses), [state.expenses])

  // Mismo reparto "Debo" / "Me deben" que AppContext (utils/debtDirection.js).
  const { owe: oweDebts, owed: receivables } = useMemo(() => splitDebts(state.debts), [state.debts])
  const value = {
    ...state,
    debts: oweDebts, receivables,
    expenses: setAsideSplit.expenses, setAsides: setAsideSplit.setAsides, addSetAside, delSetAside,
    addIncome,  delIncome,  updateIncome,
    addExpense, delExpense, updateExpense,
    addBudget,  delBudget,  updateBudget,
    addDebt,    delDebt,    updateDebt,
    addGoal,    delGoal,    updateGoal,
    addSubscription, deleteSubscription, updateSubscription,
    saveRule, confirmOccurrences, undoConfirmations, skipOccurrence, setRuleAmountFrom, addWithRule,
    updateSettings,
    clearAll,   loadDemo,
    exportData, exportCSV,  importData,
    // Sync no disponible en demo (no-ops)
    enableSync: async () => { showToast(tr('demo.toast.noSync'), 'ok'); return { ok:false } },
    disableSync: () => {},
    showToast, dismissToast, deleteWithUndo, setScenario,
  }

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}

// Hook que devuelve el contexto de demo
export const useDemo = () => {
  const ctx = useContext(DemoContext)
  if (!ctx) throw new Error('useDemo debe usarse dentro de DemoProvider')
  return ctx
}
