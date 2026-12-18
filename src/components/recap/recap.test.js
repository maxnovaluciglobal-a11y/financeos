// Textos de «Tu semana» y «Tu año en moyiq» (2.5): mismas claves y variables en
// los 4 idiomas, sin voseo ni exclamaciones.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'

const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',')

describe('textos del resumen', () => {
  for (const [lang, dict] of Object.entries({ en, pt, de })) {
    it(`${lang}: mismas claves y variables que el español`, () => {
      expect(Object.keys(dict).sort()).toEqual(Object.keys(es).sort())
      for (const k of Object.keys(es)) expect(vars(dict[k]), `${lang} ${k}`).toBe(vars(es[k]))
    })
  }
  it('toda clave usada en el código existe (también las armadas con la nota o la frase)', () => {
    const files = ['RecapHome.jsx', 'YearStory.jsx', 'YearStoryEntry.jsx', 'RecapSettings.jsx', '../../utils/yearRecap.js']
    const used = new Set()
    for (const f of files) {
      const src = readFileSync(join(import.meta.dirname, f), 'utf8')
      for (const m of src.matchAll(/'(recap\.[\w.]+)'/g)) used.add(m[1])
    }
    for (const k of ['less', 'days', 'budgets', 'left', 'habit']) used.add(`recap.note.${k}`)
    for (const k of ['keep', 'step', 'reset', 'start']) used.add(`recap.next.${k}`)
    const missing = [...used].filter(k => !(k in es))
    expect(missing).toEqual([])
  })
  it('español neutro, sin exclamaciones', () => {
    for (const v of Object.values(es)) {
      expect(v).not.toMatch(/\b(tenés|podés|querés|mirá|anotá|vos)\b/i)
      expect(v).not.toMatch(/!/) // marca: src/i18n/brandName.test.js
    }
  })
})
