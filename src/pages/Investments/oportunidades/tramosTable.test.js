// Tus tramos de nuevo en tabla (tarde del 17-dic-2026; a la mañana, filas con
// cuatro puntos): una fila por activo, celdas ● / "+6 %" / "—" con texto para
// lector, columna "Hoy" con monto, detalle que se abre con el % de cada media
// y el RSI, totales = planCapital y lo que sigues como segundo grupo.
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement as h } from 'react'
import TramosTable, { avgStates, cellOf, columnTotals, rowSentence, shortAmount } from './TramosTable.jsx'
import Oportunidades from './Oportunidades.jsx'
import { readSignal } from './signals.js'
import { planCapital } from './capital.js'
import { makeFmt } from '../portfolio/format.js'
import { interpolate } from '../../../i18n/translate.js'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'

const tOf = (d) => (k, v) => interpolate(d[k] ?? k, v)
const t = tOf(es)
const fmt = makeFmt({ disp: { ccy: 'USD', rate: 1 }, currency: 'USD', language: 'es' })
const flat = (n, v = 100) => Array.from({ length: n }, () => v)
const withLast = (n, base, last) => [...flat(n - 1, base), last]
const cents = (x) => Math.round(x * 100)
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ')

// A: en o bajo todas sus medias (RSI ok); B: sobre todas; C: en o bajo, RSI 60
// (bloqueado por la regla); D: 140 cierres (sin la de 200); W: lo que sigues.
const hitAll = readSignal(flat(250, 100))
const readings = {
  A: { ...hitAll, rsi: 40 },
  B: readSignal(withLast(250, 100, 130)),
  C: { ...hitAll, rsi: 60 },
  D: { ...readSignal(withLast(140, 100, 90)), rsi: 35 },
  W: readSignal(withLast(250, 100, 98)),
}
const mine = [{ t: 'A', name: 'Alfa' }, { t: 'B' }, { t: 'C' }, { t: 'D' }]
const watch = [{ t: 'W' }]
const alloc = [{ t: 'A', p: 25 }, { t: 'B', p: 25 }, { t: 'C', p: 25 }, { t: 'D', p: 25 }]
const plan = planCapital({ amount: 9000, alloc, readings, ladder: 'half200', rsiRule: true })
const render = (props = {}) => renderToStaticMarkup(h(TramosTable, { plan, mine, watch, readings, t, fmt, lad: 'half200', onOpen: () => {}, ...props }))

describe('TramosTable: una tabla, una fila por activo', () => {
  const html = render()
  it('tabla real: caption, encabezados cortos con su texto completo, una fila-botón por activo', () => {
    expect(html).toContain('<table')
    expect(html).toContain('data-tramos')
    expect(html).toMatch(/<caption class="sr-only">/)
    expect(html).toContain(es['opp.tbl.caption'])
    expect((html.match(/<th scope="col"/g) || []).length).toBe(1 + 4 + 1) // activo, 4 medias, Hoy
    for (const n of [20, 50, 100, 200]) {
      expect(html).toContain(`>${interpolate(es['opp.tbl.colN'], { n })}<`)
      expect(html).toContain(`>${interpolate(es['opp.tbl.col'], { n })}<`)
    }
    expect(html).toContain(`>${es['opp.tbl.colToday']}<`)
    expect(html).toContain(es['opp.tbl.colTodayFull'])
    expect((html.match(/<th scope="row"/g) || []).length).toBe(5)
    expect((html.match(/aria-expanded="false" aria-controls=/g) || []).length).toBe(5 + 1) // 5 activos + totales
    // El nombre va chico bajo el símbolo.
    expect(text(html)).toContain('A Alfa')
  })
  it('una sola línea de leyenda; ámbar del RSI solo si algún tramo lo frena; "Hoy" en US$ con monto', () => {
    expect(text(html)).toContain(es['opp.tbl.legend'])
    expect(text(html)).toContain(es['opp.tbl.legendRsi'])
    expect(text(html)).toContain(es['opp.tbl.legendToday'])
    const noRsi = text(render({ plan: planCapital({ amount: 100, alloc: [{ t: 'A', p: 100 }], readings, rsiRule: false }) }))
    expect(noRsi).not.toContain(es['opp.tbl.legendRsi'])
    const dist = text(render({ plan: null }))
    expect(dist).toContain(es['opp.tbl.legend'])
    expect(dist).not.toContain(es['opp.tbl.legendToday'])
    expect(es['opp.tbl.legend']).toBe('● precio en o bajo esa media · % = cuánto está por encima · — sin media')
  })
  it('la frase de la fila (en el detalle): precio en o bajo sus medias (neutro), RSI fuera, lejos o sin la de 200', () => {
    const out = text(html)
    expect(out).toContain(interpolate(es['opp.row.hit'], { k: 4, n: 4 }))
    expect(out).toContain(interpolate(es['opp.row.rsi'], { k: 4, n: 4, v: 60 }))
    expect(out).toContain(interpolate(es['opp.row.far'], { n: 4 }))
    expect(out).toContain(interpolate(es['opp.row.hit'], { k: 3, n: 3 })) // D: 140 cierres
    // Neutro, como Resumen: nunca "buen precio" (se lee como consejo).
    expect(es['opp.row.hit']).toBe('Precio en o bajo {k} de tus {n} medias')
    expect(en['opp.row.hit']).toBe('Price at or below {k} of your {n} averages')
    expect(pt['opp.row.hit']).toBe('Preço igual ou abaixo de {k} das suas {n} médias')
    expect(de['opp.row.hit']).toBe('Kurs auf oder unter {k} Ihrer {n} Durchschnitte')
  })
  it('celdas: ● en o bajo la media, "+N %" por encima, "—" sin media; cada una con su texto (nunca solo color ni signo)', () => {
    expect(html).toContain('<td data-st="hit"><span aria-hidden="true">●</span>')
    expect(html).toContain('<td data-st="rsi"><span aria-hidden="true">●</span>')
    expect(html).toContain('<td data-st="none"><span aria-hidden="true">—</span>')
    expect(html).toMatch(/<td data-st="wait"><span aria-hidden="true">\+\d+[\s\u00A0\u202F]%<\/span>/)
    const out = text(html)
    expect(out).toContain(`${interpolate(es['opp.tbl.col'], { n: 20 })}: ${es['opp.dot.hit']}`)
    expect(out).toContain(`${interpolate(es['opp.tbl.col'], { n: 200 })}: ${es['opp.dot.none']}`)
    expect(out).toContain(`${interpolate(es['opp.tbl.col'], { n: 20 })}: ${es['opp.dot.rsi']}`)
    const dB = readings.B.smas[0].dist
    expect(out).toContain(`${interpolate(es['opp.tbl.col'], { n: 20 })}: ${text(interpolate(es['opp.tbl.sr.above'], { p: fmt.pct(dB, { decimals: 0 }) }))}`)
  })
  it('cellOf: ● / +6 % / +0,4 % / —, en la convención de cada idioma', () => {
    expect(cellOf({ st: 'hit', dist: -0.02 }, t, fmt)).toEqual({ mark: '●', sr: es['opp.dot.hit'] })
    expect(cellOf({ st: 'rsi', dist: -0.02 }, t, fmt)).toEqual({ mark: '●', sr: es['opp.dot.rsi'] })
    expect(cellOf({ st: 'none', dist: null }, t, fmt)).toEqual({ mark: '—', sr: es['opp.dot.none'] })
    expect(text(cellOf({ st: 'wait', dist: 0.062 }, t, fmt).mark)).toBe('+6 %')
    expect(text(cellOf({ st: 'wait', dist: 0.004 }, t, fmt).mark)).toBe('+0,4 %')
    expect(text(cellOf({ st: 'wait', dist: 0.25 }, t, fmt).sr)).toBe('25 % sobre la media')
    expect(cellOf({ st: 'wait', dist: 0.062 }, tOf(en), fmt).mark).toBe('+6%')
  })
  it('columna "Hoy": lo de hoy de cada activo, "—" neutro si ningún tramo se marca, "—" fuera del reparto', () => {
    const rowA = plan.rows.find(r => r.t === 'A')
    expect(rowA.today).toBe(2250)
    expect(html).toMatch(new RegExp(`<td class="[^"]*ttToday[^"]*" data-st="hit">${shortAmount(2250).replace('.', '\\.')}</td>`))
    const waitCells = html.match(new RegExp(`data-st="wait"><span aria-hidden="true">—</span><span class="sr-only">${es['opp.tbl.wait']}</span></td>`, 'g')) || []
    expect(waitCells.length).toBe(2) // B (sobre todas) y C (frenado por RSI)
    const p = planCapital({ amount: 1000, alloc: [{ t: 'A', p: 100 }], readings, rsiRule: true })
    const out = render({ plan: p })
    expect(text(out)).toContain(es['opp.tbl.noAmount'])
    // Sin monto, la columna no existe.
    expect(render({ plan: null })).not.toContain(es['opp.tbl.colTodayFull'])
  })
  it('cabe en 320 px: ancho fijo de columnas y sin barra horizontal', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(new URL('./oportunidades.module.css', import.meta.url), 'utf8')
    expect(css).toMatch(/\.tt \{[^}]*table-layout: fixed/)
    expect(css).toMatch(/\.tt \{[^}]*width: 100%/)
    expect(css).toMatch(/\.tt \{[^}]*tabular-nums/)
    expect(css).not.toMatch(/\.tt[^{]*\{[^}]*overflow-x: (auto|scroll)/)
    expect(css).toMatch(/@container tt \(max-width: 300px\)/)
  })
  it('el detalle (plegado) trae el % de cada media, el monto del tramo, el RSI explicado, precio y abrir la ficha', () => {
    expect(html).toMatch(/<tr id="[^"]+-A"[^>]*hidden/)
    const out = text(html)
    expect(out).toContain(es['opp.res.st.today'])
    expect(out).toContain(interpolate(es['opp.res.st.rsi'], { v: 60 }))
    const dB = readings.B.smas[0].dist
    expect(out).toContain(text(interpolate(es['opp.res.st.wait'], { p: fmt.pct(dB, { decimals: 1 }) })))
    expect(out).toContain(es['opp.res.st.none'])
    expect(out).toContain(interpolate(es['opp.row.rsiZone.mid'], { v: 40 }))
    expect(out).toContain(es['opp.tbl.price'])
    expect(out).toContain(text(es['opp.tbl.ddZero']))
    expect(out).toContain(text(interpolate(es['opp.tbl.sr.row'], { a: fmt.money(2250), b: fmt.money(0) })))
    for (const [n, w] of [[20, 10], [50, 15], [100, 25], [200, 50]]) {
      expect(out).toContain(interpolate(es['opp.tbl.col'], { n }))
      expect(out).toContain(interpolate(es['opp.tbl.wWide'], { p: `${w} %` }))
    }
  })
  it('ningún activo aparece dos veces; cada uno abre su ficha desde el detalle', () => {
    for (const tk of ['A', 'B', 'C', 'D', 'W']) expect((text(html).match(new RegExp(`Abrir la ficha de ${tk}\\b`, 'g')) || []).length).toBe(1)
  })
  it('sin RSI, el tramo en o bajo la media se marca como RSI (no cumple)', () => {
    const r2 = { A: { ...hitAll, rsi: null } }
    const p2 = planCapital({ amount: 100, alloc: [{ t: 'A', p: 100 }], readings: r2, rsiRule: true })
    const out = renderToStaticMarkup(h(TramosTable, { plan: p2, mine: [{ t: 'A' }], watch: [], readings: r2, t, fmt }))
    expect(out).toContain('data-st="rsi"')
    expect(out).toContain(es['opp.res.st.rsiNone'])
    expect(text(out)).toContain(interpolate(es['opp.row.rsiNone'], { k: 4, n: 4 }))
    expect(out).not.toContain('data-st="hit"')
  })
  it('estados y frases puros', () => {
    expect(avgStates(readings.B).map(x => x.st)).toEqual(['wait', 'wait', 'wait', 'wait'])
    expect(avgStates(readings.D).map(x => x.st)).toEqual(['hit', 'hit', 'hit', 'none'])
    const near = readSignal(withLast(250, 100, 100.5))
    expect(rowSentence(near, avgStates(near), false)).toEqual({ key: 'opp.row.near', v: { m: 20 } })
    expect(rowSentence(null, [], true).key).toBe('opp.tbl.loading')
    expect(rowSentence(null, [], false).key).toBe('opp.tbl.noHistory')
  })
})

describe('TramosTable: totales = planCapital', () => {
  it('Total por columna + sin lectura = monto; Cumple hoy por columna = plan.today', () => {
    const cols = columnTotals(plan)
    expect(cols.total.reduce((a, v) => a + cents(v), 0) + cents(plan.noData)).toBe(cents(plan.total))
    expect(cols.today.reduce((a, v) => a + cents(v), 0)).toBe(cents(plan.today))
    // A cumple los 4 tramos (2.250 × 10/15/25/50); C está bloqueado por RSI;
    // D no tiene la de 200: sus 2.250 van a 10/15/25 (450, 675, 1.125).
    expect(cols.today).toEqual([225 + 450, 337.5 + 675, 562.5 + 1125, 1125])
    expect(cols.total[3]).toBe(1125 * 3)
  })
  it('montos raros: suma exacta al centavo', () => {
    for (const amount of [0.07, 333.33, 1234567.89]) {
      const p = planCapital({ amount, alloc: [{ t: 'A', p: 33.3 }, { t: 'B', p: 33.3 }, { t: 'D', p: 33.4 }], readings, rsiRule: false })
      const c = columnTotals(p)
      expect(c.total.reduce((a, v) => a + cents(v), 0)).toBe(cents(p.total))
      expect(c.today.reduce((a, v) => a + cents(v), 0)).toBe(cents(p.today))
    }
  })
  it('"Totales por media" (plegado) muestra esos totales', () => {
    const html = render()
    expect(text(html)).toContain(es['opp.tot.toggle'])
    const foot = text(html.split(es['opp.tot.toggle'])[1])
    const cols = columnTotals(plan)
    for (const v of [...cols.total, ...cols.today]) expect(foot).toContain(shortAmount(v))
    expect(foot).toContain(es['opp.tbl.total'])
    expect(foot).toContain(es['opp.tbl.today'])
  })
  it('monto corto: sin ",00" y con decimales cuando hay centavos', () => {
    expect(shortAmount(1125)).not.toMatch(/[.,]00$/)
    expect(shortAmount(337.5)).toMatch(/[.,]50$/)
  })
})

describe('TramosTable: lo que sigues y sin monto', () => {
  it('lo que sigues: segundo grupo de la misma tabla, solo distancia (sin monto) y ● en o bajo la media', () => {
    const html = render()
    expect((html.match(/<table/g) || []).length).toBe(1)
    expect(html).toMatch(/<tbody data-watch=""><tr><th scope="colgroup" colSpan="6"|<tbody data-watch=""><tr><th scope="colgroup" colspan="6"/)
    const watchPart = html.split('data-watch=""')[1].split('</tbody>')[0]
    expect(text(html)).toContain(es['opp.tbl.watch'])
    expect(watchPart).toContain('<td data-st="hit">')
    expect(watchPart).toContain(interpolate(es['opp.tbl.sr.below'], { p: fmt.pct(0.02, { decimals: 1 }) }))
    expect(watchPart).not.toContain(es['opp.res.st.today'])
    expect(watchPart).not.toMatch(/class="[^"]*amt/)
    expect(watchPart).not.toContain(es['opp.tbl.wait'])
  })
  it('sin monto: la tabla muestra solo distancias y no lleva pie', () => {
    const html = render({ plan: null })
    expect(html).not.toContain(es['opp.tot.toggle'])
    expect(html).toContain(es['opp.tbl.captionDist'])
    expect(html).not.toContain(es['opp.res.st.today'])
    expect(html).toContain('data-st="hit"')
  })
  it('un activo tuyo que el reparto no incluye queda con su distancia, sin repetirse', () => {
    const p = planCapital({ amount: 1000, alloc: [{ t: 'A', p: 100 }], readings, rsiRule: true })
    const html = render({ plan: p })
    expect((text(html).match(/Abrir la ficha de B\b/g) || []).length).toBe(1)
    expect(text(html)).toContain(es['opp.tbl.noAmount'])
  })
  it('cargando no es lo mismo que sin historia', () => {
    const p = planCapital({ amount: 1000, alloc: [{ t: 'Z', p: 100 }], readings: {} })
    const html = renderToStaticMarkup(h(TramosTable, { plan: p, mine: [{ t: 'Z' }], watch: [{ t: 'Q' }], readings: {}, t, fmt }))
    expect(text(html)).toContain(es['opp.tbl.loading'])
    // Cargando: ni "sin historia" en la fila ni en su celda "Hoy".
    expect(text(html.split('data-watch')[0]).replace(es['opp.tbl.noHistory'], '§')).toContain(es['opp.tbl.loading'])
  })
  it('el total con activos sin historia lleva una nota (las columnas no lo suman)', () => {
    const p = planCapital({ amount: 1000, alloc: [{ t: 'A', p: 60 }, { t: 'Z', p: 40 }], readings: { A: readings.A, Z: null } })
    const html = renderToStaticMarkup(h(TramosTable, { plan: p, mine: [{ t: 'A' }, { t: 'Z' }], watch: [], readings: { A: readings.A, Z: null }, t, fmt }))
    expect(text(html)).toContain(text(interpolate(es['opp.tbl.noDataNote'], { v: fmt.money(400) })))
    expect(text(render())).not.toContain(es['opp.tbl.noDataNote'].slice(0, 20))
  })
  it('porcentajes: "10 %" en es/pt/de y "10%" en inglés', () => {
    const out = (d) => text(renderToStaticMarkup(h(TramosTable, { plan, mine, watch, readings, t: tOf(d), fmt, lad: 'half200' })))
    expect(out(en)).toContain(' 10% ')
    expect(out(en)).not.toMatch(/\d %/)
    for (const d of [es, pt, de]) expect(out(d)).toContain(' 10 % ')
  })
  it('sin historia: la fila lo dice en vez de tramos', () => {
    const p = planCapital({ amount: 1000, alloc: [{ t: 'Z', p: 100 }], readings: { Z: null } })
    const html = renderToStaticMarkup(h(TramosTable, { plan: p, mine: [{ t: 'Z' }], watch: [], readings: { Z: null }, t, fmt }))
    expect(text(html)).toContain(es['opp.tbl.noHistory'])
    expect(html).not.toContain('<td data-st=')
  })
})

describe('Tus tramos: una sola tarjeta', () => {
  const pb = {
    positions: { rows: [{ t: 'A', type: 'Stock', name: 'Alfa', valueUsd: 1000 }], totals: { cost: 1000 } },
    market: { quotes: {} }, ledger: { usesCash: true, cash: 500 },
  }
  const html = renderToStaticMarkup(h(Oportunidades, { pb, fmt, demo: true, capital: 5000, targets: null, onOpen: () => {}, onDeposit: () => {} }))
  it('un título, un aviso educativo y los ajustes plegados detrás de "Cambiar"', () => {
    expect((html.match(/<section/g) || []).length).toBe(1)
    expect(html).toContain(`>${es['opp.title']}</h2>`)
    expect((html.match(new RegExp(es['opp.edu'].slice(0, 30), 'g')) || []).length).toBe(1)
    expect(html).toMatch(/aria-expanded="false"[^>]*aria-controls="opp-settings"/)
    expect(html).toMatch(/id="opp-settings"[^>]*hidden/)
    // Sin objetivos, ningún reparto elegido de antemano (17-dic-2026).
    expect(text(html)).toContain(es['opp.set.m.none'])
    expect(text(html)).not.toContain(es['opp.set.m.equal'])
    expect(text(html)).toContain(interpolate(es['opp.set.lad'], { w: '10/15/25/50' }))
    // Con el RSI apagado no se nombra (I-16).
    expect(html.match(/id="opp-set-sum">(.*?)<\/p>/)[1]).not.toMatch(/RSI/)
  })
  it('orden del 26-nov-2026: la tabla primero, después el monto; sin el párrafo repetido; aviso y cuentas en una línea al pie', () => {
    const iTable = html.indexOf('data-tramos'), iAmount = html.indexOf(es['opp.cap.amount'])
    expect(iTable).toBeGreaterThan(-1)
    expect(iTable).toBeLessThan(iAmount)
    expect(es['opp.lead']).toBeUndefined()
    const sum = html.split('<details')[1].split('</summary>')[0]
    expect(text(sum)).toContain(es['opp.foot.edu'])
    expect(text(sum)).toContain(es['opp.math.title'])
    expect(html.lastIndexOf('<details')).toBeGreaterThan(iAmount)
  })
  it('la nota del reparto único va dentro de "¿Cómo se calcula?"', () => {
    const det = html.split('<details')[1]
    expect(det).toContain(es['opp.cap.lumpNote'])
    expect(html.split('<details')[0]).not.toContain(es['opp.cap.lumpNote'])
  })
  it('atajos del monto: sin invertir y efectivo', () => {
    expect(text(html)).toContain(text(interpolate(es['opp.cap.fromFree'], { v: fmt.money(4000) })))
    expect(text(html)).toContain(text(interpolate(es['opp.cap.fromCash'], { v: fmt.money(500) })))
    expect(html).toContain('aria-pressed="false"')
  })
})

describe('textos de Tus tramos en 4 idiomas', () => {
  it('mismas claves en es/en/pt/de y sin claves huérfanas', () => {
    const keys = Object.keys(es).sort()
    for (const d of [en, pt, de]) expect(Object.keys(d).sort()).toEqual(keys)
  })
  it('nunca "compra" ni "recomendado"; español neutro, sin voseo; alemán con "Sie"', () => {
    const bad = /\b(compra|compre|vende|venda|te recomendamos|recomendado|buy|sell|we recommend|kaufen|verkaufen|compre|venda)\b/i
    for (const d of [es, en, pt, de]) expect(Object.entries(d).filter(([, v]) => bad.test(v))).toEqual([])
    const voseo = /\b(tenés|querés|podés|escribí|elegí|usá|mirá|sabés|vos)\b/i
    expect(Object.entries(es).filter(([, v]) => voseo.test(v))).toEqual([])
    expect(Object.entries(de).filter(([, v]) => /\b(du|dein|deine|dir|dich)\b/.test(v))).toEqual([])
    for (const d of [es, en, pt, de]) expect(d['opp.tbl.caption']).toContain('US$')
  })
})
