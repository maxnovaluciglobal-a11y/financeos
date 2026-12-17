// F-11 (decisión de Walter, 18-dic-2026): Panorama es un índice: la lectura del
// mes + 4 tarjetas (Señales, Patrimonio, Cierre del mes, Reportes) y la de
// Inversiones. Sin la fila del IQ, sin "Señales activas" y sin "Proyección"
// aparte; un solo nombre: "Cierre del mes".
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { es, en, pt, de } from '../../i18n/withSections.js'
import { PANORAMA_PAGES } from '../../components/layout/navConfig.js'

const src = readFileSync(new URL('./index.jsx', import.meta.url), 'utf8')

describe('Panorama como índice (F-11)', () => {
  it('lectura + tarjetas, nada más', () => {
    expect(src).toContain('<MonthReadingLong')
    expect(src).toContain('<AnalysisGrid')
    for (const gone of ['<ScoreCard', '<ProjectionCard', "t('dash.signals.title')", '<CategoryDonut']) expect(src, gone).not.toContain(gone)
  })
  it('las 4 tarjetas del índice, más Inversiones con el módulo encendido', () => {
    expect(PANORAMA_PAGES).toEqual(['coach', 'networth', 'cashflow', 'reports'])
    const grid = readFileSync(new URL('./AnalysisGrid.jsx', import.meta.url), 'utf8')
    expect(grid).toContain("[...PANORAMA_PAGES, ...(investOn ? ['investments'] : [])]")
  })
  it('un solo nombre: "Cierre del mes", en los 4 idiomas', () => {
    for (const d of [es, en, pt, de]) {
      expect(d['dash.proj.title']).toBe(d['nav.projection'])
      expect(d['home.edit.card.projection']).toBe(d['nav.projection'])
      expect(d['cf.title']).toBe(d['nav.projection'])
    }
    expect(es['nav.projection']).toBe('Cierre del mes')
    for (const d of [es, en, pt, de]) expect(d['dash.proj.viewFull']).not.toMatch(/proyecci|projection|projeç|prognose/i)
  })
})
