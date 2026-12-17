import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'node:fs'
import {
  textScaleForCategory, clampTextScale, applyTextScale, installTextScale,
  TEXT_SIZE_EVENT, MAX_TEXT_SCALE,
} from './textScale.js'

// Sin jsdom en el repo: un <html> mínimo con la API de estilo que se usa.
function fakeDoc() {
  const props = {}
  const style = {
    get fontSize() { return props['font-size'] || '' },
    set fontSize(v) { props['font-size'] = v },
    setProperty: (k, v) => { props[k] = v },
    removeProperty: (k) => { delete props[k] },
    getPropertyValue: (k) => props[k] || '',
  }
  return { documentElement: { style, dataset: {} } }
}
let document = fakeDoc()

const ALL = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'].map(s => `UICTContentSizeCategory${s}`)
  .concat(['M', 'L', 'XL', 'XXL', 'XXXL'].map(s => `UICTContentSizeCategoryAccessibility${s}`))

describe('textScaleForCategory (A-03)', () => {
  it('Grande (el valor por defecto de iOS) es 100 %', () => {
    expect(textScaleForCategory('UICTContentSizeCategoryL')).toBe(1)
  })
  it('crece de a pasos y nunca baja al subir la categoría', () => {
    const s = ALL.map(textScaleForCategory)
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThanOrEqual(s[i - 1])
    expect(textScaleForCategory('UICTContentSizeCategoryXXXL')).toBeGreaterThanOrEqual(1.3)
  })
  it('las categorías de accesibilidad quedan en el tope (135 %)', () => {
    for (const c of ALL.filter(c => c.includes('Accessibility'))) expect(textScaleForCategory(c)).toBe(MAX_TEXT_SCALE)
    expect(MAX_TEXT_SCALE).toBe(1.35)
  })
  it('desconocida, vacía o "unspecified" → 100 %', () => {
    for (const c of [undefined, null, '', 'UICTContentSizeCategoryUnspecified', 'otra']) expect(textScaleForCategory(c)).toBe(1)
  })
  it('clamp: entre 90 % y 135 %, valores inválidos → 1', () => {
    expect(clampTextScale(3)).toBe(1.35)
    expect(clampTextScale(0.5)).toBe(0.9)
    expect(clampTextScale('x')).toBe(1)
    expect(clampTextScale(-1)).toBe(1)
  })
})

describe('applyTextScale', () => {
  beforeEach(() => { document = fakeDoc() })

  it('pone el porcentaje en <html> y --text-scale', () => {
    applyTextScale(document, 1.3)
    const root = document.documentElement
    expect(root.style.fontSize).toBe('130%')
    expect(root.style.getPropertyValue('--text-scale')).toBe('1.3')
    expect(root.dataset.textScale).toBe('1.3')
  })
  it('con 100 % quita el estilo en línea y manda globals.css', () => {
    applyTextScale(document, 1.2)
    applyTextScale(document, 1)
    expect(document.documentElement.style.fontSize).toBe('')
    expect(document.documentElement.dataset.textScale).toBeUndefined()
  })
  it('redondea a un decimal y respeta el tope', () => {
    applyTextScale(document, 1.333)
    expect(document.documentElement.style.fontSize).toBe('133.3%')
    applyTextScale(document, 2)
    expect(document.documentElement.style.fontSize).toBe('135%')
  })
})

describe('installTextScale', () => {
  const makeWin = (category) => {
    const listeners = {}
    const storage = new Map()
    return {
      document,
      __moyiqTextSize: category ? { category } : undefined,
      sessionStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
      addEventListener: (t, fn) => { listeners[t] = fn },
      fire: (t, detail) => listeners[t]?.({ detail }),
      storage,
    }
  }
  beforeEach(() => { document = fakeDoc() })

  it('en la web y en Android (sin categoría nativa) no toca nada', () => {
    const win = makeWin(null)
    expect(installTextScale(win)).toBe(false)
    expect(document.documentElement.style.fontSize).toBe('')
  })
  it('aplica la categoría del arranque y sigue los cambios del sistema', () => {
    const win = makeWin('UICTContentSizeCategoryXXXL')
    expect(installTextScale(win)).toBe(true)
    expect(document.documentElement.style.fontSize).toBe('130%')
    win.fire(TEXT_SIZE_EVENT, { category: 'UICTContentSizeCategoryAccessibilityXL' })
    expect(document.documentElement.style.fontSize).toBe('135%')
    win.fire(TEXT_SIZE_EVENT, { category: 'UICTContentSizeCategoryL' })
    expect(document.documentElement.style.fontSize).toBe('')
  })
  it('tras una recarga gana el último cambio avisado (sessionStorage) sobre la categoría del arranque', () => {
    const win = makeWin('UICTContentSizeCategoryL')
    win.storage.set('moyiq_text_size', 'UICTContentSizeCategoryXL')
    installTextScale(win)
    expect(document.documentElement.style.fontSize).toBe('110%')
  })
})

describe('web: respeta el tamaño del navegador y el zoom', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
  it('globals.css no fija html en px', () => {
    const css = read('../styles/globals.css')
    expect(css).toMatch(/html\s*\{\s*font-size:\s*100%;?\s*\}/)
    expect(css).not.toMatch(/html\s*\{[^}]*font-size:\s*\d+px/)
  })
  it('el viewport no bloquea el pellizco', () => {
    const html = read('../../index.html')
    const vp = /<meta name="viewport" content="([^"]+)"/.exec(html)?.[1] || ''
    expect(vp).toContain('width=device-width')
    expect(vp).not.toMatch(/user-scalable\s*=\s*(no|0)/)
    expect(vp).not.toMatch(/maximum-scale\s*=\s*1(\.0)?\b/)
  })
})
