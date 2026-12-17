// Resumen ("Tu plan de compras hoy") y Planificar › Tus tramos leen la MISMA
// historia y la convierten igual (reglas/readingSource.js, 17-dic-2026). Antes,
// en el demo con la API caída, AAPL salía "en o bajo su media de 200 días" en
// Resumen y +2,9 % sobre ella en Tus tramos: cada uno caía a otra serie de
// ejemplo (demoHistory frente a sampleCandles).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { investApi } from '../../../core/investApi.js'
import { createDemoMarketApi, createHoySampleApi, demoHoyApi } from '../../../demo/demoMarketApi.js'
import { demoInvestHoldings } from '../../../demo/demoInvestBook.js'
import { historySymbol } from '../../../utils/investHoy.js'
import { READING_RANGE, readingApi, readingRows } from './readingSource.js'
import { summarizeRules } from './rules.js'
import { readingOf } from '../oportunidades/signals.js'
import { avgStates } from '../oportunidades/TramosTable.jsx'

const here = dirname(fileURLToPath(import.meta.url))
const read = (p) => readFileSync(join(here, p), 'utf8')

// La API real "caída": todo cae al respaldo de ejemplo, como en el caso del error.
const dead = new Proxy({}, { get: () => async () => null })
const api = createDemoMarketApi({ live: dead, sample: createHoySampleApi() })

describe('una sola fuente para las lecturas de medias', () => {
  it('Resumen, Tus tramos y Mi lista usan el mismo cliente', () => {
    expect(readingApi(true)).toBe(demoHoyApi)
    expect(readingApi(false)).toBe(investApi)
    expect(READING_RANGE).toBe('1y')
    expect(read('../oportunidades/useReadings.js')).toContain('readingApi(demo)')
    expect(read('../oportunidades/useReadings.js')).not.toContain('demoMarketApi :')
    expect(read('../follow/useFollowData.js')).toContain('readingRows(histApi')
    // Resumen: useHoyData pide la misma historia (símbolo de historySymbol, 1y, 1d) a demoHoyApi.
    expect(read('../hoy/Hoy.jsx')).toContain("rows: d.historyOf(historySymbol(h), '1y')")
    expect(read('../hoy/useHoyData.js')).toContain('demoApi = demoHoyApi')
  })

  it('cada media de cada posición del demo dice lo mismo en Resumen y en Tus tramos', async () => {
    const holdings = demoInvestHoldings()
    expect(holdings.some(h => h.t === 'AAPL')).toBe(true)
    for (const h of holdings) {
      const rows = await readingRows(api, h)
      // Resumen: summarizeRules con las filas de useHoyData.
      const resumen = summarizeRules([{ t: h.t, crypto: h.type === 'Crypto', rows }]).rows[0]
      // Tus tramos: useReadings → readingOf → avgStates.
      const reading = readingOf(rows, { crypto: h.type === 'Crypto' })
      const cells = avgStates(reading)
      const fromRules = (resumen.tramos || []).map(x => (x.state === 'none' ? 'none' : x.state === 'today' ? 'hit' : x.rsiBlocked ? 'rsi' : 'wait'))
      expect(fromRules, h.t).toEqual(cells.map(c => c.st))
      // Las distancias también (mismo precio, misma media).
      for (const [i, tr] of (resumen.tramos || []).entries()) if (tr.dist != null) expect(tr.dist).toBeCloseTo(cells[i].dist, 10)
      expect(historySymbol(h)).toBeTruthy()
    }
  })

  it('AAPL: la media de 200 días con el mismo signo en las dos pantallas', async () => {
    const h = demoInvestHoldings().find(x => x.t === 'AAPL')
    const rows = await readingRows(api, h)
    const r200 = readingOf(rows).smas.find(x => x.n === 200)
    const sum = summarizeRules([{ t: 'AAPL', rows }]).rows[0]
    const t200 = sum.tramos.find(x => x.n === 200)
    expect(t200.state === 'today').toBe(r200.hit)
    expect(t200.dist).toBeCloseTo(r200.dist, 10)
  })
})
