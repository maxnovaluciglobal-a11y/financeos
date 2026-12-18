// src/components/recap/shareImage.js — la imagen de «Mi año en moyiq» para
// compartir (2.5). Se dibuja en un <canvas> en el dispositivo: no pasa por
// ningún servidor. Las líneas llegan ya armadas (utils/yearRecap.js ›
// shareLines): sin «Incluir montos» solo traen porcentajes y conteos.
import { saveBlob, isCancel } from '../../native/saveFile.js'

const W = 1080
const H = 1350
const PAD = 96

function cssVar(name, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return v || fallback
  } catch { return fallback }
}

/** Recorta con «…» para que una etiqueta larga no pise la cifra. */
function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text
  let s = text
  while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1)
  return s + '…'
}

/**
 * @param {{ title: string, lines: Array<{ label: string, value: string }>, footer: string }} p
 * @returns {Promise<Blob>}
 */
export async function drawShareImage({ title, lines, footer }) {
  try { await document.fonts?.ready } catch { /* sin API de fuentes: la del sistema */ }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas_unavailable')
  const brand = cssVar('--color-brand', '#3C2282')
  const font = cssVar('--sans', 'Inter, system-ui, sans-serif')
  ctx.fillStyle = brand
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = '#FFFFFF'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `700 76px ${font}`
  ctx.fillText(fit(ctx, title, W - PAD * 2), PAD, PAD + 80)

  const top = PAD + 200
  const rowH = Math.min(150, (H - top - PAD - 120) / Math.max(1, lines.length))
  lines.forEach((l, i) => {
    const y = top + i * rowH
    ctx.globalAlpha = 0.18
    ctx.fillRect(PAD, y - 6, W - PAD * 2, 2)
    ctx.globalAlpha = 1
    // Una cifra larga («12 semanas seguidas…») se achica hasta dejar lugar a la etiqueta.
    let size = 64
    ctx.font = `700 ${size}px ${font}`
    while (size > 34 && ctx.measureText(l.value).width > (W - PAD * 2) * 0.55) {
      size -= 2
      ctx.font = `700 ${size}px ${font}`
    }
    const vw = ctx.measureText(l.value).width
    ctx.fillText(l.value, W - PAD - vw, y + 80)
    ctx.globalAlpha = 0.85
    ctx.font = `500 38px ${font}`
    ctx.fillText(fit(ctx, l.label, W - PAD * 2 - vw - 32), PAD, y + 72)
    ctx.globalAlpha = 1
  })

  ctx.globalAlpha = 0.8
  ctx.font = `500 34px ${font}`
  ctx.fillText(fit(ctx, footer, W - PAD * 2), PAD, H - PAD)
  ctx.globalAlpha = 1

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('canvas_blob'))), 'image/png')
  })
}

/**
 * Hoja de compartir del sistema si acepta archivos; si no, se guarda la imagen.
 * @returns {Promise<'shared' | 'saved' | 'cancelled'>}
 */
export async function shareImage(blob, filename, title) {
  const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null
  if (file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return 'shared'
    } catch (e) {
      if (e?.name === 'AbortError' || isCancel(e)) return 'cancelled'
      // Otro error: se guarda el archivo.
    }
  }
  const r = await saveBlob(blob, filename)
  return r === 'saved' ? 'saved' : 'cancelled'
}
