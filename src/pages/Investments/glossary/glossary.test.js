// Glosario en contexto (benchmark 18-dic-2026, Fase 1.4): cada término está
// completo en los 4 idiomas, explica sin aconsejar y su `match` encuentra la
// palabra en los textos reales donde la app la subraya.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { interpolate } from '../../../i18n/translate.js'
import { TERMS, TERM_IDS, TERM_LANGS, splitTerms, termEntry } from './terms.js'
import Term, { TermText } from './Term.jsx'
import { HelpBody } from '../help/InvestHelp.jsx'
import helpEs from '../help/strings.es.js'

const dict = async (path, lang) => { const m = await import(`${path}.${lang}.js`); return m.default || m[lang] }
const DICTS = {}
for (const l of TERM_LANGS) {
  DICTS[l] = {
    ...(await dict('../i18n/strings', l)),
    ...(await dict('../portfolio/text', l)),
    ...(await dict('../asset/strings', l)),
    ...(await dict('../oportunidades/strings', l)),
  }
}

// Dónde subraya la app cada término (clave + variables de ejemplo).
const WHERE = {
  gain: [['invest.hero.sinceMain', { pct: '+29 %', v: '+US$3.493' }]],
  cash: [['invest.total.split', { p: 'US$1', c: 'US$2' }], ['pf.hero.split', { p: 'US$1', c: 'US$2' }]],
  dividend: [['invest.gainSrc.dividends'], ['pf.div.got.title'], ['asset.brief.k.div']],
  etf: [['asset.brief.titleEtf']],
  volatility: [['asset.rd.atr.label'], ['asset.brief.k.risk']],
  badYear: [['invest.badYear.sentence', { v: '−US$3.100', pct: '−20 %' }]],
  ma: [['opp.tbl.col', { n: 20 }], ['asset.rd.sma200.label'], ['asset.rd.sma50.label']],
  rebalance: [['pf.tg.adjTitle']],
  projection: [['invest.paths.title']],
  hypothetical: [['invest.hypo']],
}

describe('glosario: datos', () => {
  it('TERM_IDS lista todos los términos, sin repetir', () => {
    expect([...TERM_IDS].sort()).toEqual(Object.keys(TERMS).sort())
    expect(new Set(TERM_IDS).size).toBe(TERM_IDS.length)
  })
  it('cada término tiene nombre, una oración, un ejemplo y formas en los 4 idiomas', () => {
    for (const id of TERM_IDS) {
      for (const l of TERM_LANGS) {
        const e = TERMS[id][l]
        expect(e, `${id}/${l}`).toBeTruthy()
        for (const k of ['name', 'def', 'ex']) expect(String(e[k] || '').trim().length, `${id}/${l}/${k}`).toBeGreaterThan(2)
        expect(e.match.length, `${id}/${l}`).toBeGreaterThan(0)
        for (const m of e.match) expect(() => new RegExp(m, 'iu')).not.toThrow()
        // Una sola oración para la definición (sin contar abreviaturas como "EE. UU.").
        expect(e.def.replace(/EE\. UU\./g, 'EEUU').split(/[.!?](\s|$)/).filter(x => x && x.trim()).length, `${id}/${l} def`).toBeLessThanOrEqual(2)
      }
    }
  })
  it('explica sin aconsejar: nada de compra o venta sugerida, sin voseo ni exclamaciones; alemán con "Sie"', () => {
    const advice = /(deberías|te conviene|conviene que|te recomendamos|recomendamos|you should|we recommend|você deveria|recomendamos|sollten Sie|wir empfehlen|compra ahora|vende ahora)/i
    const vos = /(?<![\p{L}])(tenés|podés|querés|sabés|elegí|tocá|mirá|comprá|vendé|vos)(?![\p{L}])/iu
    for (const id of TERM_IDS) {
      for (const l of TERM_LANGS) {
        const e = TERMS[id][l]
        const all = `${e.name} ${e.def} ${e.ex}`
        expect(advice.test(all), `${id}/${l}`).toBe(false)
        expect(/!/.test(all), `${id}/${l}`).toBe(false)
        expect(/\p{Extended_Pictographic}/u.test(all), `${id}/${l}`).toBe(false)
        if (l === 'es') expect(vos.test(all), id).toBe(false)
        if (l === 'de') expect(/(?<![\p{L}])(du|dein|deine|dich|dir)(?![\p{L}])/iu.test(all), id).toBe(false)
      }
    }
    // Rebalancear: la decisión es de la persona.
    expect(TERMS.rebalance.es.def).toMatch(/decisión tuya/)
  })
  it('cada término encuentra su palabra en los textos donde la app lo subraya, en los 4 idiomas', () => {
    for (const [id, list] of Object.entries(WHERE)) {
      for (const l of TERM_LANGS) {
        for (const [key, vars] of list) {
          const text = interpolate(DICTS[l][key], vars || {})
          expect(text, `${l}/${key}`).toBeTruthy()
          const parts = splitTerms(text, [id], l)
          expect(parts.some(p => p.id === id), `${id} en ${l}/${key}: "${text}"`).toBe(true)
          expect(parts.map(p => p.text).join(''), `${l}/${key}`).toBe(text)
        }
      }
    }
  })
  it('termEntry cae a español y devuelve null con un id desconocido', () => {
    expect(termEntry('dividend', 'xx').name).toBe('Dividendo')
    expect(termEntry('nada', 'es')).toBe(null)
  })
})

describe('glosario: splitTerms', () => {
  it('marca la primera aparición de cada término sin solaparlos y conserva el texto', () => {
    const txt = 'US$1 en posiciones + US$2 de efectivo en el bróker'
    const parts = splitTerms(txt, ['cash'], 'es')
    expect(parts).toEqual([{ text: 'US$1 en posiciones + US$2 de ' }, { text: 'efectivo en el bróker', id: 'cash' }])
    expect(splitTerms('Sin términos', ['cash'], 'es')).toEqual([{ text: 'Sin términos' }])
    expect(splitTerms('Media de 20 días', ['ma', 'gain'], 'es')).toEqual([{ text: 'Media de 20 días', id: 'ma' }])
  })
})

describe('glosario: <Term> y <TermText>', () => {
  it('Term es un botón con el texto de la pantalla, abre un diálogo y nombra el término', () => {
    const html = renderToStaticMarkup(h(Term, { id: 'dividend' }, 'Dividendos'))
    expect(html).toMatch(/^<button type="button"/)
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('data-term="dividend"')
    expect(html).toContain('>Dividendos</button>')
    expect(html).toContain('aria-label="Dividendos: ver qué significa"')
  })
  it('con una abreviatura, el nombre accesible es el completo', () => {
    const html = renderToStaticMarkup(h(Term, { id: 'ma', label: 'Media de 20 días' }, '20 d'))
    expect(html).toContain('aria-label="Media de 20 días: ver qué significa"')
    expect(html).toContain('>20 d</button>')
  })
  it('un id desconocido deja el texto tal cual', () => {
    expect(renderToStaticMarkup(h(Term, { id: 'nada' }, 'Hola'))).toBe('Hola')
  })
  it('TermText subraya solo la palabra dentro de la oración', () => {
    const html = renderToStaticMarkup(h(TermText, { text: 'Desde que empezaste: +29 % (+US$3.493)', ids: ['gain'] }))
    expect(html).toContain('data-term="gain"')
    expect(html).toContain('>Desde que empezaste</button>')
    expect(html).toContain(': +29 % (+US$3.493)')
  })
})

describe('glosario: uso en las pantallas', () => {
  const ROOT = fileURLToPath(new URL('..', import.meta.url))
  const walk = (dir, out = []) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f)
      if (statSync(p).isDirectory()) walk(p, out)
      else if (f.endsWith('.jsx')) out.push(p)
    }
    return out
  }
  const files = walk(ROOT).map(p => [p, readFileSync(p, 'utf8')])
  it('todo <Term id> y TermText ids usa un término que existe', () => {
    const used = new Set()
    for (const [, code] of files) {
      for (const m of code.matchAll(/<Term id="(\w+)"/g)) used.add(m[1])
      for (const m of code.matchAll(/ids=\{\[([^\]]+)\]\}/g)) for (const x of m[1].matchAll(/'(\w+)'/g)) used.add(x[1])
      for (const m of code.matchAll(/(?:BRIEF|IND)_TERM = \{([^}]+)\}/g)) for (const x of m[1].matchAll(/'(\w+)'/g)) used.add(x[1])
    }
    for (const id of used) expect(TERM_IDS, id).toContain(id)
    // Resumen, Portafolio, Planificar (tramos, objetivos, riesgo) y la ficha del activo.
    for (const id of ['gain', 'cash', 'dividend', 'ma', 'volatility', 'etf', 'rebalance', 'projection', 'hypothetical', 'badYear']) expect([...used], id).toContain(id)
  })
  it('los encabezados de la tabla de tramos son términos (media de N días)', () => {
    const code = files.find(([p]) => p.endsWith('TramosTable.jsx'))[1]
    expect(code).toMatch(/<Term id="ma" label=\{t\('opp\.tbl\.col', \{ n \}\)\}>/)
  })
})

describe('Ayuda: "Lo básico"', () => {
  it('lista todos los términos, antes de las preguntas, en el idioma pedido', () => {
    const t = (k, v) => interpolate(helpEs[k] ?? k, v)
    const html = renderToStaticMarkup(h(HelpBody, { t, lang: 'es' }))
    expect(html).toContain('Lo básico')
    for (const id of TERM_IDS) {
      expect(html).toContain(`data-term-help="${id}"`)
      expect(html).toContain(`<summary>${TERMS[id].es.name.replace(/&/g, '&amp;')}</summary>`)
    }
    expect(html.indexOf('data-help-basics')).toBeLessThan(html.indexOf('data-help="sections"'))
    const en = renderToStaticMarkup(h(HelpBody, { t, lang: 'en' }))
    expect(en).toContain(`<summary>${TERMS.dividend.en.name}</summary>`)
  })
})
