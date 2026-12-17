// Avisos legales apilados (17-dic-2026): solo presentación. La primera oración
// a la vista, el resto con "Ver aviso completo"; el texto queda íntegro.
// También: textos de borrado (is.del.i.local) y nombres de plan (solo Pro).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LegalNotices, { splitFirstSentence } from './LegalNotices.jsx'
import inv from '../i18n/strings.es.js'
import invEn from '../i18n/strings.en.js'
import invPt from '../i18n/strings.pt.js'
import invDe from '../i18n/strings.de.js'
import { es as pfEs } from '../portfolio/text.es.js'
import { en as pfEn } from '../portfolio/text.en.js'
import { pt as pfPt } from '../portfolio/text.pt.js'
import { de as pfDe } from '../portfolio/text.de.js'
import plEs from '../planificar/strings.es.js'
import plEn from '../planificar/strings.en.js'
import plPt from '../planificar/strings.pt.js'
import plDe from '../planificar/strings.de.js'
import isEs from '../settings/strings.es.js'
import isEn from '../settings/strings.en.js'
import isPt from '../settings/strings.pt.js'
import isDe from '../settings/strings.de.js'
import hlpEs from '../help/strings.es.js'
import hlpEn from '../help/strings.en.js'
import hlpPt from '../help/strings.pt.js'
import hlpDe from '../help/strings.de.js'
import rulEs from '../reglas/strings.es.js'
import rulEn from '../reglas/strings.en.js'
import rulPt from '../reglas/strings.pt.js'
import rulDe from '../reglas/strings.de.js'

const DIR = dirname(fileURLToPath(import.meta.url))
const read = (p) => readFileSync(join(DIR, '..', p), 'utf8')
const LANGS = [
  [inv, pfEs, plEs], [invEn, pfEn, plEn], [invPt, pfPt, plPt], [invDe, pfDe, plDe],
]

describe('splitFirstSentence', () => {
  it('primera oración + resto === texto original, en los 4 idiomas y en cada aviso plegado', () => {
    for (const [i, pf, pl] of LANGS) {
      for (const txt of [i['invest.privacy'], i['invest.legal'], i['invest.mkt.disclaimer'], pf['pf.privacy'], pf['pf.legal'], pl['plan.calc.foot'], pl['plan.dataNote']]) {
        const { head, rest } = splitFirstSentence(txt)
        expect(head + rest).toBe(txt)
        expect(head).toMatch(/[.!?…]$/)
      }
    }
    // Una primera oración de menos de 4 palabras se une a la siguiente: "no es asesoría" queda a la vista.
    expect(splitFirstSentence(inv['invest.legal']).head).toBe('Herramienta educativa. No constituye asesoría financiera ni recomendación de compra o venta.')
    expect(splitFirstSentence(plEs['plan.dataNote']).rest).toBe('')
  })
  it('no corta en abreviaturas de una letra ni sin espacio después del punto', () => {
    expect(splitFirstSentence('Ver z. B. Kurse. Rest.')).toEqual({ head: 'Ver z. B. Kurse.', rest: ' Rest.' })
    expect(splitFirstSentence('US$1.000 es el monto. Otra.')).toEqual({ head: 'US$1.000 es el monto.', rest: ' Otra.' })
    expect(splitFirstSentence('Una sola.')).toEqual({ head: 'Una sola.', rest: '' })
  })
})

describe('LegalNotices', () => {
  const html = renderToStaticMarkup(h(LegalNotices, { className: 'n', items: [inv['invest.privacy'], inv['invest.legal']] }))
  it('cerrado al entrar: la primera oración de cada aviso a la vista y el resto oculto, sin cambiar el texto', () => {
    for (const txt of [inv['invest.privacy'], inv['invest.legal']]) {
      const { head, rest } = splitFirstSentence(txt)
      expect(html).toContain(`${head}<span id=`)
      expect(html).toContain(`hidden="">${rest}</span>`)
    }
    expect((html.match(/<p class="n">/g) || []).length).toBe(2)
  })
  it('botón nativo con aria-expanded y aria-controls que apuntan a cada parte plegada', () => {
    const btn = html.match(/<button type="button"[^>]*>([^<]*)<\/button>/)
    expect(btn[1]).toBe('Ver aviso completo')
    expect(btn[0]).toContain('aria-expanded="false"')
    const ids = btn[0].match(/aria-controls="([^"]+)"/)[1].split(' ')
    expect(ids.length).toBe(2)
    for (const id of ids) expect(html).toContain(`id="${id}" hidden=""`)
  })
  it('un aviso de una sola oración: sin botón', () => {
    const one = renderToStaticMarkup(h(LegalNotices, { items: [plEs['plan.dataNote']] }))
    expect(one).not.toContain('<button')
    expect(one).not.toContain('hidden')
  })
  it('etiquetas del botón en los 4 idiomas', () => {
    for (const d of [inv, invEn, invPt, invDe]) {
      expect(d['invest.legalFold.more']).toBeTruthy()
      expect(d['invest.legalFold.less']).toBeTruthy()
    }
  })
  it('Resumen, Portafolio, Planificar y Mercado usan el pliegue con los mismos avisos de antes', () => {
    expect(read('hoy/Hoy.jsx')).toContain("<LegalNotices className={s.muted} items={[t('invest.privacy'), t('invest.legal')]} />")
    expect(read('Portfolio.jsx')).toContain("<LegalNotices className={s.note} items={[t('invest.privacy'), t('invest.legal')]} />")
    expect(read('portfolio/Sources.jsx')).toContain("<LegalNotices className={s.note} items={[t('pf.privacy'), t('pf.legal')]} />")
    expect(read('planificar/Calculator.jsx')).toContain("<LegalNotices className={s.note} items={[t('plan.calc.foot'), t('plan.dataNote')]} />")
    expect(read('market/Market.jsx')).toContain("<LegalNotices className={s.note} items={[t('invest.mkt.disclaimer')]} />")
  })
})

describe('Borrado de datos: los objetivos ya no se nombran como dato del dispositivo (17-dic)', () => {
  it('is.del.i.local sin "objetivos" en los 4 idiomas; el resto igual', () => {
    expect(isEs['is.del.i.local']).toBe('Lo de Inversiones en este dispositivo: los totales de Panorama y el aporte del mes')
    for (const [d, w] of [[isEs, /objetivo/i], [isEn, /target/i], [isPt, /meta/i], [isDe, /Ziel/]]) expect(d['is.del.i.local']).not.toMatch(w)
    // Los objetivos siguen en la lista de lo que se borra de la cuenta.
    expect(isEs['is.del.i.plans']).toContain('objetivos')
  })
})

describe('Nombres de plan en Inversiones: solo Starter y Pro (17-dic)', () => {
  it('ninguna "licencia" como nombre de plan; los avisos dicen Pro', () => {
    const groups = [[isEs, hlpEs, rulEs], [isEn, hlpEn, rulEn], [isPt, hlpPt, rulPt], [isDe, hlpDe, rulDe]]
    for (const g of groups) {
      for (const d of g) for (const v of Object.values(d)) expect(v).not.toMatch(/licen[cçs]|Lizenz/i)
    }
    for (const k of ['is.al.noLicense', 'is.al.s.noLicense']) for (const [d] of groups) expect(d[k]).toContain('Pro')
  })
  it('hlp.a.free: gratis, alertas en el dispositivo = Pro y la frase educativa intacta', () => {
    expect(hlpEs['hlp.a.free']).toBe('Nada: Inversiones es gratis. Las alertas de precio en tu dispositivo son parte de Pro.\n\nEs una herramienta educativa: muestra datos y cálculos, no es asesoría financiera.')
    expect(hlpEn['hlp.a.free']).toMatch(/\n\nIt is an educational tool: it shows data and calculations, it is not financial advice\.$/)
    expect(hlpPt['hlp.a.free']).toMatch(/\n\nÉ uma ferramenta educativa: mostra dados e cálculos, não é consultoria financeira\.$/)
    expect(hlpDe['hlp.a.free']).toMatch(/\n\nEs ist ein Lernwerkzeug: Es zeigt Daten und Berechnungen und ist keine Finanzberatung\.$/)
  })
})
