// Benchmark 18-dic-2026 (P13 / Fase 0.4): "hipotético" junto a cada cifra
// simulada; el aviso legal una sola vez por pestaña.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import HypoTag from './HypoTag.jsx'
import es from '../i18n/strings.es.js'
import en from '../i18n/strings.en.js'
import pt from '../i18n/strings.pt.js'
import de from '../i18n/strings.de.js'

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('etiqueta "hipotético"', () => {
  it('en los 4 idiomas y se dibuja como una palabra', () => {
    expect(es['invest.hypo']).toBe('hipotético')
    for (const d of [en, pt, de]) expect(d['invest.hypo']).toBeTruthy()
    expect(renderToStaticMarkup(h(HypoTag))).toContain('data-hypo')
  })
  it('junto a "¿Cuánto podrías tener?", el resultado de Repartir, las 3 formas y la proyección de dividendos', () => {
    const ap = src('../planificar/Aportes.jsx')
    // Fase 2.6: "¿Cuánto podrías tener?" son 3 caminos (PathsFan), con la etiqueta en su título.
    expect(ap).toMatch(/<PathsFan /)
    expect(src('../planificar/PathsFan.jsx')).toMatch(/invest\.paths\.title'\)\} ids=\{\['projection'\]\} \/><HypoTag \/>/)
    expect(ap).toMatch(/plan\.ap\.res\.title[^\n]*<HypoTag \/>/)
    expect(src('../planificar/SplitWays.jsx')).toMatch(/plan\.ways\.title'\)\}<HypoTag \/>/)
    expect(src('../portfolio/Dividends.jsx')).toMatch(/pf\.div\.proj\.title'\)\}<HypoTag \/>/)
  })
})
