import { describe, it, expect, vi } from 'vitest'
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => new Proxy({}, { get: () => () => Promise.resolve() }),
  SystemBars: { setStyle: () => Promise.resolve() },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT', Default: 'DEFAULT' },
}))
const { barStyleFor, luminance, rgbToHex, parseRgba, compositeOver, colorUnderStatusBar, colorUnderNavBar, browserPlugin } = await import('./bridge.js')

describe('barras del sistema según el fondo', () => {
  it('fondo morado o grafito → texto claro; blanco o lima → texto oscuro', () => {
    expect(barStyleFor('#3C2282')).toBe('DARK')
    expect(barStyleFor('#1C1D21')).toBe('DARK')
    expect(barStyleFor('#FFFFFF')).toBe('LIGHT')
    expect(barStyleFor('#F4F2FA')).toBe('LIGHT')
    expect(barStyleFor('nada')).toBe('DEFAULT')
    expect(luminance('#000000')).toBe(0)
  })
  it('lee colores computados y descarta los transparentes', () => {
    expect(rgbToHex('rgb(60, 34, 130)')).toBe('#3c2282')
    expect(rgbToHex('rgba(0, 0, 0, 0)')).toBeNull()
    expect(rgbToHex('rgba(255, 255, 255, 0.9)')).toBe('#ffffff')
    expect(rgbToHex('transparent')).toBeNull()
    expect(rgbToHex('linear-gradient(75deg, rgb(45, 29, 89), rgb(60, 0, 151))')).toBe('#2d1d59')
  })
})

// Doc y ventana falsos (vitest corre sin DOM): cada "elemento" trae su fondo
// computado; elementsFromPoint devuelve la pila de arriba hacia abajo.
function fakePage({ modal = false, scene = false, theme = '#2D1D59', body = 'rgb(255, 255, 255)' } = {}) {
  const htmlEl = { bg: 'rgba(0, 0, 0, 0)', dataset: scene ? { scene: 'on' } : {} }
  const doc = {
    documentElement: htmlEl,
    body: { bg: body },
    elementsFromPoint: () => [],
    querySelector: (sel) => (sel === '[aria-modal="true"]' && modal ? {} : null),
    querySelectorAll: () => [{ media: '', getAttribute: () => theme }],
  }
  const el = (bg, inModal = false) => ({ bg, closest: (sel) => (inModal && sel === '[aria-modal="true"]' ? {} : null) })
  const win = {
    innerWidth: 400, innerHeight: 900,
    getComputedStyle: (e) => ({ backgroundColor: e.bg, backgroundImage: 'none' }),
    matchMedia: () => ({ matches: true }),
  }
  return { doc, win, el }
}

describe('color de las barras del sistema (revisión Android, 30-nov-2026)', () => {
  it('lee el alfa y mezcla las capas translúcidas (el velo al 50 % no se redondea a negro)', () => {
    expect(parseRgba('rgba(0, 0, 0, 0.5)')).toEqual({ r: 0, g: 0, b: 0, a: 0.5 })
    expect(parseRgba('rgb(1 2 3 / 50%)')).toEqual({ r: 1, g: 2, b: 3, a: 0.5 })
    expect(compositeOver([{ r: 0, g: 0, b: 0, a: 0.5 }], '#ffffff')).toBe('#808080')
    expect(compositeOver([{ r: 0, g: 0, b: 0, a: 0.5 }, { r: 60, g: 34, b: 130, a: 1 }], '#ffffff')).toBe('#1e1141')
    expect(compositeOver([], '#2D1D59')).toBe('#2d1d59')
  })
  it('la barra de navegación usa el fondo de la pantalla, no lo que pasa por debajo', () => {
    const { doc, win, el } = fakePage()
    doc.elementsFromPoint = () => [el('rgb(122, 33, 255)'), el('rgb(244, 242, 250)')]
    expect(colorUnderNavBar(doc, win)).toBe('#ffffff')
  })
  it('con una hoja abierta la barra de navegación toma el fondo de la hoja', () => {
    const { doc, win, el } = fakePage({ modal: true })
    doc.elementsFromPoint = () => [el('rgb(250, 250, 252)', true), el('rgba(0, 0, 0, 0.5)', true), el('rgb(122, 33, 255)')]
    expect(colorUnderNavBar(doc, win)).toBe('#fafafc')
  })
  it('el velo de una hoja oscurece la barra de estado, también con la escena de Inicio', () => {
    const scene = fakePage({ modal: true, scene: true, theme: '#2D1D59' })
    scene.doc.elementsFromPoint = () => [scene.el('rgba(0, 0, 0, 0.5)', true), scene.el('rgb(255, 255, 255)')]
    expect(colorUnderStatusBar(scene.doc, scene.win)).toBe('#170f2d')
    const plain = fakePage({ modal: true })
    plain.doc.elementsFromPoint = () => [plain.el('rgba(0, 0, 0, 0.5)', true), plain.el('rgb(60, 34, 130)')]
    expect(colorUnderStatusBar(plain.doc, plain.win)).toBe('#1e1141')
  })
  it('sin hoja, la escena de Inicio sigue mandando el theme-color', () => {
    const { doc, win } = fakePage({ scene: true, theme: '#2D1D59' })
    expect(colorUnderStatusBar(doc, win)).toBe('#2D1D59')
  })
})

describe('browserPlugin (A-04)', () => {
  it('usa window.Capacitor.Plugins.Browser y no hace nada si el binario no lo trae', () => {
    const Browser = { open() {} }
    expect(browserPlugin({ Capacitor: { isPluginAvailable: () => true, Plugins: { Browser } } })).toBe(Browser)
    expect(browserPlugin({ Capacitor: { isPluginAvailable: () => false, Plugins: { Browser } } })).toBeNull()
    expect(browserPlugin({})).toBeNull()
    expect(typeof browserPlugin({ Capacitor: { isPluginAvailable: () => true } }).open).toBe('function')
  })
})
