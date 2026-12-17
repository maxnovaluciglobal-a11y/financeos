import { describe, it, expect } from 'vitest'
import { readChartLayers, writeChartLayers, LAYERS_KEY, chartLayersStorage, readChartMode, writeChartMode, MODE_KEY } from './investChartLayers.js'

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

describe('indicadores del gráfico de la ficha', () => {
  it('por defecto ninguno (velas, medias y volumen sin agregar nada)', () => {
    expect(readChartLayers(mem())).toEqual({ bb: false, rsi: false, macd: false })
  })
  it('recuerda lo que la persona agregó', () => {
    const s = mem()
    writeChartLayers({ rsi: true, macd: false, bb: true }, s)
    expect(readChartLayers(s)).toEqual({ bb: true, rsi: true, macd: false })
  })
  it('ignora valores rotos o ajenos', () => {
    const s = mem(); s.setItem(LAYERS_KEY, '{"rsi":"yes","x":true}')
    expect(readChartLayers(s)).toEqual({ bb: false, rsi: false, macd: false })
    s.setItem(LAYERS_KEY, 'no-json')
    expect(readChartLayers(s)).toEqual({ bb: false, rsi: false, macd: false })
    expect(readChartLayers(null)).toEqual({ bb: false, rsi: false, macd: false })
  })
})

// B6 (ronda 3): lo elegido en el demo no pasa a la cuenta real.
describe('chartLayersStorage: el demo usa su propia tienda', () => {
  it('demo → sessionStorage; cuenta real → localStorage; lo del demo no aparece en la real', () => {
    const local = mem(), session = mem()
    const prevL = globalThis.localStorage, prevS = globalThis.sessionStorage
    globalThis.localStorage = local; globalThis.sessionStorage = session
    try {
      expect(chartLayersStorage(true)).toBe(session)
      expect(chartLayersStorage(false)).toBe(local)
      writeChartLayers({ rsi: true, macd: true }, chartLayersStorage(true))
      expect(readChartLayers(chartLayersStorage(true))).toEqual({ bb: false, rsi: true, macd: true })
      expect(readChartLayers(chartLayersStorage(false))).toEqual({ bb: false, rsi: false, macd: false })
      expect(local.getItem(LAYERS_KEY)).toBe(null)
    } finally {
      globalThis.localStorage = prevL; globalThis.sessionStorage = prevS
    }
  })
})

// 17-dic-2026: la ficha abre con la línea simple; las velas, solo si la persona las eligió.
describe('tipo de gráfico de la ficha', () => {
  it('por defecto, simple (también sin tienda o con valores ajenos)', () => {
    expect(readChartMode(mem())).toBe('simple')
    expect(readChartMode(null)).toBe('simple')
    const s = mem(); s.setItem(MODE_KEY, 'candles')
    expect(readChartMode(s)).toBe('simple')
  })
  it('recuerda el avanzado y la vuelta al simple', () => {
    const s = mem()
    writeChartMode('advanced', s)
    expect(readChartMode(s)).toBe('advanced')
    writeChartMode('simple', s)
    expect(readChartMode(s)).toBe('simple')
    writeChartMode('raro', s)
    expect(s.getItem(MODE_KEY)).toBe('simple')
  })
  it('la clave es de la cuenta (fos_*) y no lleva ticker', () => {
    expect(MODE_KEY).toMatch(/^fos_invest_/)
  })
})
