// src/native/ocr.js — leer el texto de una imagen EN EL TELÉFONO (Fase 3, 3.4:
// resumen de la tarjeta por captura o foto).
//
// Contrato con la app nativa (repo privado moyiq-ios-capacitor, plugin local
// MoyiqNative; iOS con Vision, Android con el reconocimiento del dispositivo):
//   MoyiqNative.recognizeText({ path })  imagen compartida (moyiq://share?image=…)
//   MoyiqNative.recognizeText({ data })  imagen elegida en Importar, como data URL
//                                        (FileReader.readAsDataURL; hasta ~15 MB)
//   → { lines: [{ text, confidence, top, left, width, height }], imageWidth, imageHeight }
//   Coordenadas de 0 a 1 desde arriba a la izquierda, en orden de lectura; un
//   renglón del resumen puede llegar en varios fragmentos (se agrupan por
//   solape vertical, statementParser.groupOcrLines). Errores: not_found,
//   unreadable, no_text, INVALID_ARGUMENT, unavailable (Android sin el modelo)
//   y UNIMPLEMENTED (app anterior). La imagen no sale del teléfono.
// En la web, o en una app anterior sin ese método, recognizeAvailable() es
// false y Importar ofrece solo el PDF.
//
// Se llama por el puente de Capacitor (window.Capacitor.nativePromise, lo mismo
// que hace registerPlugin) para no sumar @capacitor/core a la web. Funciones
// que reciben `win` para poder probarlas.
import { isNativeApp } from './platform.js'

export const OCR_PLUGIN = 'MoyiqNative'
export const OCR_METHOD = 'recognizeText'
export const OCR_TIMEOUT_MS = 60_000

/** ¿El binario trae `plugin.method`? Sin la lista de métodos del puente, no. */
export function nativeHasMethod(win, plugin, method) {
  try {
    const cap = win?.Capacitor
    if (!isNativeApp(win) || cap?.isPluginAvailable?.(plugin) !== true) return false
    const headers = cap.PluginHeaders
    if (!Array.isArray(headers)) return false
    const h = headers.find(x => x?.name === plugin)
    return !!h && Array.isArray(h.methods) && h.methods.some(m => m?.name === method)
  } catch { return false }
}

export function recognizeAvailable(win = globalThis) {
  return nativeHasMethod(win, OCR_PLUGIN, OCR_METHOD)
}

function callNative(win, plugin, method, options) {
  const cap = win?.Capacitor
  if (typeof cap?.nativePromise === 'function') return cap.nativePromise(plugin, method, options)
  const fn = cap?.Plugins?.[plugin]?.[method]
  if (typeof fn === 'function') return fn.call(cap.Plugins[plugin], options)
  return Promise.reject(ocrError('UNIMPLEMENTED'))
}

function ocrError(code) {
  return Object.assign(new Error(code), { code })
}

export const OCR_ERROR_CODES = Object.freeze(['UNIMPLEMENTED', 'TIMEOUT', 'not_found', 'unreadable', 'no_text', 'INVALID_ARGUMENT', 'unavailable'])

/** Error del puente → uno de OCR_ERROR_CODES (o 'unknown'). */
export function ocrErrorCode(err) {
  const code = String(err?.code || '')
  if (OCR_ERROR_CODES.includes(code)) return code
  const msg = String(err?.message || err || '')
  if (/not implemented|unimplemented/i.test(code + ' ' + msg)) return 'UNIMPLEMENTED'
  const hit = OCR_ERROR_CODES.find(c => msg === c)
  return hit || 'unknown'
}

function withTimeout(p, ms) {
  let id
  const timer = new Promise((_, rej) => { id = setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })), ms) })
  return Promise.race([p, timer]).finally(() => clearTimeout(id))
}

const unit = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : undefined)

/** Respuesta del plugin → líneas limpias (texto no vacío, coordenadas 0–1). */
export function cleanOcrResult(res) {
  const lines = Array.isArray(res?.lines) ? res.lines : []
  return lines
    .map(l => ({ text: String(l?.text ?? '').slice(0, 500), top: unit(l?.top), left: unit(l?.left), width: unit(l?.width), height: unit(l?.height) }))
    .filter(l => l.text.trim())
    .slice(0, 3000)
}

async function run(win, options) {
  if (!recognizeAvailable(win)) throw ocrError('UNIMPLEMENTED')
  try {
    return cleanOcrResult(await withTimeout(callNative(win, OCR_PLUGIN, OCR_METHOD, options), OCR_TIMEOUT_MS))
  } catch (err) {
    throw ocrError(ocrErrorCode(err))
  }
}

/** Texto de la imagen compartida en `path` (file://, content:// o ruta). */
export function recognizeText(path, win = globalThis) {
  return run(win, { path: String(path) })
}

export const MAX_OCR_BYTES = 15 * 1024 * 1024

function readAsDataUrl(file) {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result || ''))
    r.onerror = () => rej(ocrError('unreadable'))
    r.readAsDataURL(file)
  })
}

/** Texto de una imagen elegida en Importar (File): viaja al plugin como data URL, sin salir del teléfono. */
export async function recognizePickedImage(file, win = globalThis, toDataUrl = readAsDataUrl) {
  if (!recognizeAvailable(win)) throw ocrError('UNIMPLEMENTED')
  if (!file || Number(file.size) > MAX_OCR_BYTES) throw ocrError('INVALID_ARGUMENT')
  return run(win, { data: await toDataUrl(file) })
}
