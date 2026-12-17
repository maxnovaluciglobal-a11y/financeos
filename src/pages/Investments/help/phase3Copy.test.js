// Fase 3 de Inversiones (uiFlags.investV3): los textos que describen el orden
// viejo (cinco pestañas, Planificar › Tus tramos / Aportes, "Vista completa"
// debajo de las pestañas) tienen su variante <clave>V3 en los 4 idiomas, y con
// la fase 3 encendida la ayuda usa esa variante.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { interpolate } from '../../../i18n/translate.js'
import { HELP_V3, helpAnswerKey } from './dict.js'
import { HelpBody } from './InvestHelp.jsx'
import hEs from './strings.es.js'
import hEn from './strings.en.js'
import hPt from './strings.pt.js'
import hDe from './strings.de.js'
import rEs from '../reglas/strings.es.js'
import rEn from '../reglas/strings.en.js'
import rPt from '../reglas/strings.pt.js'
import rDe from '../reglas/strings.de.js'
import fEs from '../follow/strings.es.js'
import fEn from '../follow/strings.en.js'
import fPt from '../follow/strings.pt.js'
import fDe from '../follow/strings.de.js'

const HELP = { es: hEs, en: hEn, pt: hPt, de: hDe }
const REGLAS = { es: rEs, en: rEn, pt: rPt, de: rDe }
const FOLLOW = { es: fEs, en: fEn, pt: fPt, de: fDe }
const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join()
const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const tFor = (d) => (k, v) => interpolate(d[k] ?? k, v)

const V3_KEYS = [
  ...[...HELP_V3].map(q => [HELP, `hlp.a.${q}`]),
  [REGLAS, 'rul.row.aria'],
  [FOLLOW, 'fl.rule.note'],
]

describe('Inversiones fase 3: variantes V3 de los textos de navegación', () => {
  it('cada variante existe en es, en, pt y de, con las mismas variables y párrafos que la clave base', () => {
    for (const [dicts, base] of V3_KEYS) {
      for (const [lang, d] of Object.entries(dicts)) {
        const v = d[`${base}V3`]
        expect(typeof v, `${lang} ${base}V3`).toBe('string')
        expect(v, `${lang} ${base}V3`).not.toBe(d[base])
        expect(vars(v), `${lang} ${base}V3`).toBe(vars(d[base]))
        expect(String(v).split('\n\n').length, `${lang} ${base}V3`).toBe(String(dicts.es[`${base}V3`]).split('\n\n').length)
      }
    }
  })
  it('las variantes no nombran el orden viejo como lugar al que ir', () => {
    const old = { es: /cinco pestañas|Planificar › Tus tramos|Planificar › Aportes|Portafolio › Objetivos|debajo de las pestañas/,
      en: /five tabs|Plan › Your tranches|Plan › Contributions|below the tabs/, pt: /cinco abas|Planejar › Suas faixas|Planejar › Aportes|abaixo das abas/,
      de: /fünf Tabs|Planen › Ihre Tranchen|Planen › Einzahlungen|unter den Tabs/ }
    for (const [dicts, base] of V3_KEYS) {
      for (const [lang, d] of Object.entries(dicts)) expect(d[`${base}V3`], `${lang} ${base}V3`).not.toMatch(old[lang])
    }
  })
  it('"Vista completa" se cambia en Ajustes › Inversiones', () => {
    const where = { es: 'Ajustes › Inversiones', en: 'Settings › Investments', pt: 'Configurações › Investimentos', de: 'Einstellungen › Investments' }
    for (const [lang, d] of Object.entries(HELP)) expect(d['hlp.a.viewsV3'], lang).toContain(where[lang])
  })
  it('helpAnswerKey elige la variante solo con la fase 3 y solo para las respuestas que la tienen', () => {
    expect(helpAnswerKey('sections')).toBe('hlp.a.sections')
    expect(helpAnswerKey('sections', true)).toBe('hlp.a.sectionsV3')
    expect(helpAnswerKey('rsi', true)).toBe('hlp.a.rsi')
  })
})

describe('Inversiones fase 3: la ayuda con la fase encendida', () => {
  it('describe 4 pestañas y "Repartir un monto"; apagada, también 4 (Mercado dentro de la pestaña que era Siguiendo, 17-dic-2026)', () => {
    const on = renderToStaticMarkup(h(HelpBody, { t: tFor(hEs), v3: true }))
    expect(on).toContain('<p>Inversiones tiene cuatro pestañas.</p>')
    expect(on).toContain('Repartir un monto')
    expect(on).toContain('Escalonar por medias')
    expect(on).not.toContain('cinco pestañas')
    expect(on).not.toContain('Planificar › Tus tramos')
    const off = renderToStaticMarkup(h(HelpBody, { t: tFor(hEs) }))
    expect(off).toContain('<p>Inversiones tiene cuatro pestañas.</p>')
    expect(off).toContain('Tus tramos')
  })
  it('en inglés también: four tabs y "Split an amount"', () => {
    const on = renderToStaticMarkup(h(HelpBody, { t: tFor(hEn), v3: true }))
    expect(on).toContain('<p>Investments has four tabs.</p>')
    expect(on).toContain('Split an amount')
  })
  it('las pantallas leen la fase 3 y eligen la variante', () => {
    expect(read('./InvestHelp.jsx')).toMatch(/useState\(investV3Here\)/)
    expect(read('../reglas/TusReglasHoy.jsx')).toMatch(/v3 \? 'rul\.row\.ariaV3' : 'rul\.row\.aria'/)
    expect(read('../hoy/Hoy.jsx').match(/<TusReglasHoy [^\n]*v3=\{v3\}/g)).toHaveLength(2)
    expect(read('../follow/ListPane.jsx')).toMatch(/v3 \? 'fl\.rule\.noteV3' : 'fl\.rule\.note'/)
  })
})
