// F-09 (decisión de Walter, 18-dic-2026): el chip del IQ y toda tarjeta del IQ
// abren Señales del mes; bajo el número grande, "Puntaje de salud de tus
// finanzas". La marca "IQ" se mantiene.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { es, en, pt, de } from '../../i18n/withSections.js'

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('el IQ lleva siempre a Señales del mes (F-09)', () => {
  it('el chip del Inicio abre Señales del mes', () => {
    const line = src('../Dashboard/lupa/InicioScene.jsx').split('\n').find(l => l.includes('<IqChip '))
    expect(line).toContain("onOpen('coach')")
  })
  it('la tarjeta del IQ no tiene otro destino', async () => {
    const card = src('../Dashboard/ScoreCard.jsx')
    expect(card).toContain("export const IQ_TARGET = 'coach'")
    expect(card).not.toMatch(/linkPage\s*=\s*'panorama'/)
    // Panorama ya no repite el IQ (F-11).
    expect(src('../Panorama/index.jsx')).not.toContain('<ScoreCard')
  })
  it('bajo el número grande, el subtítulo, en Señales del mes y en la tarjeta', () => {
    expect(src('./index.jsx')).toContain("t('score.subtitle')")
    expect(src('../Dashboard/ScoreCard.jsx')).toContain("t('score.subtitle')")
  })
  it('el subtítulo en los 4 idiomas; la marca sigue siendo "IQ Score"', () => {
    expect(es['score.subtitle']).toBe('Puntaje de salud de tus finanzas')
    for (const d of [en, pt, de]) expect(d['score.subtitle']).toBeTruthy()
    expect(es['coach.score.label']).toBe('IQ Score')
    expect(es['dash.health.title']).toBe('IQ Score')
  })
})
