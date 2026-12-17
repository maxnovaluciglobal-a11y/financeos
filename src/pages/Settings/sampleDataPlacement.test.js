// C-14 / C-13 (revisión integral, 17-dic-2026): "Reemplazar por datos de
// ejemplo" vive en Zona de riesgo con una confirmación que dice que borra los
// datos actuales; "Quitar datos de ejemplo" está en Datos y respaldo y solo
// aparece si hay registros de ejemplo.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { groupById } from './settingsIndex.js'
import { es } from '../../i18n/es.js'
import { en } from '../../i18n/en.js'
import { pt } from '../../i18n/pt.js'
import { de } from '../../i18n/de.js'

const src = (f) => readFileSync(join(import.meta.dirname, f), 'utf8')

describe('datos de ejemplo en Ajustes', () => {
  it('el reemplazo por datos de ejemplo está en Zona de riesgo, no en Avanzado', () => {
    expect(groupById('danger').items.map(i => i.id)).toContain('demo')
    expect(groupById('advanced').items.map(i => i.id)).not.toContain('demo')
    expect(src('AdvancedScreen.jsx')).not.toMatch(/loadDemo/)
    const danger = src('DangerScreen.jsx')
    expect(danger).toMatch(/settings\.confirmLoadDemo/)
    expect(danger).toMatch(/setConfirmingDemo\(true\)/)
  })

  it.each([['es', es, /BORRA/], ['en', en, /DELETES/], ['pt', pt, /APAGA/], ['de', de, /LÖSCHT/]])(
    '%s: la confirmación dice que reemplaza (borra) los datos actuales', (_lang, d, re) => {
      expect(d['settings.confirmLoadDemo']).toMatch(re)
      for (const k of ['settings.sample.label', 'settings.sample.sub', 'settings.sample.btn', 'toast.sampleRemoved', 'toast.sampleRemoveError']) expect(d[k], k).toBeTruthy()
    })

  it('"Quitar datos de ejemplo" está en Datos y respaldo, solo con registros de ejemplo', () => {
    expect(groupById('data').items.map(i => i.id)).toContain('sample')
    const data = src('DataScreen.jsx')
    expect(data).toMatch(/samples > 0 &&/)
    expect(data).toMatch(/removeSampleData\(\)/)
  })

  it('el onboarding y el reemplazo marcan los registros como ejemplo', () => {
    expect(readFileSync(join(import.meta.dirname, '..', '..', 'components', 'Onboarding.jsx'), 'utf8')).toMatch(/tagSample\(buildSeed\(\)\)/)
    expect(readFileSync(join(import.meta.dirname, '..', '..', 'context', 'AppContext.jsx'), 'utf8')).toMatch(/tagSample\(buildSeed\(\)\)/)
  })
})
