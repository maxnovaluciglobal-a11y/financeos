// src/demo/demoEmail.js — el correo que la persona escribió en el DemoGate, para
// rellenar el campo de «Crear cuenta» (C-27, 18-dic-2026, decisión de Walter).
//
// Solo local: se guarda en este navegador al pasar el DemoGate y AuthGate lo lee
// para poner el valor inicial del campo. No se manda a ningún lado hasta que la
// persona envía el registro (y el registro manda lo que diga el campo en ese
// momento). Se borra al crear la cuenta o iniciar sesión.
// Clave de dispositivo (core/deviceOwner.js, DEVICE_KEYS): no es de ninguna cuenta.
//
// Límite: localStorage es por origen. El demo de demo.moyiq.app no comparte
// almacenamiento con app.moyiq.app, así que allí el campo no se rellena; sí cuando
// el demo se abre en el mismo origen que el registro (app.moyiq.app/app/?demo=true).
export const DEMO_EMAIL_KEY = 'fnos_demo_email'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function store() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

export function saveDemoEmail(email, s = store()) {
  const clean = String(email || '').trim()
  if (!EMAIL_RE.test(clean)) return
  try { s?.setItem(DEMO_EMAIL_KEY, clean) } catch { /* sin almacenamiento: el campo queda vacío, nada más */ }
}

export function readDemoEmail(s = store()) {
  try {
    const v = String(s?.getItem(DEMO_EMAIL_KEY) || '').trim()
    return EMAIL_RE.test(v) ? v : ''
  } catch { return '' }
}

export function clearDemoEmail(s = store()) {
  try { s?.removeItem(DEMO_EMAIL_KEY) } catch { /* sin almacenamiento */ }
}
