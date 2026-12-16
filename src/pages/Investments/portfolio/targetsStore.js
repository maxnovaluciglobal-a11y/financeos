// src/pages/Investments/portfolio/targetsStore.js — Objetivos de peso
// compartidos por Portafolio, Planificar ("Según tus objetivos") y la copia
// JSON.
// En memoria mientras la app está abierta y, desde el 16-dic-2026 (fase 3),
// guardados en la cuenta (metadatos, core/investData.js: invest_targets), así
// ya no se pierden al cerrar la app. Nunca en el dispositivo: llevan tickers.
//  · hydrateTargets: lo que trae la cuenta al cargar (usePortfolioBook). Si la
//    persona ya los cambió en esta visita, manda lo suyo.
//  · setTargetsValue: un cambio de la persona (o la copia restaurada). Se
//    guarda en la cuenta con una pausa corta (el control deslizante cambia
//    muchas veces por segundo) si hay con qué guardar (setTargetsSaver). En el
//    demo no hay: quedan solo en memoria.
//  · targetsLoaded / targetsLoadFailed: el resultado de leerlos de la cuenta.
//    Solo se guarda después de haberlos leído bien al menos una vez: si la
//    lectura falla, el primer cambio pisaría lo guardado con los pesos
//    actuales. Mientras tanto, Objetivos muestra el error con "Reintentar".
//  · resetTargetsLocal: vacía la memoria sin escribir (cambio de cuenta,
//    "Eliminar mis datos", que ya los borra en el servidor).
// Cambiar de cuenta recarga la página (core/deviceOwner.js), así que no pasan
// de una cuenta a otra.
import { useCallback, useSyncExternalStore } from 'react'

export const TARGETS_SAVE_DELAY = 800

let current = null
let touched = false
let saver = null
let timer = null
let pending // undefined = nada por guardar
let status = 'idle' // 'idle' | 'saving' | 'saved' | 'error'
let lastError = null
let load = 'idle' // 'idle' | 'ready' | 'error' (lectura desde la cuenta)
let unsaved = false // cambios hechos sin con qué guardar (antes de leer bien)
let snap = { status, error: null, load }
const subs = new Set()
const emit = () => { for (const fn of subs) fn() }
function setStatus(next, error = null) {
  status = next
  lastError = error
  snap = { status, error: lastError, load }
  emit()
}

const clean = (tg) => (tg && typeof tg === 'object' && !Array.isArray(tg) && Object.keys(tg).length ? { ...tg } : null)

export const getTargets = () => current

// Un cambio de la persona: se muestra al instante y se guarda en la cuenta.
export function setTargetsValue(tg) {
  current = clean(tg)
  touched = true
  emit()
  if (saver) schedule(current)
  else unsaved = true
}

// Lo guardado en la cuenta, al cargar. No pisa un cambio hecho en esta visita.
export function hydrateTargets(tg) {
  if (touched) return
  current = clean(tg)
  emit()
}

export function resetTargetsLocal() {
  clearTimeout(timer)
  timer = null
  pending = undefined
  current = null
  touched = false
  unsaved = false
  setStatus('idle')
}

// fn(targets) → Promise<{ ok, error? }> (investData.setTargets). null lo apaga.
export function setTargetsSaver(fn) { saver = typeof fn === 'function' ? fn : null }

// Se leyeron bien de la cuenta: se muestran y, desde ahora, los cambios se
// guardan. Lo que la persona cambió antes (p. ej. restaurar la copia mientras
// la lectura fallaba) se guarda ahora.
export function targetsLoaded(tg, fn) {
  hydrateTargets(tg)
  setTargetsSaver(fn)
  load = 'ready'
  setStatus(status, lastError)
  if (saver && unsaved) { unsaved = false; schedule(current) }
}

// No se pudieron leer. Si ya se habían leído bien antes en esta visita, se
// sigue guardando como siempre; si no, nada se guarda hasta leerlos.
export function targetsLoadFailed() {
  if (load === 'ready') return
  load = 'error'
  setStatus(status, lastError)
}

export const getTargetsLoad = () => load

// Restaurar la copia JSON: lo pone y lo guarda ya, para poder avisar si falla.
// → { ok, error? }; error 'not_loaded' si todavía no se pudieron leer de la cuenta.
export async function restoreTargets(tg) {
  setTargetsValue(tg)
  if (!saver) return load === 'error' ? { ok: false, error: 'not_loaded' } : { ok: true }
  return flushTargets()
}

function schedule(value) {
  pending = value
  clearTimeout(timer)
  timer = setTimeout(flushTargets, TARGETS_SAVE_DELAY)
}

// Guarda ya lo pendiente (al salir de la página o en pruebas).
export async function flushTargets() {
  clearTimeout(timer)
  timer = null
  if (pending === undefined || !saver) return { ok: true }
  const value = pending
  pending = undefined
  setStatus('saving')
  let r
  try { r = await saver(value) } catch { r = { ok: false, error: 'network' } }
  // Si mientras tanto hubo otro cambio, su guardado decide el estado final.
  if (pending !== undefined) return r || { ok: false }
  if (r?.ok) setStatus('saved')
  else setStatus('error', r?.error || 'save_failed')
  return r || { ok: false }
}

// Reintento tras un error: vuelve a guardar lo que se ve.
export function retryTargetsSave() {
  if (!saver) return Promise.resolve({ ok: false })
  pending = current
  return flushTargets()
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const flushIfPending = () => { if (pending !== undefined) flushTargets() }
  window.addEventListener('pagehide', flushIfPending)
  // iOS (app instalada) puede cerrar la app sin pagehide: se guarda al pasar a segundo plano.
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushIfPending() })
  }
}

function subscribe(fn) { subs.add(fn); return () => subs.delete(fn) }

export function useTargets() {
  const tg = useSyncExternalStore(subscribe, getTargets, () => null)
  const set = useCallback((v) => setTargetsValue(v), [])
  return [tg, set]
}

const getSnap = () => snap
// Estado del guardado en la cuenta: { status, error }.
export function useTargetsSave() {
  return useSyncExternalStore(subscribe, getSnap, getSnap)
}

// Solo para pruebas.
export function __resetTargets() {
  clearTimeout(timer)
  timer = null
  pending = undefined
  current = null
  touched = false
  saver = null
  status = 'idle'
  lastError = null
  load = 'idle'
  unsaved = false
  snap = { status, error: null, load }
  subs.clear()
}
