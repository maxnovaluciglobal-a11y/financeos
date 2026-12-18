// src/utils/statementIntake.js — "Leer movimientos de esta imagen" (Fase 3,
// 3.4): la imagen compartida a moyiq (components/SharedImage.jsx) pasa a
// Importar, que la lee en el teléfono y abre la revisión. Solo viaja la ruta
// local (ya saneada por cleanImageRef), en memoria: no se guarda en ningún lado.
import { cleanImageRef } from './shareIntake.js'

export const STATEMENT_IMAGE_EVENT = 'fos:statement-image'
let pending = null

export function requestStatementImage(ref, win = typeof window !== 'undefined' ? window : null) {
  const clean = cleanImageRef(ref)
  if (!clean) return false
  pending = clean
  try { win?.dispatchEvent(new CustomEvent(STATEMENT_IMAGE_EVENT)) } catch { /* sin ventana: queda pendiente para cuando Importar se monte */ }
  return true
}

/** Una sola vez: se borra al leerla. */
export function takeStatementImage() {
  const ref = pending
  pending = null
  return ref
}
