// @ts-check
// src/core/db/index.js — wiring de IndexedDB. Los pasos de esquema versionados
// viven en ./migrations.js (ver ahí antes de tocar DB_VERSION).

import { openDB } from 'idb'
import { DB_VERSION, runMigrations, PRE_RECURRING_SNAPSHOT_ID } from './migrations.js'
import { currentMonth, localDateStr } from '../../utils/index.js'
import { reconcileRules } from '../../utils/recurringSources.js'
import { planConfirmations } from '../../utils/recurringConfirm.js'
import { stripDeviceOnlySettings, mergeIncomingSettings } from '../../utils/money.js'
import { regionDefaults } from '../../i18n/region.js'
import { readSignupHint } from '../../utils/signupHint.js'
import { unifyCategoryPayload } from '../../utils/categoryAliases.js'
import { convertLegacyColorPayload } from '../../utils/legacyColors.js'
import { dbNameForActiveAccount } from '../deviceOwner.js'
import { logClientError } from '../../utils/errorLog.js'

// Una base por cuenta (core/deviceOwner.js): 'financeos' para la cuenta que ya
// la usaba, 'financeos__<uid>' para cualquier otra. Se resuelve en cada
// apertura, nunca queda fija en el módulo.
const dbName = () => dbNameForActiveAccount()

// Stores con datos del usuario que viajan en el respaldo JSON y en el sync
// cifrado. 'security' (PIN) y 'backups' (copias locales) quedan fuera a propósito.
export const DATA_STORES = ['incomes', 'expenses', 'budgets', 'debts', 'goals', 'subscriptions', 'importBatches', 'recurring']
let _db = null
let _useLocalStorage = false

// ─── localStorage fallback ────────────────────────────────────────────────────
function lsGet(store)       { try { return JSON.parse(localStorage.getItem(`fos_${store}`) || '[]') } catch { return [] } }
function lsSet(store, data) { try { localStorage.setItem(`fos_${store}`, JSON.stringify(data)) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }
function lsPut(store, item) { const a = lsGet(store).filter(r => r.id !== item.id); lsSet(store, [...a, item]) }
function lsDel(store, id)   { lsSet(store, lsGet(store).filter(r => r.id !== id)) }
function lsClear(store)     { try { localStorage.removeItem(`fos_${store}`) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }

// ─── getDB ────────────────────────────────────────────────────────────────────
// Error que NO cae a localStorage: ya hay datos del usuario en IndexedDB pero
// no se pudo abrir la base (p. ej. un upgrade que abortó). Caer al fallback
// en ese caso mostraba la app VACÍA y lo nuevo quedaba en fos_* sin mezclarse
// nunca con lo real. AppContext lo convierte en una pantalla de error con
// "Reintentar" (components/DbErrorScreen.jsx).
export class DbOpenError extends Error {
  constructor(cause) { super(cause?.message || 'db_open_failed'); this.name = 'DbOpenError'; this.cause = cause }
}

function openFinanceDB(opts) {
  return openDB(dbName(), DB_VERSION, {
    upgrade(db, oldVersion, newVersion, transaction) {
      runMigrations(db, oldVersion, newVersion, transaction, opts)
    },
    blocked()    { _db?.close(); _db = null },
    blocking()   { _db?.close(); _db = null },
    terminated() { _db = null },
  })
}

// ¿Ya existe la base de la cuenta activa con datos (versión >= 1)? Sin
// indexedDB.databases() (navegadores viejos) no se puede saber sin crearla:
// se asume que no, y se conserva el comportamiento anterior (fallback).
export async function existingDatabase() {
  try {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false
    const list = await indexedDB.databases()
    const name = dbName()
    return list.some(d => d?.name === name && Number(d.version) >= 1)
  } catch { return false }
}

let _opening = null
export async function getDB() {
  if (_useLocalStorage) return null
  // Defensa extra: si cambió la cuenta activa sin recargar, nunca se sigue
  // usando la base de la anterior.
  if (_db && _db.name !== dbName()) { _db.close(); _db = null }
  if (_db) return _db
  if (_opening) return _opening
  _opening = (async () => {
    let err
    try {
      _db = await openFinanceDB({})
      queueMicrotask(() => { pruneSnapshots() })
      return _db
    } catch (e1) {
      err = e1
      // Reintento único sin la foto previa a fijos (migración v4): si lo que
      // abortó el upgrade fue la foto (cuota llena), la base igual llega a v4.
      try {
        _db = await openFinanceDB({ skipSnapshot: true })
        console.warn('[moyiq] upgrade completado sin la foto previa:', e1?.name || e1)
        try { localStorage.setItem('fos_snapshot_skipped', new Date().toISOString()) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
        return _db
      } catch (e2) { err = e2 }
    }
    if (await existingDatabase()) {
      console.error('[moyiq] no se pudo abrir la base existente:', err)
      throw new DbOpenError(err)
    }
    console.warn('IndexedDB no disponible → localStorage fallback:', err?.message)
    _useLocalStorage = true
    return null
  })()
  try { return await _opening } finally { _opening = null }
}

export const isUsingFallback = () => _useLocalStorage

// Cierra la conexión abierta (la próxima getDB() abre la base de la cuenta
// activa). Para tests y para quien necesite soltar la base antes de recargar.
export function closeDB() { _db?.close(); _db = null }

// ─── CRUD genérico ────────────────────────────────────────────────────────────
export async function dbGetAll(store) {
  const db = await getDB()
  if (!db) return lsGet(store)
  return db.getAll(store)
}

export async function dbAdd(store, item) {
  const db = await getDB()
  if (!db) { lsPut(store, item); return item }
  await db.put(store, item)
  return item
}

export async function dbDelete(store, id) {
  const db = await getDB()
  if (!db) { lsDel(store, id); return }
  await db.delete(store, id)
}

// ─── Settings ─────────────────────────────────────────────────────────────────
const SETTINGS_KEY = 'main'
export const DEFAULT_SETTINGS = {
  currency: 'CLP',
  language: 'es',
  theme: 'system', // N4: las cuentas nuevas siguen al sistema (config.defaults.theme)
  activeMonth: currentMonth(),
  country: 'CL',
}

// Ajustes de un dispositivo que todavía no guardó nada: idioma, país y moneda
// salen del navegador (i18n/region.js) para que AuthGate, LicenseGate y el
// primer paso del onboarding ya se vean en el idioma del usuario. Con ajustes
// guardados esto no participa: lo guardado manda siempre.
// 0.1 (18-dic-2026): lo que trae el enlace del demo («Empezar», ?lang=&cur=&country=,
// utils/signupHint.js) va por encima del navegador.
export function firstRunSettings(locales, hint = readSignupHint()) {
  return { ...DEFAULT_SETTINGS, ...regionDefaults(locales), ...(hint || {}) }
}

export async function getSettings() {
  const db = await getDB()
  let saved = null
  if (!db) { try { saved = JSON.parse(localStorage.getItem('fos_settings')) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }
  else      { saved = await db.get('settings', SETTINGS_KEY) }
  if (!saved) return firstRunSettings()
  // Un registro viejo sin `theme` siempre se vio en claro: sigue en claro.
  // 'system' es solo para quien todavía no guardó nada.
  return { ...DEFAULT_SETTINGS, theme: 'light', ...saved }
}

export async function saveSettings(settings) {
  const db = await getDB()
  if (!db) { try { localStorage.setItem('fos_settings', JSON.stringify(settings)) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } }
  else     { await db.put('settings', settings, SETTINGS_KEY) }
  return settings
}

// ─── clearAllData ─────────────────────────────────────────────────────────────
export async function clearAllData() {
  // 'backups' también: "borrar todos los datos" no puede dejar una copia
  // completa escondida en el dispositivo.
  const stores = [...DATA_STORES, 'backups']
  // La copia previa al sync de versiones anteriores vivía en claro en
  // localStorage (V-ENG-FN2): también se borra.
  try { localStorage.removeItem(LEGACY_PRESYNC_KEY) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ }
  const db = await getDB()
  if (!db) { stores.forEach(lsClear); return }
  const tx = db.transaction(stores, 'readwrite')
  await Promise.all(stores.map(s => tx.objectStore(s).clear()))
  await tx.done
}

// ─── Security (T14 · bloqueo) ─────────────────────────────────────────────────
// Store 'security' (migración v3): hash del PIN, credencial WebAuthn e
// intentos fallidos. Fuera de exportAllData/importAllData a propósito — ver
// el comentario del paso 3 en migrations.js.
const LS_SECURITY = 'fos_security'
function lsSecurity() { try { return JSON.parse(localStorage.getItem(LS_SECURITY) || '{}') || {} } catch { return {} } }

export async function securityGet(key) {
  const db = await getDB()
  if (!db) return lsSecurity()[key] ?? null
  return (await db.get('security', key)) ?? null
}

export async function securityPut(key, value) {
  const db = await getDB()
  if (!db) { try { localStorage.setItem(LS_SECURITY, JSON.stringify({ ...lsSecurity(), [key]: value })) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } ; return value }
  await db.put('security', value, key)
  return value
}

export async function securityDelete(key) {
  const db = await getDB()
  if (!db) { const all = lsSecurity(); delete all[key]; try { localStorage.setItem(LS_SECURITY, JSON.stringify(all)) } catch { /* almacenamiento o API del navegador no disponible: se sigue sin ello */ } ; return }
  await db.delete('security', key)
}

// ─── wipeLocalDevice ──────────────────────────────────────────────────────────
// Borrado TOTAL de lo que moyiq guarda en este dispositivo: todas las stores
// (incluidas 'settings' y 'security', que clearAllData() NO toca), las claves
// locales `fos_*` (fallback de localStorage, historial del IQ Score, última
// importación…) y la copia previa al sync (`fnos_presync_backup`, que es un
// respaldo completo en claro). Además apaga el sync: si quedara encendido, la
// próxima carga bajaría todo de la nube y "olvidé mi PIN" sería una forma de
// saltarse el bloqueo. La licencia (`fnos_license_v2`, `fnos_starter_ack`) se
// conserva: es de la cuenta, no son datos financieros, y para volver a
// entrar igual hace falta iniciar sesión (el flujo de AppLock cierra sesión).
//
// Lo usa solo el camino "Olvidé mi PIN" de AppLock. "Borrar todos los datos"
// de Ajustes sigue usando clearAllData(): ahí el usuario ya desbloqueó y
// quiere vaciar movimientos, no resetear el dispositivo.
export async function wipeLocalDevice() {
  const db = await getDB()
  if (db) {
    const names = [...db.objectStoreNames]
    if (names.length) {
      const tx = db.transaction(names, 'readwrite')
      await Promise.all(names.map(s => tx.objectStore(s).clear()))
      await tx.done
    }
  }
  try {
    const keys = []
    for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i))
    for (const k of keys) {
      if (k && (k.startsWith('fos_') || k === 'fnos_presync_backup' || k === 'fnos_sync_meta' || k === 'fnos_error_log')) {
        localStorage.removeItem(k)
      }
    }
    localStorage.setItem('fnos_sync_on', '0')
  } catch { /* sin acceso a localStorage: no hay claves que limpiar */ }
}

// ─── Export / Import ──────────────────────────────────────────────────────────
// ING-5: 'importBatches' y 'recurring' pueden no existir en una base vieja
// (NotFoundError): se omiten y quien importa conserva lo suyo. Una lectura que
// FALLA por otra causa también se omite (como lista vacía borraría las reglas
// del otro dispositivo), queda en el registro de errores y el payload lo
// declara en `incomplete` para que la UI avise.
export async function readOptionalStore(store, read = dbGetAll, log = logClientError) {
  try {
    return { ok: true, items: await read(store) }
  } catch (e) {
    const missing = e?.name === 'NotFoundError'
    if (!missing) log({ type: 'export', message: `${store}: ${e?.name || e?.message || String(e)}` })
    return { ok: false, missing }
  }
}

export async function exportAllData() {
  const [incomes, expenses, budgets, debts, goals, subscriptions, settings] = await Promise.all([
    dbGetAll('incomes'), dbGetAll('expenses'), dbGetAll('budgets'),
    dbGetAll('debts'),   dbGetAll('goals'),   dbGetAll('subscriptions'), getSettings(),
  ])
  const optional = {}
  const incomplete = []
  for (const store of ['importBatches', 'recurring']) {
    const r = await readOptionalStore(store)
    if (r.ok) optional[store] = r.items
    else if (!r.missing) incomplete.push(store)
  }
  // settings sin los ajustes de dispositivo (hideAmounts): este payload es el
  // mismo del respaldo JSON y del sync cifrado, ver utils/money.js.
  return { incomes, expenses, budgets, debts, goals, subscriptions, ...optional,
           settings: stripDeviceOnlySettings(settings),
           ...(incomplete.length ? { incomplete } : {}),
           exportedAt: new Date().toISOString(), version: '1.2' }
}

export async function importAllData(input) {
  if (!input || typeof input !== 'object') throw new Error('Formato inválido')
  // Un respaldo o blob anterior a la unificación de categorías (migración v5)
  // puede traer "Entretenimiento": se mapea a la canónica al entrar, igual
  // que la migración (presupuestos duplicados se fusionan sumando límites).
  // Y metas con el color de la marca anterior (Navy, Latón…) pasan a su
  // equivalente nuevo (utils/legacyColors.js): respaldo JSON y sync entran acá.
  const data = convertLegacyColorPayload(unifyCategoryPayload(input))
  // Un respaldo (o un blob del sync) de una versión anterior no trae
  // 'recurring': en ese caso las reglas locales se conservan en vez de
  // vaciarse — si no, sincronizar con un dispositivo sin actualizar borraría
  // los fijos creados a mano. Las de Suscripciones/Deudas se vuelven a
  // alinear solas (reconcileRecurringSources).
  const stores = DATA_STORES.filter(s => (s !== 'recurring' && s !== 'importBatches') || Array.isArray(data[s]))
  const db = await getDB()
  if (!db) {
    stores.forEach(lsClear)
    for (const store of stores) if (Array.isArray(data[store])) lsSet(store, data[store])
  } else {
    // Clear + repoblado en UNA sola transacción que abarca todas las stores: si algo
    // falla a mitad de camino (item malformado, cuota llena, pestaña cerrada),
    // IndexedDB aborta TODA la transacción y los datos reales quedan intactos.
    // Antes cada store tenía su propia transacción separada, así que una falla
    // a mitad de camino dejaba los datos reales ya borrados y solo parte de las
    // stores repuestas — sin rollback.
    const tx = db.transaction(stores, 'readwrite')
    await Promise.all(stores.map(s => tx.objectStore(s).clear()))
    for (const store of stores) {
      if (!Array.isArray(data[store])) continue
      for (const item of data[store]) await tx.objectStore(store).put(item)
    }
    await tx.done
  }
  if (data.settings) await saveSettings(mergeIncomingSettings(data.settings, await getSettings()))
}

// ─── Movimientos fijos ────────────────────────────────────────────────────────
// Unificación (decisión de Walter, 08-oct-2026): cada suscripción y cada deuda
// con cuota tiene su regla en 'recurring'. Corre al hidratar y después de cada
// cambio de suscripción/deuda. Lee y escribe en UNA transacción: si algo falla,
// no queda nada a medias, y la próxima pasada reintenta. Idempotente (ver
// utils/recurringSources.test.js): sin cambios de origen, no escribe nada.
// La foto previa de los datos la deja la migración v4 (migrations.js).
export async function reconcileRecurringSources({ today = localDateStr(), now = new Date().toISOString() } = {}) {
  const db = await getDB()
  if (!db) {
    const upserts = reconcileRules(lsGet('recurring'), lsGet('subscriptions'), lsGet('debts'), { today, now })
    upserts.forEach(r => lsPut('recurring', r))
    return upserts
  }
  const tx = db.transaction(['recurring', 'subscriptions', 'debts'], 'readwrite')
  const [rules, subs, debts] = await Promise.all([
    tx.objectStore('recurring').getAll(), tx.objectStore('subscriptions').getAll(), tx.objectStore('debts').getAll(),
  ])
  const upserts = reconcileRules(rules, subs, debts, { today, now })
  for (const r of upserts) await tx.objectStore('recurring').put(r)
  await tx.done
  return upserts
}

// Confirma ocurrencias (una o "Confirmar todos") en UNA transacción. Cada ítem:
// { rule, date, amount? }. Idempotente: si ya existe un registro de esa
// ocurrencia (mismo id determinista, o cualquiera con ese recurringId +
// occurrenceDate) no se crea otro ni se vuelve a bajar el saldo de la deuda.
// Para reglas de deuda reusa la lógica de "Registrar pago": crea el gasto Y
// baja el saldo (utils/debtPayment.js). Devuelve { records, debts } creados.
export async function confirmOccurrencesInDb(items, { today = localDateStr(), now = new Date().toISOString() } = {}) {
  const list = (items || []).filter(it => it && it.rule && it.date)
  if (!list.length) return { records: [], debts: [] }
  const db = await getDB()
  const outRecords = [], outDebts = []

  const plan = (existing, debtsById) => planConfirmations(list, existing, debtsById, { today, now })

  if (!db) {
    const existing = [...lsGet('incomes'), ...lsGet('expenses')]
    const debtsById = new Map(lsGet('debts').map(d => [d.id, d]))
    for (const w of plan(existing, debtsById)) {
      lsPut(w.store, w.record); outRecords.push(w.record)
      if (w.debt) { lsPut('debts', w.debt); outDebts.push(w.debt) }
    }
    return { records: outRecords, debts: outDebts }
  }

  const tx = db.transaction(['incomes', 'expenses', 'debts'], 'readwrite')
  const [inc, exp, debts] = await Promise.all([
    tx.objectStore('incomes').getAll(), tx.objectStore('expenses').getAll(), tx.objectStore('debts').getAll(),
  ])
  const debtsById = new Map(debts.map(d => [d.id, d]))
  for (const w of plan([...inc, ...exp], debtsById)) {
    await tx.objectStore(w.store).put(w.record); outRecords.push(w.record)
    if (w.debt) { await tx.objectStore('debts').put(w.debt); outDebts.push(w.debt) }
  }
  await tx.done
  return { records: outRecords, debts: outDebts }
}

// ─── Copias locales de seguridad ('backups') ─────────────────────────────────
// Copia previa al sync (G1-N4 / V-ENG-FN2): antes de aplicar datos de otro
// dispositivo se guarda la foto local acá (una sola, se reemplaza en cada
// sync), así "Borrar todos los datos" la limpia y Ajustes la puede restaurar.
// Antes vivía en localStorage['fnos_presync_backup'] y nadie la leía.
export const PRE_SYNC_SNAPSHOT_ID = 'pre-sync'
export const LEGACY_PRESYNC_KEY = 'fnos_presync_backup'

// Lanza si no se puede guardar: quien sincroniza no aplica lo remoto sin copia.
export async function savePreSyncSnapshot(data) {
  const record = { id: PRE_SYNC_SNAPSHOT_ID, reason: 'pre-sync', createdAt: new Date().toISOString(), data }
  const db = await getDB()
  if (db) await db.put('backups', record)
  else localStorage.setItem('fos_backups', JSON.stringify([...lsGet('backups').filter(b => b?.id !== PRE_SYNC_SNAPSHOT_ID), record]))
  return record
}

// Solo metadatos (sin los datos) para mostrar en Ajustes.
export async function listSnapshots() {
  try {
    const all = await dbGetAll('backups')
    return (all || []).map(({ id, reason, createdAt, fromVersion, data }) => ({
      id, reason, createdAt, fromVersion,
      counts: Object.fromEntries(Object.entries(data || {}).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])),
    }))
  } catch { return [] }
}

// ING-13: retención de las fotos previas a migraciones. Cada foto es una copia
// completa de los datos: se conservan solo las `keep` más recientes. La copia
// previa al sync no cuenta ni se poda: es única y se reemplaza sola; si contara,
// siempre sería la más nueva y desplazaría a la foto de la migración v4.
export function snapshotIdsToPrune(list, keep = 2) {
  const sorted = [...(list || [])].filter(s => s?.id && s.id !== PRE_SYNC_SNAPSHOT_ID).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  return sorted.slice(keep).map(s => s.id)
}

export async function pruneSnapshots(keep = 2) {
  try {
    const db = await getDB()
    if (!db) return []
    const ids = snapshotIdsToPrune(await db.getAll('backups'), keep)
    for (const id of ids) await db.delete('backups', id)
    return ids
  } catch (e) {
    logClientError({ type: 'snapshots', message: e?.name || e?.message || String(e) })
    return []
  }
}

// Vuelve los datos al estado de la foto (por defecto, la previa a los fijos).
// Sin reglas en la foto se vacían: las de Suscripciones/Deudas se regeneran solas.
export async function restoreSnapshot(id = PRE_RECURRING_SNAPSHOT_ID) {
  const db = await getDB()
  const snap = db ? await db.get('backups', id) : lsGet('backups').find(b => b.id === id)
  if (!snap?.data) throw new Error('snapshot_not_found')
  const { settings, ...rest } = snap.data
  // Una foto sin 'recurring' (la de v4, previa a los fijos) vacía las reglas;
  // una que sí las trae (v5 en adelante) las restaura.
  await importAllData({ recurring: [], ...rest, ...(settings ? { settings } : {}) })
  return snap
}
