// @ts-check
// src/utils/shareIntake.js — "Compartir a moyiq" (P4 del benchmark LatAm, 18-dic-2026;
// decisión 8 de Walter: WhatsApp solo como "compartir" dentro del teléfono, sin
// servidor ni bot).
//
// La persona comparte un texto (un mensaje de WhatsApp, un SMS del banco, una
// nota) y moyiq abre el "+" con ese texto en "Pegar mensaje del banco", ya
// interpretado por utils/smsParser.js. Nada sale del dispositivo: el texto
// viaja en la URL local, se guarda en sessionStorage de la pestaña y se borra
// al leerlo. Igual que el alta por URL (autoEntry.js), nunca se guarda solo:
// la persona revisa y toca Guardar.
//
// Entradas (las dos llegan a la misma ruta):
//   /app/share?title=…&text=…&url=…    share_target del manifest (PWA instalada
//                                      en Android con Chrome, vite.config.js)
//   moyiq://share?text=…               app de Android: MainActivity convierte
//                                      ACTION_SEND text/plain en este enlace y
//                                      native/nativeLinks.js lo lleva a /app/share
//   moyiq://share?image=<content://… | file://… | /ruta>
//                                      app nativa (Fase 3, 3.3): una imagen
//                                      compartida (captura, foto del recibo).
//                                      El "+" la muestra y la persona escribe el
//                                      monto: sin OCR, y moyiq no la guarda (los
//                                      movimientos no tienen adjuntos).
// Sin texto ni imagen (la ruta abierta a mano o un navegador sin share_target)
// abre el "+" vacío.
//
// La PWA no recibe imágenes: share_target con archivos exige POST multipart y
// un service worker que lo atienda; sin SW al mando, el POST llegaría a Vercel
// con la foto o el mensaje (ver el comentario de share_target en vite.config.js).
//
// Lógica pura salvo captureShare(), que recibe location/history/storage.

export const SHARE_PATH = '/app/share'
export const SHARE_PARAMS = ['title', 'text', 'url', 'image']
export const SHARE_KEY = 'fnos_share_pending'            // sessionStorage (la pestaña), no viaja con la cuenta
export const SHARE_TTL_MS = 15 * 60 * 1000               // sobrevive al login, no a una sesión vieja
export const MAX_SHARE_TEXT = 1000                       // un SMS o un mensaje; lo demás no aporta al parser
const MAX_RAW = 4000                                     // antes de cualquier regex

// Texto plano: sin caracteres de control ni de dirección (U+202E invierte el
// texto en pantalla). Los saltos de línea se conservan (el textarea los
// muestra), los espacios repetidos se colapsan.
export function cleanShareText(value, max = MAX_SHARE_TEXT) {
  let s = String(value ?? '').slice(0, MAX_RAW)
  try { s = s.normalize('NFC') } catch { /* normalize no disponible: se sigue con el texto tal cual */ }
  s = s.replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex -- quitar control y bidi es justo el objetivo
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g, ' ')
    .replace(/[ \t\u00A0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  const chars = Array.from(s)                              // no cortar un emoji por la mitad
  return chars.length > max ? chars.slice(0, max).join('').trim() : s
}

export const MAX_IMAGE_REF = 2048

// Referencia a la imagen que pasa la app nativa: content:// (Android), file:///
// o una ruta absoluta (iOS, la copia en el contenedor de la app). Nada de
// http(s), data:, javascript: ni "..": la vista web solo la muestra en un <img>
// con Capacitor.convertFileSrc (components/SharedImage.jsx). Otra cosa: ''.
export function cleanImageRef(value) {
  const s = String(value ?? '').trim()
  if (!s || s.length > MAX_IMAGE_REF) return ''
  // eslint-disable-next-line no-control-regex -- sin espacios, control ni bidi en una ruta
  if (/[\u0000-\u0020\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF"'<>\\`]/.test(s)) return ''
  if (!/^(content:\/\/[\w.-]+\/|file:\/\/\/|\/)/i.test(s)) return ''
  if (/(^|\/)\.\.(\/|$)|%2e%2e/i.test(s)) return ''
  return s
}

/** ¿La URL es la ruta de compartir? */
export function isShareRoute(pathname) {
  return /^\/app\/share\/?$/.test(String(pathname || ''))
}

function params(search) {
  try { return new URLSearchParams(String(search || '').slice(0, 16384)) } catch { return null }
}

// Lo compartido, en un solo texto. WhatsApp y la app de Mensajes mandan el
// mensaje en `text`; algunas apps ponen el asunto en `title` y el enlace en
// `url`. Se une lo que haya, sin repetir (Android suele copiar el enlace
// dentro del texto).
/** @returns {{ text: string, image?: string }} */
export function parseShare(search) {
  const p = params(search)
  if (!p) return { text: '' }
  const parts = []
  for (const k of ['title', 'text', 'url']) {
    const v = cleanShareText(p.get(k))
    if (v && !parts.some(x => x.includes(v))) parts.push(v)
  }
  const image = cleanImageRef(p.get('image'))
  return { text: cleanShareText(parts.join('\n')), ...(image ? { image } : {}) }
}

// La URL de la app sin la ruta de compartir ni sus parámetros (el resto, p. ej.
// ?demo=true, se queda).
export function shareCleanUrl(href) {
  try {
    const u = new URL(href)
    for (const k of SHARE_PARAMS) u.searchParams.delete(k)
    const q = u.searchParams.toString()
    return `/app/${q ? `?${q}` : ''}${u.hash}`
  } catch { return null }
}

export function stashShare(share, storage, now = Date.now()) {
  try { if (share) storage?.setItem(SHARE_KEY, JSON.stringify({ text: share.text || '', ...(share.image ? { image: share.image } : {}), at: now })) } catch { /* modo privado: se pierde lo compartido, nada más */ }
}

// Una sola vez: se borra al leerla. Vieja o rota: null.
/** @returns {null | { text: string, image?: string }} */
export function takeShare(storage, now = Date.now()) {
  let raw = null
  try { raw = storage?.getItem(SHARE_KEY) ?? null; storage?.removeItem(SHARE_KEY) } catch { return null }
  if (!raw) return null
  try {
    const rec = JSON.parse(raw)
    if (!rec || typeof rec !== 'object' || !(now - Number(rec.at) < SHARE_TTL_MS) || Number(rec.at) > now) return null
    // Lo guardado pasa otra vez por el saneado: el almacenamiento no es de fiar.
    const image = cleanImageRef(rec.image)
    return { text: cleanShareText(rec.text), ...(image ? { image } : {}) }
  } catch { return null }
}

// main.jsx, antes del primer render: guarda lo compartido para cuando la app
// esté lista (puede faltar el login) y deja la URL en /app/ para que recargar
// no lo repita ni quede el mensaje en el historial.
/** @param {{ location?: any, history?: any, storage?: any, now?: number }} [opts] */
export function captureShare({ location, history, storage, now = Date.now() } = {}) {
  try {
    if (!location || !isShareRoute(location.pathname)) return null
    const share = parseShare(location.search)
    stashShare(share, storage, now)
    const clean = shareCleanUrl(location.href)
    if (clean) history?.replaceState?.(history.state, '', clean)
    return share
  } catch { return null }
}
