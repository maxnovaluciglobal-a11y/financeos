// src/context/AppContext.jsx — v1.2 (QA fixes)
// FIX aplicados:
//   1. DB-first: await dbAdd() ANTES de dispatch() — garantiza persistencia
//   2. Error handling con toast visible al usuario
//   3. BOM UTF-8 en CSV para Excel Windows
//   4. currency guardado como código limpio ('CLP', no 'CLP — Peso chileno')
//   5. activeMonth en settings para filtro por mes
//   6. Loading states para acciones async

import { createContext, useContext, useReducer, useEffect, useCallback, useMemo, useState, useRef } from 'react'
import {
  dbGetAll, dbAdd, dbDelete, clearAllData,
  getSettings, saveSettings, exportAllData, importAllData,
  isUsingFallback, firstRunSettings,
  reconcileRecurringSources, confirmOccurrencesInDb,
} from '../core/db/index.js'
import { uid, buildSeed, setMoneyLocale, setDateLocale, localDateStr, catName, recurrenceLabel, methodLabel } from '../utils/index.js'
import { tagSample, withoutSampleFlag, sampleIdsByStore } from '../utils/sampleData.js'
import { dueAutoConfirmations, ruleFromRecord, withAmountFrom, ruleAfterLinkedRecord } from '../utils/recurring.js'
import { monthAdvance } from '../utils/monthAdvance.js'
import { setPeriodPrefs, periodPrefs, currentPeriodKey } from '../utils/period.js'
import { markLocalChange, pullAndApplyIfNewer, isSyncEnabled, setSyncEnabled, initialSync, pushNow, syncRequirement, setupPassphrase, unlockWithPassphrase, syncStatus, onSyncStatus } from '../core/sync.js'
import { hapticTap } from '../utils/haptics.js'
import { translate } from '../i18n/translate.js'
import { loadLang } from '../i18n/langCache.js'
import { requestPersistentStorage } from '../utils/storagePersist.js'
import { toCsv } from '../utils/csvSafe.js'
import { extraCsvRows } from '../utils/csvExtraRows.js'
import { splitSetAsides } from '../utils/setAside.js'
import { splitDebts } from '../utils/debtDirection.js'
import { encryptBackupFile } from '../utils/backupFile.js'
import { logClientError, logRejection } from '../utils/errorLog.js'
import { isNewerDbError } from '../utils/forceUpdate.js'
import { applyTheme, watchSystemTheme } from '../utils/theme.js'
import { saveBlob, SAVED } from '../native/saveFile.js'
import { convertColorList } from '../utils/legacyColors.js'
import { runOnVisible } from './visibilitySync.js'

export const AppContext = createContext(null)

const initialState = {
  incomes:  [],
  expenses: [],
  budgets:  [],
  debts:    [],
  goals:    [],
  subscriptions: [],
  recurring: [],    // reglas de movimientos fijos (utils/recurring.js)
  // Antes de hidratar: lo del navegador (idioma/país/moneda), no 'es'/CL fijo.
  // getSettings() lo reemplaza enseguida por lo guardado, si hay algo guardado.
  settings: firstRunSettings(),
  loading:  true,
  toast:    null, // { msg, type } — 'ok' | 'error'
}

export function reducer(state, action) {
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
    case 'UPDATE_DEBT':    return { ...state, debts:    state.debts.map(d => d.id === action.item.id ? action.item : d) }
    case 'ADD_GOAL':     return { ...state, goals:    [...state.goals, action.item] }
    case 'DEL_GOAL':     return { ...state, goals:    state.goals.filter(g => g.id !== action.id) }
    case 'UPDATE_GOAL':  return { ...state, goals:    state.goals.map(g => g.id === action.item.id ? action.item : g) }
    case 'ADD_SUB':      return { ...state, subscriptions: [action.item, ...state.subscriptions] }
    case 'DEL_SUB':      return { ...state, subscriptions: state.subscriptions.filter(s => s.id !== action.id) }
    case 'UPDATE_SUB':   return { ...state, subscriptions: state.subscriptions.map(s => s.id === action.item.id ? action.item : s) }
    case 'SET_RECURRING':return { ...state, recurring: action.items }
    case 'UPSERT_RULE':  return { ...state, recurring: [...state.recurring.filter(r => r.id !== action.item.id), action.item] }
    case 'DEL_RULE':     return { ...state, recurring: state.recurring.filter(r => r.id !== action.id) }
    case 'SAVE_SETTINGS':return { ...state, settings: action.settings }
    case 'CLEAR_ALL':    return { ...state, incomes: [], expenses: [], budgets: [], debts: [], goals: [], subscriptions: [], recurring: [] }
    case 'SET_TOAST':    return { ...state, toast: action.toast }
    default:             return state
  }
}

// Al volver a la app, como mucho un sync cada 30 s (V-ENG-FN1).
const VIS_SYNC_THROTTLE_MS = 30_000

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState)

  // Textos de toasts/CSV en el idioma activo. AppContext es el provider, no
  // puede usar useT(); lee el idioma por ref para que los callbacks memoizados
  // no tengan que depender de settings.
  const langRef = useRef(state.settings?.language || 'es')
  langRef.current = state.settings?.language || 'es'
  useEffect(() => { loadLang(langRef.current) }, [state.settings?.language])
  // N4: con el tema "Sistema", seguir a prefers-color-scheme en vivo. Aplicar
  // al guardar o hidratar ya lo hacen rehydrate/updateSettings; acá solo se
  // escucha (aplicar en el montaje pintaría el tema del estado inicial antes de
  // leer los ajustes guardados).
  const themeSetting = state.settings?.theme
  useEffect(() => {
    if (themeSetting !== 'system') return undefined
    return watchSystemTheme(() => applyTheme('system'))
  }, [themeSetting])
  const tr = useCallback((key, vars) => translate(langRef.current, key, vars), [])

  // ── Toast helper ─────────────────────────────────────────────────────────────
  // action opcional: { label, onAction } → renderiza un botón (p.ej. "Deshacer").
  // Con acción, el toast dura más (6s) para dar tiempo a reaccionar.
  const toastTimer = useRef(null)
  const showToast = useCallback((msg, type = 'ok', action = null) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    dispatch({ type: 'SET_TOAST', toast: { msg, type, action } })
    toastTimer.current = setTimeout(() => dispatch({ type: 'SET_TOAST', toast: null }), action ? 6000 : 3500)
  }, [])
  const dismissToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    dispatch({ type: 'SET_TOAST', toast: null })
  }, [])

  // ── Re-hidratar desde la DB (reutilizado por hydrate inicial y por el sync) ────
  // C-21: una relectura de la base que no viene de un cambio del usuario
  // (arranque, mantenimiento de fijos, datos que llegan del sync) no marca
  // "cambio local". Antes sí lo hacía y un dispositivo nuevo y vacío ganaba la
  // comparación por fecha y pisaba la copia de la nube.
  const quietRef = useRef(null)
  // Sync: motivo de bloqueo (frase de paso…) y estado visible (G1-N3).
  const [syncBlocked, setSyncBlocked] = useState(null)
  const [syncState, setSyncState] = useState(() => syncStatus())
  const rehydrate = useCallback(async (opts) => {
    const [incomes, expenses, budgets, debts, goals, subscriptions, recurring, settings] = await Promise.all([
      dbGetAll('incomes'), dbGetAll('expenses'), dbGetAll('budgets'),
      dbGetAll('debts'),   dbGetAll('goals'),    dbGetAll('subscriptions'),
      dbGetAll('recurring').catch((e) => {
        // ING-5: antes se tragaba en silencio y los fijos desaparecían de la vista.
        logClientError({ type: 'rehydrate', message: `recurring: ${e?.name || e?.message || String(e)}` })
        showToast(tr('toast.recurringLoadError'), 'error')
        return []
      }), getSettings(),
    ])
    // Metas guardadas con el color de la marca anterior: se convierten al leer
    // (utils/legacyColors.js), sin reescribir la base.
    const payload = { incomes, expenses, budgets, debts, goals: convertColorList(goals).list, subscriptions, recurring, settings }
    if (opts?.notLocalChange) quietRef.current = payload
    dispatch({ type: 'HYDRATE', payload })
    applyTheme(settings.theme)
    // Sin esto un lector de pantalla pronuncia toda la app con reglas fonéticas
    // españolas aunque el idioma elegido sea inglés, portugués o alemán.
    document.documentElement.setAttribute('lang', settings.language || 'es')
  }, [showToast, tr])

  // Alinea las reglas de Suscripciones/Deudas después de un cambio en el origen.
  const syncSources = useCallback(async () => {
    try {
      const ups = await reconcileRecurringSources()
      if (ups.length) dispatch({ type: 'SET_RECURRING', items: await dbGetAll('recurring') })
    } catch (e) { console.error('[moyiq] fijos de suscripciones/deudas:', e) }
  }, [])

  // ── Borrado con deshacer ──────────────────────────────────────────────────────
  // Reemplaza el confirm() nativo: borra de inmediato y ofrece "Deshacer" ~6s.
  // Restaura re-insertando el MISMO item (conserva su id) y rehidratando desde DB.
  // Genérico y sin tocar el esquema: store ∈ incomes|expenses|budgets|debts|goals|subscriptions.
  // Suscripciones y Deudas tienen su regla de fijos: tras borrar o deshacer,
  // la regla se alinea (termina o se reabre) — ver reconcileRecurringSources.
  const resyncIfSource = async (store) => {
    if (store !== 'subscriptions' && store !== 'debts') return
    try { await reconcileRecurringSources(); dispatch({ type: 'SET_RECURRING', items: await dbGetAll('recurring') }) } catch (e) { logClientError({ type: 'swallowed', message: String(e?.message || e), source: 'context.reconcileRecurring' }) }
  }
  // Registro de una ocurrencia borrado → la ocurrencia queda omitida (no la
  // recrea el registro automático); restaurado → se reabre. utils/recurring.js.
  const markLinked = async (record, deleted) => {
    if (!record?.recurringId) return
    try {
      const next = ruleAfterLinkedRecord(await dbGetAll('recurring'), record, { deleted })
      if (next) { await dbAdd('recurring', next); dispatch({ type: 'UPSERT_RULE', item: next }) }
    } catch (e) { console.error('[moyiq] fijo del registro borrado:', e) }
  }
  // `linked` (opcional): registros que se borran y se restauran JUNTO con el
  // principal, con un solo "Deshacer" — ej. los ingresos que creó un cobro de
  // "Me deben" (utils/debtDirection.js · linkedCollectionIncomes).
  const deleteWithUndo = useCallback(async (store, item, deletedMsg, undoLabel, linked = []) => {
    if (!item?.id) return
    const all = [{ store, item }, ...(Array.isArray(linked) ? linked : []).filter(l => l?.store && l?.item?.id)]
    const isRecord = (st) => st === 'incomes' || st === 'expenses'
    try {
      for (const l of all) {
        await dbDelete(l.store, l.item.id)
        if (isRecord(l.store)) await markLinked(l.item, true)
      }
      await rehydrate()
      for (const st of new Set(all.map(l => l.store))) await resyncIfSource(st)
      hapticTap()
      showToast(deletedMsg || tr('common.deleted'), 'ok', {
        label: undoLabel || tr('common.undo'),
        onAction: async () => {
          try {
            for (const l of all) {
              await dbAdd(l.store, l.item)
              if (isRecord(l.store)) await markLinked(l.item, false)
            }
            await rehydrate()
            for (const st of new Set(all.map(l => l.store))) await resyncIfSource(st)
          } catch { showToast(tr('toast.undoFailed'), 'error') }
        },
      })
    } catch (e) {
      showToast(tr('toast.deleteError'), 'error')
    }
  }, [rehydrate, showToast, tr])

  // ── Movimientos fijos: mantenimiento al abrir (y al volver a la app) ───────
  // 1) Suscripciones/Deudas → reglas (idempotente, una transacción).
  // 2) El mes activo avanza solo si empezó un mes nuevo (utils/monthAdvance.js).
  // 3) Reglas con registro automático: se registran las ocurrencias ya vencidas
  //    (idempotente: ids deterministas + chequeo dentro de la transacción).
  // Un candado evita dos pasadas a la vez (StrictMode, visibilitychange).
  const maintRef = useRef(false)
  const runRecurringMaintenance = useCallback(async () => {
    if (maintRef.current) return
    maintRef.current = true
    try {
      const upserts = await reconcileRecurringSources()
      const settings = await getSettings()
      // El mes activo avanza al período de hoy (con día de cobro puede ser el mes siguiente).
      const adv = monthAdvance(settings, currentPeriodKey(new Date(), periodPrefs(settings)))
      if (adv) await saveSettings(adv)
      const [rules, incomes, expenses] = await Promise.all([dbGetAll('recurring'), dbGetAll('incomes'), dbGetAll('expenses')])
      // Solo gastos: un apartado lleva el nombre de la meta como descripción y
      // taparía el fijo del mismo nombre (nunca se registraría).
      const due = dueAutoConfirmations(rules, { incomes, expenses: splitSetAsides(expenses).expenses, today: localDateStr() })
      let created = 0
      if (due.length) created = (await confirmOccurrencesInDb(due.map(o => ({ rule: o.rule, date: o.date, review: true })))).records.length
      if (upserts.length || adv || created) await rehydrate({ notLocalChange: true })
      if (created) showToast(tr(created === 1 ? 'rec.toast.autoOne' : 'rec.toast.autoMany', { n: created }), 'ok')
    } catch (e) {
      console.error('[moyiq] mantenimiento de fijos:', e)
    } finally {
      maintRef.current = false
    }
  }, [rehydrate, showToast, tr])

  // ── Sync: baja y aplica lo de otros dispositivos, o sube lo pendiente ──────
  // (pullAndApplyIfNewer). Una sola pasada a la vez; no-op con el sync apagado.
  const syncingRef = useRef(false)
  const runSync = useCallback(async () => {
    if (!isSyncEnabled() || syncingRef.current) return
    syncingRef.current = true
    try {
      const r = await pullAndApplyIfNewer(() => rehydrate({ notLocalChange: true }))
      if (r?.applied) { showToast(tr('toast.syncedFromOther'), 'ok'); runRecurringMaintenance() }
      if (r?.blocked) setSyncBlocked(r.blocked)
    } catch (e) {
      logRejection('AppContext:runSync')(e)
    } finally {
      syncingRef.current = false
    }
  }, [rehydrate, runRecurringMaintenance, showToast, tr])

  // ── Hydrate from DB on mount ──────────────────────────────────────────────────
  const hydratedRef = useRef(false)
  useEffect(() => {
    async function hydrate() {
      try {
        await rehydrate({ notLocalChange: true })
        if (isUsingFallback()) {
          showToast(tr('toast.fallbackMode'), 'ok')
        }
        await runRecurringMaintenance()
        hydratedRef.current = true
        // Sync opcional: si está activo, baja los cambios de otros dispositivos (no-op si apagado)
        runSync()
      } catch (e) {
        console.error('Hydration error:', e)
        // Base existente que no abre: pantalla de error bloqueante (App.jsx),
        // nunca la app vacía sobre localStorage (ver DbOpenError en core/db).
        if (e?.name === 'DbOpenError') { dispatch({ type: 'HYDRATE', payload: { dbError: isNewerDbError(e) ? 'version' : true } }); return }
        dispatch({ type: 'HYDRATE', payload: {} })
        hydratedRef.current = true
        showToast(tr('toast.loadError'), 'error')
      }
    }
    hydrate()
  }, [rehydrate, runRecurringMaintenance, runSync, showToast, tr])

  // Volver a la app otro día (o en otro mes) con la pestaña abierta. Con el
  // sync activo también baja lo de otros dispositivos (V-ENG-FN1), como mucho
  // una vez cada 30 s, y reintenta lo que no subió.
  const lastVisSyncRef = useRef(0)
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible' || !hydratedRef.current) return
      // Primero el pull y después el mantenimiento (visibilitySync.js).
      const shouldSync = Date.now() - lastVisSyncRef.current >= VIS_SYNC_THROTTLE_MS
      if (shouldSync) lastVisSyncRef.current = Date.now()
      runOnVisible({ shouldSync, runSync, runMaintenance: runRecurringMaintenance }).catch(logRejection('AppContext:onVisible'))
    }
    // Volvió la conexión: reintenta enseguida (G1-N3).
    const onOnline = () => { if (hydratedRef.current) runSync() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onOnline)
    }
  }, [runRecurringMaintenance, runSync])

  // Estado del sync a la vista. Un push que choca con una copia con frase de
  // paso bloquea igual que el pull; un sync que sale bien desbloquea.
  useEffect(() => onSyncStatus((st) => {
    setSyncState(st)
    if (st.error === 'passphrase_required') setSyncBlocked('passphrase_required')
    else if (st.state === 'ok') setSyncBlocked(null)
  }), [])

  // ── Observa cambios locales → agenda push al sync (no-op si sync apagado) ──────
  useEffect(() => {
    if (!hydratedRef.current) return  // no dispara durante la hidratación inicial
    const q = quietRef.current
    if (q && ['incomes', 'expenses', 'budgets', 'debts', 'goals', 'subscriptions', 'recurring'].every(k => state[k] === q[k])) return
    markLocalChange()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the synced collections should mark a local change; depending on the whole state would also fire on settings/toast/UI changes and schedule needless sync pushes
  }, [state.incomes, state.expenses, state.budgets, state.debts, state.goals, state.subscriptions, state.recurring])
  // ── Formato de dinero según la moneda (y el idioma) del usuario ──────────────
  // En el render y no en un efecto: el provider se renderiza antes que sus
  // hijos, así que la primera pintura ya sale con los decimales/símbolo de la
  // moneda correcta (con un efecto, los hijos pintaban una vez con el locale
  // anterior). Es idempotente: solo asigna 4 variables de módulo.
  setMoneyLocale(state.settings?.currency || 'CLP', state.settings?.language || 'es')
  // Período de las cifras (utils/period.js): mes calendario por defecto.
  setPeriodPrefs(state.settings)
  // ── Formato de fechas según el IDIOMA (no la moneda): "Sep" vs "sept" vs "set" ──
  useEffect(() => {
    setDateLocale(state.settings?.language || 'es')
  }, [state.settings?.language])


  // ── Actions — FIX: DB primero, luego dispatch ─────────────────────────────────

  const addIncome = useCallback(async (data) => {
    const item = { ...data, id: uid(), createdAt: new Date().toISOString() }
    try {
      await dbAdd('incomes', item)          // DB primero
      dispatch({ type: 'ADD_INCOME', item }) // UI después de confirmar
      requestPersistentStorage()
      return item // A9: el alta rápida lo usa para "Deshacer"
    } catch (e) {
      showToast(tr('toast.save.income'), 'error')
      throw e
    }
  }, [showToast, tr])

  const delIncome = useCallback(async (id) => {
    try {
      const rec = (await dbGetAll('incomes')).find(r => r.id === id)
      await dbDelete('incomes', id)
      dispatch({ type: 'DEL_INCOME', id })
      await markLinked(rec, true)
    } catch (e) {
      showToast(tr('toast.delete.income'), 'error')
      throw e
    }
  }, [showToast, tr])

  const updateIncome = useCallback(async (item) => {
    // Editado por la persona: si era de ejemplo, ya es suyo (utils/sampleData.js).
    item = withoutSampleFlag(item)
    try {
      await dbAdd('incomes', item)
      dispatch({ type: 'UPDATE_INCOME', item })
    } catch (e) {
      showToast(tr('toast.update.income'), 'error')
      throw e
    }
  }, [showToast, tr])

  const addExpense = useCallback(async (data) => {
    const item = { ...data, id: uid(), createdAt: new Date().toISOString() }
    try {
      await dbAdd('expenses', item)
      dispatch({ type: 'ADD_EXPENSE', item })
      requestPersistentStorage()
      return item // A9: el alta rápida lo usa para "Deshacer"
    } catch (e) {
      showToast(tr('toast.save.expense'), 'error')
      throw e
    }
  }, [showToast, tr])

  const delExpense = useCallback(async (id) => {
    try {
      const rec = (await dbGetAll('expenses')).find(r => r.id === id)
      await dbDelete('expenses', id)
      dispatch({ type: 'DEL_EXPENSE', id })
      await markLinked(rec, true)
    } catch (e) {
      showToast(tr('toast.delete.expense'), 'error')
      throw e
    }
  }, [showToast, tr])

  const updateExpense = useCallback(async (item) => {
    // Editado por la persona: si era de ejemplo, ya es suyo (utils/sampleData.js).
    item = withoutSampleFlag(item)
    try {
      await dbAdd('expenses', item)
      dispatch({ type: 'UPDATE_EXPENSE', item })
    } catch (e) {
      showToast(tr('toast.update.expense'), 'error')
      throw e
    }
  }, [showToast, tr])

  const addBudget = useCallback(async (data) => {
    const item = { ...data, id: uid(), createdAt: new Date().toISOString() }
    try {
      await dbAdd('budgets', item)
      dispatch({ type: 'ADD_BUDGET', item })
    } catch (e) {
      showToast(tr('toast.save.budget'), 'error')
      throw e
    }
  }, [showToast, tr])

  const delBudget = useCallback(async (id) => {
    try {
      await dbDelete('budgets', id)
      dispatch({ type: 'DEL_BUDGET', id })
    } catch (e) {
      showToast(tr('toast.delete.budget'), 'error')
      throw e
    }
  }, [showToast, tr])

  const updateBudget = useCallback(async (item) => {
    // Editado por la persona: si era de ejemplo, ya es suyo (utils/sampleData.js).
    item = withoutSampleFlag(item)
    try {
      await dbAdd('budgets', item)
      dispatch({ type: 'UPDATE_BUDGET', item })
    } catch (e) {
      showToast(tr('toast.update.budget'), 'error')
      throw e
    }
  }, [showToast, tr])

  const addDebt = useCallback(async (data) => {
    const item = { ...data, id: uid() }
    try {
      await dbAdd('debts', item)
      dispatch({ type: 'ADD_DEBT', item })
      await syncSources()
    } catch (e) {
      showToast(tr('toast.save.debt'), 'error')
      throw e
    }
  }, [showToast, tr, syncSources])

  const delDebt = useCallback(async (id) => {
    try {
      await dbDelete('debts', id)
      dispatch({ type: 'DEL_DEBT', id })
      await syncSources()
    } catch (e) {
      showToast(tr('toast.delete.debt'), 'error')
      throw e
    }
  }, [showToast, tr, syncSources])

  const updateDebt = useCallback(async (item) => {
    // Editado por la persona: si era de ejemplo, ya es suyo (utils/sampleData.js).
    item = withoutSampleFlag(item)
    try {
      await dbAdd('debts', item)
      dispatch({ type: 'UPDATE_DEBT', item })
      await syncSources()
    } catch (e) {
      showToast(tr('toast.update.debt'), 'error')
      throw e
    }
  }, [showToast, tr, syncSources])

  const addGoal = useCallback(async (data) => {
    const item = { ...data, id: uid() }
    try {
      await dbAdd('goals', item)
      dispatch({ type: 'ADD_GOAL', item })
    } catch (e) {
      showToast(tr('toast.save.goal'), 'error')
      throw e
    }
  }, [showToast, tr])

  const delGoal = useCallback(async (id) => {
    try {
      await dbDelete('goals', id)
      dispatch({ type: 'DEL_GOAL', id })
    } catch (e) {
      showToast(tr('toast.delete.goal'), 'error')
      throw e
    }
  }, [showToast, tr])

  const updateGoal = useCallback(async (item) => {
    // Editado por la persona: si era de ejemplo, ya es suyo (utils/sampleData.js).
    item = withoutSampleFlag(item)
    try {
      await dbAdd('goals', item)
      dispatch({ type: 'UPDATE_GOAL', item })
    } catch (e) {
      showToast(tr('toast.update.goal'), 'error')
      throw e
    }
  }, [showToast, tr])

  const updateSettings = useCallback(async (settings) => {
    try {
      await saveSettings(settings)
      dispatch({ type: 'SAVE_SETTINGS', settings })
      applyTheme(settings.theme)
      document.documentElement.setAttribute('lang', settings.language || 'es')
    } catch (e) {
      showToast(tr('toast.settingsError'), 'error')
    }
  }, [showToast, tr])

  // ── Controles de sync (opt-in) para Ajustes ──────────────────────────────────
  // C-21 / D-05: activar el sync desde cero pide crear una frase de paso; si la
  // nube ya tiene una copia con frase, hay que escribirla. Devuelve
  // { ok:false, need } para que Ajustes muestre el formulario que corresponde.
  const enableSync = useCallback(async ({ passphrase } = {}) => {
    setSyncEnabled(true)
    try {
      const need = await syncRequirement()
      if (need === 'license_key' || ((need === 'new_passphrase' || need === 'passphrase') && !passphrase)) {
        setSyncEnabled(false)
        return { ok: false, need }
      }
      if (need === 'new_passphrase') await setupPassphrase(passphrase)
      else if (need === 'passphrase') await unlockWithPassphrase(passphrase)
      const r = await initialSync(() => rehydrate({ notLocalChange: true }))
      if (r?.blocked) throw new Error(r.blocked)
      // Verificación real: initialSync es resiliente y se traga los fallos de
      // push. Forzamos un push que SÍ propaga el error para no reportar un
      // "activado" falso cuando la nube rechaza la licencia (bug histórico).
      await pushNow()
      setSyncBlocked(null)
      showToast(tr(r?.applied ? 'toast.syncOnApplied' : 'toast.syncOn'), 'ok')
      return { ok: true, applied: !!r?.applied }
    } catch (e) {
      setSyncEnabled(false)
      const msg = String(e?.message || '')
      if (msg === 'wrong_key' || msg === 'passphrase_too_short') return { ok: false, error: msg }
      const invalid = /invalid_license/.test(String(e?.message || ''))
      // (El texto viejo en español además decía "Falta aplicar el fix de sync en
      // Supabase": eso es para el equipo, no para el usuario. Ver CLAUDE.md,
      // sección Supabase, si este error aparece.)
      showToast(tr(invalid ? 'toast.syncInvalidLicense' : 'toast.syncFailed'), 'error')
      return { ok: false }
    }
  }, [rehydrate, showToast, tr])

  const disableSync = useCallback(() => {
    setSyncEnabled(false)
    showToast(tr('toast.syncOff'), 'ok')
  }, [showToast, tr])

  const clearAll = useCallback(async () => {
    try {
      await clearAllData()
      dispatch({ type: 'CLEAR_ALL' })
      // El valor de las propiedades (patrimonio) vive en settings.propertyValues,
      // que clearAllData NO toca. Sin esto, el patrimonio sobrevive al "borrar
      // todo" y aparece precargado en cada licencia. Lo limpiamos aquí para que
      // el borrado deje realmente todo en cero.
      const current = (await getSettings()) || {}
      if (current.propertyValues && Object.keys(current.propertyValues).length) {
        const { propertyValues: _propertyValues, ...rest } = current
        await saveSettings(rest)
        dispatch({ type: 'SAVE_SETTINGS', settings: rest })
      }
      showToast(tr('toast.cleared'), 'ok')
    } catch (e) {
      showToast(tr('toast.clearError'), 'error')
    }
  }, [showToast, tr])

  const loadDemo = useCallback(async () => {
    try {
      await clearAllData()
      const seeds = {
        // Marcados como ejemplo: "Quitar datos de ejemplo" los saca después (C-14).
        ...tagSample(buildSeed()),
        // clearAllData() ya vació subscriptions/importBatches en IndexedDB;
        // sin limpiarlos también acá quedan huérfanos en el estado en memoria
        // hasta el próximo reload.
        subscriptions: [],
        importBatches: [],
      }
      await Promise.all([
        ...seeds.incomes.map(r  => dbAdd('incomes',  r)),
        ...seeds.expenses.map(r => dbAdd('expenses', r)),
        ...seeds.budgets.map(r  => dbAdd('budgets',  r)),
        ...seeds.debts.map(r    => dbAdd('debts',    r)),
        ...seeds.goals.map(r    => dbAdd('goals',    r)),
      ])
      dispatch({ type: 'HYDRATE', payload: seeds })
      showToast(tr('toast.demoLoaded'), 'ok')
    } catch (e) {
      showToast(tr('toast.demoError'), 'error')
    }
  }, [showToast, tr])

  // "Quitar datos de ejemplo" (C-13): borra solo los registros marcados como
  // ejemplo (utils/sampleData.js), de la base y de la vista; lo que cargó la
  // persona queda igual.
  const removeSampleData = useCallback(async () => {
    try {
      const all = {}
      await Promise.all(['incomes', 'expenses', 'budgets', 'debts', 'goals'].map(async (store) => { all[store] = await dbGetAll(store) }))
      const ids = sampleIdsByStore(all)
      await Promise.all(Object.entries(ids).flatMap(([store, list]) => list.map(id => dbDelete(store, id))))
      await rehydrate()
      showToast(tr('toast.sampleRemoved'), 'ok')
    } catch (e) {
      showToast(tr('toast.sampleRemoveError'), 'error')
    }
  }, [showToast, tr, rehydrate])

  // FIX: BOM UTF-8 (\uFEFF) para que Excel Windows muestre acentos correctamente
  const exportCSV = useCallback(async () => {
    try {
      // Encabezados y valores fijos (tipo, categoría canónica, método,
      // recurrencia) en el idioma activo; lo que escribió el usuario va tal cual.
      const lang = langRef.current
      // Apartar no es gasto: los apartados salen con su propio tipo, no como
      // filas "Gasto" de "Otros" (utils/setAside.js).
      const split = splitSetAsides(state.expenses)
      const rows = [
        ['type', 'date', 'description', 'category', 'amount', 'method', 'recurrence', 'notes'].map(c => tr(`csv.col.${c}`)),
        ...state.incomes.map(r  => [tr('csv.type.income'),  r.date, r.source,      catName(r.category, lang), r.amount,  '',                           recurrenceLabel(r.recurrence, lang), r.notes || '']),
        ...split.expenses.map(r => [tr('csv.type.expense'), r.date, r.description, catName(r.category, lang), -r.amount, methodLabel(r.method, lang), recurrenceLabel(r.recurrence, lang), r.notes || '']),
        ...extraCsvRows({ ...state, setAsides: split.setAsides }, tr),
      ]
      const csv  = toCsv(rows)
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }) // FIX: BOM
      // En la app nativa, "listo" solo si el archivo quedó guardado (AND-2).
      const r = await saveBlob(blob, `moyiq-${localDateStr()}.csv`)
      if (r === SAVED) showToast(tr('toast.csvExported'), 'ok')
      else showToast(tr('toast.saveCancelled'), 'info')
      return r
    } catch (e) {
      showToast(tr('toast.csvError'), 'error')
      throw e
    }
  }, [state, showToast, tr])

  const exportData = useCallback(async (opts) => {
    try {
      const passphrase = typeof opts?.passphrase === 'string' ? opts.passphrase : null
      const data = await exportAllData()
      // Agregar metadata al respaldo
      const backup = {
        _meta: {
          version:    '1.5',
          app:        'moyiq',
          createdAt:  new Date().toISOString(),
          recordCount: {
            incomes:       (data.incomes       || []).length,
            expenses:      (data.expenses      || []).length,
            budgets:       (data.budgets       || []).length,
            debts:         (data.debts         || []).length,
            goals:         (data.goals         || []).length,
            importBatches: (data.importBatches || []).length,
            recurring:     (data.recurring     || []).length,
          },
        },
        ...data,
      }
      const blob = passphrase
        ? new Blob([await encryptBackupFile(backup, passphrase)], { type: 'text/plain' })
        : new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      // Devuelve 'saved' | 'cancelled' y lanza si falló: quien llama marca
      // "Último respaldo" solo con 'saved' (AND-2: en la app nativa la
      // descarga <a download> no guardaba nada y la app decía que sí).
      const r = await saveBlob(blob, `moyiq-backup-${localDateStr()}${passphrase ? '.enc.txt' : '.json'}`)
      if (r !== SAVED) showToast(tr('toast.saveCancelled'), 'info')
      else if (data.incomplete?.length) showToast(tr('toast.backupIncomplete'), 'error')
      else showToast(tr('toast.backupCreated'), 'ok')
      return r
    } catch (e) {
      showToast(tr('toast.backupError'), 'error')
      throw e
    }
  }, [showToast, tr])

  const importData = useCallback(async (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = async (e) => {
        try {
          const data = JSON.parse(e.target.result)
          await importAllData(data)
          await reconcileRecurringSources().catch(logRejection('AppContext:600'))
          await rehydrate()
          showToast(tr('toast.imported'), 'ok')
          resolve()
        } catch (err) {
          showToast(tr('toast.importError'), 'error')
          reject(err)
        }
      }
      reader.onerror = () => {
        showToast(tr('toast.readError'), 'error')
        reject(new Error('FileReader error'))
      }
      reader.readAsText(file)
    })
  }, [showToast, tr, rehydrate])

  // ── Subscriptions ─────────────────────────────────────────────
  const addSubscription = useCallback(async (item) => {
    try {
      const newItem = { ...item, id: item.id || uid(), createdAt: item.createdAt || new Date().toISOString() }
      await dbAdd('subscriptions', newItem)
      dispatch({ type: 'ADD_SUB', item: newItem })
      await syncSources()
      return newItem
    } catch (e) { showToast(tr('toast.save.subscription'), 'error') }
  }, [showToast, tr, syncSources])
  const deleteSubscription = useCallback(async (id) => {
    try {
      await dbDelete('subscriptions', id)
      dispatch({ type: 'DEL_SUB', id })
      await syncSources()
    } catch (e) { showToast(tr('toast.delete.subscription'), 'error') }
  }, [showToast, tr, syncSources])
  const updateSubscription = useCallback(async (item) => {
    try {
      await dbAdd('subscriptions', item)
      dispatch({ type: 'UPDATE_SUB', item })
      await syncSources()
    } catch (e) { showToast(tr('toast.update.subscription'), 'error') }
  }, [showToast, tr, syncSources])

  // ── Movimientos fijos ─────────────────────────────────────────
  const saveRule = useCallback(async (rule) => {
    const item = { ...rule, id: rule.id || uid(), createdAt: rule.createdAt || new Date().toISOString() }
    try {
      await dbAdd('recurring', item)
      dispatch({ type: 'UPSERT_RULE', item })
      return item
    } catch (e) { showToast(tr('rec.toast.saveError'), 'error'); throw e }
  }, [showToast, tr])

  // Confirma una o varias ocurrencias ({ rule, date, amount? }). Si alguna es
  // de una deuda, baja el saldo (y si queda saldada, la regla termina).
  const confirmOccurrences = useCallback(async (items) => {
    try {
      const res = await confirmOccurrencesInDb(items)
      await rehydrate()
      if (res.debts.length) await syncSources()
      hapticTap()
      return res
    } catch (e) { showToast(tr('rec.toast.confirmError'), 'error'); throw e }
  }, [rehydrate, syncSources, showToast, tr])

  // "Deshacer" de "Pagado" (decisión 4, 18-dic-2026): borra los registros que
  // creó la confirmación y devuelve las deudas a su saldo anterior. La
  // ocurrencia vuelve a quedar prevista (no se marca omitida: no pasa por
  // markLinked, que es para borrar un registro a mano).
  const undoConfirmations = useCallback(async (res, prevDebts = []) => {
    try {
      for (const r of res?.records || []) await dbDelete(r.source !== undefined && r.description === undefined ? 'incomes' : 'expenses', r.id)
      for (const d of prevDebts || []) if (d?.id) await dbAdd('debts', d)
      await rehydrate()
      if ((prevDebts || []).length) await syncSources()
    } catch { showToast(tr('toast.undoFailed'), 'error') }
  }, [rehydrate, syncSources, showToast, tr])

  const skipOccurrence = useCallback(async (rule, date, skip = true) => {
    const skipped = new Set(rule.skipped || [])
    if (skip) skipped.add(date); else skipped.delete(date)
    return saveRule({ ...rule, skipped: [...skipped].sort() })
  }, [saveRule])

  // "Desde ahora": monto nuevo a partir del mes `ym` (el pasado no cambia).
  const setRuleAmountFrom = useCallback(async (rule, ym, amount) => saveRule(withAmountFrom(rule, ym, amount)), [saveRule])

  // "Se repite": guarda el movimiento y crea su regla, con este registro como
  // la primera ocurrencia confirmada.
  const addWithRule = useCallback(async (kind, data, freq = 'monthly') => {
    const rule = await saveRule(ruleFromRecord(data, { kind, freq, id: uid() }))
    const linked = { ...data, recurringId: rule.id, occurrenceDate: data.date }
    if (kind === 'income') await addIncome(linked)
    else await addExpense(linked)
    return rule
  }, [saveRule, addIncome, addExpense])

  // ── Apartar (F-1, utils/setAside.js) ─────────────────────────────────────
  // Un apartado es un registro de la store `expenses` con kind 'setAside'; a
  // una meta, además suma al Ahorrado con una entrada que lo referencia.
  const goalsRef = useRef(state.goals)
  goalsRef.current = state.goals
  const recordsRef = useRef(state.expenses)
  recordsRef.current = state.expenses
  const addSetAside = useCallback(async ({ amount, date, dest, goalId = null, reserveId = null, description = '', method = '' }) => {
    // Fuera de la carga inicial (utils/setAsideGoal.js).
    const { buildSetAside, goalWithSetAside, setAsideRoom } = await import('../utils/setAsideGoal.js')
    const goal = dest === 'goal' ? (goalsRef.current || []).find(g => g.id === goalId) : null
    if (dest === 'goal' && !goal) return null
    const amt = goal ? setAsideRoom(goal, amount) : amount
    const rec = buildSetAside({ amount: amt, date, dest, goalId, reserveId, description: description || goal?.name || '', method })
    if (!rec) return null
    const item = await addExpense(rec)
    if (goal) {
      const next = goalWithSetAside(goal, { amount: item.amount, date: item.date, method, ref: item.id })
      try { if (next) await updateGoal(next) } catch (e) {
        // Sin la meta al día, el apartado no queda a medias: se quita.
        await delExpense(item.id).catch(logRejection('AppContext:setAsideRollback'))
        throw e
      }
    }
    return item
  }, [addExpense, updateGoal, delExpense])
  // Primero la meta y después el registro (al revés que addSetAside): si la
  // meta no se puede actualizar, el apartado sigue entero; si el registro no
  // se puede borrar, la meta vuelve a como estaba.
  const delSetAside = useCallback(async (id) => {
    const { goalWithoutSetAside } = await import('../utils/setAsideGoal.js')
    const rec = (recordsRef.current || []).find(r => r.id === id)
    const goal = rec?.dest === 'goal' ? (goalsRef.current || []).find(g => g.id === rec.goalId) : null
    const next = goal ? goalWithoutSetAside(goal, rec) : null
    if (next) await updateGoal(next)
    try { await delExpense(id) } catch (e) {
      if (next) await updateGoal(goal).catch(logRejection('AppContext:delSetAsideRollback'))
      throw e
    }
    return rec || null
  }, [delExpense, updateGoal])
  const setAsideSplit = useMemo(() => splitSetAsides(state.expenses), [state.expenses])

  // "Debo" / "Me deben" (D2): la store `debts` guarda los dos; la app ve
  // `debts` = solo lo que debo y `receivables` = lo que me deben, para que
  // ningún consumidor viejo cuente un cobro como deuda (utils/debtDirection.js).
  const debtSplit = useMemo(() => splitDebts(state.debts), [state.debts])

  const value = useMemo(() => ({
    ...state,
    debts: debtSplit.owe, receivables: debtSplit.owed,
    expenses: setAsideSplit.expenses, setAsides: setAsideSplit.setAsides, addSetAside, delSetAside,
    addIncome,  delIncome,  updateIncome,
    addExpense, delExpense,   updateExpense,
    addBudget,  delBudget,  updateBudget,
    addDebt,    delDebt,    updateDebt,
    addGoal,    delGoal,    updateGoal,
      addSubscription, deleteSubscription, updateSubscription,
    saveRule, confirmOccurrences, undoConfirmations, skipOccurrence, setRuleAmountFrom, addWithRule,
    updateSettings,
    clearAll,   loadDemo, removeSampleData,
    exportData, exportCSV,  importData,
    enableSync, disableSync, syncBlocked, setSyncBlocked, syncState, runSync,
    showToast, dismissToast, deleteWithUndo,
    rehydrate,
  }), [
    state, debtSplit, setAsideSplit, addSetAside, delSetAside,
    addIncome, delIncome, updateIncome,
    addExpense, delExpense, updateExpense,
    addBudget, delBudget, updateBudget,
    addDebt, delDebt, updateDebt,
    addGoal, delGoal, updateGoal,
    addSubscription, deleteSubscription, updateSubscription,
    saveRule, confirmOccurrences, undoConfirmations, skipOccurrence, setRuleAmountFrom, addWithRule,
    updateSettings,
    clearAll, loadDemo, removeSampleData,
    exportData, exportCSV, importData,
    enableSync, disableSync, syncBlocked, setSyncBlocked, syncState, runSync,
    showToast, dismissToast, deleteWithUndo,
    rehydrate,
  ])


  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// Para lo que también se monta sin provider (AuthGate en ?admin=crm): null si no hay.
export const useAppOptional = () => useContext(AppContext)

export const useApp = () => {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider')
  return ctx
}
