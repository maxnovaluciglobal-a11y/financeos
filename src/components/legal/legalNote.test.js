// LegalNote (17-dic-2026): los avisos plegados muestran la primera oración y
// guardan el resto tal cual. Ni una palabra del aviso cambia ni se pierde.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LegalNote, { splitFirstSentence } from './LegalNote.jsx'
import { es } from '../../i18n/es.js'
import { en } from '../../i18n/en.js'
import { pt } from '../../i18n/pt.js'
import { de } from '../../i18n/de.js'

// Los avisos que hoy se pliegan (Modo Profesional, Reportes, Señales del mes).
const FOLDED = ['micro.disclaimer.full', 'micro.reports', 'adv.alertsDisclaimer', 'coach.disclaimerFull']
const DICTS = { es, en, pt, de }

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('splitFirstSentence', () => {
  it('primera oración + resto = el texto exacto, en los 4 idiomas', () => {
    for (const [lang, d] of Object.entries(DICTS)) {
      for (const k of FOLDED) {
        const text = d[k]
        expect(text, `${lang}:${k}`).toBeTruthy()
        const [first, rest] = splitFirstSentence(text)
        expect(first + rest, `${lang}:${k}`).toBe(text)
        expect(rest.length, `${lang}:${k} tiene más de una oración`).toBeGreaterThan(0)
        expect(first, `${lang}:${k}`).toMatch(/[.!?]$/)
      }
    }
  })

  it('no corta en abreviaturas ni números', () => {
    expect(splitFirstSentence('Basado en el art. 21.º del EBF. Otra cosa.')).toEqual(['Basado en el art. 21.º del EBF.', ' Otra cosa.'])
    expect(splitFirstSentence('Cuesta US$4.99 al mes.')).toEqual(['Cuesta US$4.99 al mes.', ''])
    expect(splitFirstSentence('')).toEqual(['', ''])
  })
})

describe('LegalNote', () => {
  it('cerrado por defecto: el resto está en el DOM pero oculto, con un botón accesible', () => {
    const text = es['coach.disclaimerFull']
    const html = renderToStaticMarkup(h(LegalNote, { text }))
    const [first, rest] = splitFirstSentence(text)
    expect(html).toContain(first)
    expect(html).toMatch(/<span id="([^"]+)" hidden="">/)
    const id = html.match(/<span id="([^"]+)" hidden="">/)[1]
    expect(html).toContain(`aria-controls="${id}"`)
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('type="button"')
    // El texto completo sigue entero (React escapa los caracteres especiales).
    const plain = html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')
    expect(plain).toContain(first + rest)
  })

  it('una sola oración: sin botón', () => {
    const html = renderToStaticMarkup(h(LegalNote, { text: 'Solo una oración.' }))
    expect(html).not.toContain('<button')
    expect(html).toContain('Solo una oración.')
  })

  it('los textos del botón existen en los 4 idiomas', () => {
    for (const [lang, d] of Object.entries(DICTS)) {
      expect(d['legal.note.show'], lang).toBeTruthy()
      expect(d['legal.note.hide'], lang).toBeTruthy()
    }
  })

  it('las pantallas usan LegalNote y los PDF siguen con el aviso entero', () => {
    expect(src('../../pages/Coach/index.jsx')).toMatch(/<LegalNote[^>]*coach\.disclaimerFull/)
    expect(src('../../pages/Advisor/index.jsx')).toMatch(/<LegalNote[^>]*adv\.alertsDisclaimer/)
    const micro = src('./MicroCopy.jsx')
    expect(micro).toMatch(/<LegalNote[^>]*micro\.disclaimer\.full/)
    expect(micro).toMatch(/<LegalNote[^>]*micro\.reports/)
    for (const pdf of ['../../pages/Reports/ReportPDF.jsx', '../../pages/Advisor/ReportePDF.jsx']) {
      expect(src(pdf), pdf).not.toMatch(/LegalNote/)
    }
  })
})
