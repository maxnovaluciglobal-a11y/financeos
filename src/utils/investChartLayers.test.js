import { describe, it, expect } from 'vitest'
import { readChartLayers, writeChartLayers, LAYERS_KEY } from './investChartLayers.js'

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
