// Ayuda de Inversiones (F7): preguntas completas en 4 idiomas, acordeón
// accesible, que diga con exactitud dónde viven los datos y que se cargue
// solo al pedirla.
import { describe, it, expect } from 'vitest'
import { TERM_IDS } from '../glossary/terms.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'
import appEs from '../i18n/strings.es.js'
import appEn from '../i18n/strings.en.js'
import appPt from '../i18n/strings.pt.js'
import appDe from '../i18n/strings.de.js'
import { interpolate } from '../../../i18n/translate.js'
import { HELP_GROUPS, HELP_EMAIL } from './dict.js'
import { HelpBody } from './InvestHelp.jsx'

const L = { es, en, pt, de }
const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join()
const tFor = (d) => (k, v) => interpolate(d[k] ?? k, v)
const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')

describe('Ayuda de Inversiones: textos', () => {
  it('cada grupo y pregunta tiene título, pregunta y respuesta en los 4 idiomas', () => {
    for (const d of Object.values(L)) {
      for (const g of HELP_GROUPS) {
        expect(typeof d[`hlp.g.${g.id}`], g.id).toBe('string')
        for (const q of g.qs) {
          expect(d[`hlp.q.${q}`], q).toBeTruthy()
          expect(d[`hlp.a.${q}`], q).toBeTruthy()
        }
      }
    }
  })
  for (const lang of ['en', 'pt', 'de']) {
    it(`${lang}: mismas claves, variables y párrafos que el español`, () => {
      expect(Object.keys(L[lang]).sort()).toEqual(Object.keys(es).sort())
      for (const k of Object.keys(es)) {
        expect(vars(L[lang][k]), k).toBe(vars(es[k]))
        expect(String(L[lang][k]).split('\n\n').length, k).toBe(String(es[k]).split('\n\n').length)
      }
    })
  }
  it('cubre las preguntas de la ayuda vieja (13) más las de alertas', () => {
    const all = HELP_GROUPS.flatMap(g => g.qs)
    expect(all.length).toBe(16)
    for (const q of ['fresh', 'ma', 'rsi', 'macd', 'calc', 'stop', 'cash', 'tramos', 'where', 'ai', 'free', 'alertsHow', 'alertsOld']) expect(all).toContain(q)
  })
  it('dice con exactitud dónde viven los datos, en lenguaje llano: cuenta y servidor, no el dispositivo', () => {
    const a = es['hlp.a.where']
    expect(a).toMatch(/servidor/)
    expect(a).toMatch(/Solo tú, con tu sesión iniciada/)
    expect(a).toMatch(/no en el dispositivo/)
    for (const w of ['posiciones', 'movimientos', 'los activos que sigues', 'alertas', 'capital']) expect(a).toContain(w)
    expect(a).not.toMatch(/lista de seguimiento/)
    expect(a).toMatch(/exportar/)
    expect(a).toMatch(/eliminar/i)
    // Las finanzas personales siguen en el dispositivo; la sincronización se
    // remite a la política de privacidad, sin prometer un cifrado que la copia
    // v1 (llave derivada de la licencia) no tiene.
    expect(a).toMatch(/finanzas personales siguen en tu dispositivo/)
    expect(a).toMatch(/Política de privacidad/)
    for (const d of Object.values(L)) expect(d['hlp.a.where']).not.toMatch(/cifrad|encrypt|criptograf|verschlüssel|no podemos leer|cannot read|não conseguimos|nicht lesen/i)
    // Sin jerga técnica (el detalle queda en la política de privacidad).
    for (const d of Object.values(L)) expect(d['hlp.a.where']).not.toMatch(/RLS|Supabase/)
  })
  it('las etiquetas de frescura que cita la ayuda son las que muestra la app, en cada idioma', () => {
    const app = { es: appEs, en: appEn, pt: appPt, de: appDe }
    for (const [lang, d] of Object.entries(L)) {
      const shown = Object.entries(app[lang]).filter(([k]) => k.startsWith('invest.hoy.fresh.'))
        .map(([, v]) => String(v).split(' · ')[0].replace('{n}', 'N'))
      const cited = [...d['hlp.a.fresh'].matchAll(/["„]([^"“]+)["“]/g)].map(m => m[1])
      expect(cited.length, lang).toBe(5)
      for (const c of cited) expect(shown, `${lang}: ${c}`).toContain(c)
    }
  })
  it('el buscador y "Vista completa" están debajo de las pestañas (como en el hub)', () => {
    const hub = read('../hub/InvestHub.jsx')
    expect(hub.indexOf('role="tablist"')).toBeLessThan(hub.indexOf('<ViewToggle'))
    expect(hub.indexOf('role="tablist"')).toBeLessThan(hub.indexOf('<TickerSearch'))
    const below = { es: 'debajo de las pestañas', en: 'below the tabs', pt: 'abaixo das abas', de: 'unter den Tabs' }
    for (const [lang, d] of Object.entries(L)) {
      for (const k of ['hlp.a.views', 'hlp.a.asset']) expect(d[k], `${lang} ${k}`).toContain(below[lang])
    }
  })
  it('alertas: cada 15 minutos y licencia para los avisos en cualquier dispositivo, no solo el teléfono', () => {
    for (const d of Object.values(L)) {
      expect(d['hlp.a.alertsHow']).toMatch(/15/)
      for (const k of ['hlp.a.alertsHow', 'hlp.a.free']) expect(d[k], k).not.toMatch(/teléfono|phone|celular|Telefon/)
    }
  })
  it('alertas: funcionan con la app cerrada y las de invest.moyiq.app no se trasladaron', () => {
    expect(es['hlp.a.alertsHow']).toMatch(/app esté cerrada/)
    expect(es['hlp.q.alertsOld']).toContain('invest.moyiq.app')
    expect(es['hlp.a.alertsOld']).toMatch(/^No se trasladaron/)
    expect(es['hlp.a.alertsOld']).toMatch(/solo en el navegador/)
  })
  it('sin IA para recomendar; gratis y educativo; pie educativo', () => {
    expect(es['hlp.a.ai']).toMatch(/^No\./)
    expect(es['hlp.a.free']).toMatch(/gratis/)
    expect(es['hlp.foot']).toBe('moyiq · Inversiones · análisis educativo · no es asesoría financiera.')
  })
  it('español neutro con "tú", sin exclamaciones ni emoji', () => {
    const vos = /(?<![\p{L}])(tenés|podés|querés|sabés|elegí|tocá|mirá|buscá|agregá|escribí|probá|hacé|usá|guardá|revisá|activá|creá|volvé|vos)(?![\p{L}])/iu
    for (const [k, v] of Object.entries(es)) expect(vos.test(v), k).toBe(false)
    for (const d of Object.values(L)) for (const [k, v] of Object.entries(d)) {
      expect(/!/.test(v), k).toBe(false)
      expect(/\p{Extended_Pictographic}/u.test(v), k).toBe(false)
    }
    // Alemán con "Sie".
    expect(de['hlp.intro']).toMatch(/Sie/)
  })
})

describe('Ayuda de Inversiones: pantalla', () => {
  it('un <details>/<summary> por pregunta, encabezados por grupo, contacto y pie', () => {
    const html = renderToStaticMarkup(h(HelpBody, { t: tFor(es), onClose: () => {} }))
    const n = HELP_GROUPS.reduce((a, g) => a + g.qs.length, 0)
    // Más "Lo básico" (Fase 1.4): un <details> por término del glosario, con su encabezado.
    expect(html.match(/<details/g)).toHaveLength(n + TERM_IDS.length)
    expect(html.match(/<summary>/g)).toHaveLength(n + TERM_IDS.length)
    expect(html.match(/<h3 /g)).toHaveLength(HELP_GROUPS.length + 1)
    expect(html).toContain(`href="mailto:${HELP_EMAIL}"`)
    expect(html).toContain(`aria-label="${es['hlp.close']}"`)
    expect(html).toContain('role="note"')
    // Párrafos separados.
    // Desde el 17-dic-2026 (Mercado dentro de la pestaña que era Siguiendo), 4 pestañas también sin la fase 3.
    expect(html).toContain('<p>Inversiones tiene cuatro pestañas.</p>')
  })
  it('en inglés no queda nada en español', () => {
    const html = renderToStaticMarkup(h(HelpBody, { t: tFor(en) }))
    expect(html).not.toMatch(/Inversiones|Cerrar|¿/)
  })
  it('el correo de soporte es el mismo en la ayuda y en Ajustes › Inversiones', async () => {
    const { SUPPORT_EMAIL } = await import('../settings/model.js')
    expect(HELP_EMAIL).toBe(SUPPORT_EMAIL)
  })
  it('se carga con lazy() desde el hub (no viaja en el chunk de Inversiones)', () => {
    const hub = read('../hub/InvestHub.jsx')
    expect(hub).toMatch(/lazy\(\(\) => import\('\.\.\/help\/InvestHelp\.jsx'\)\)/)
    expect(hub).not.toMatch(/from '\.\.\/help\//)
  })
})
