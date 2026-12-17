// Glosario único (F-1): términos canónicos en los 4 idiomas y sinónimos
// retirados fuera de los diccionarios (benchmark/05-coherencia-360.md §4).
import { describe, it, expect } from 'vitest'
import { es } from './withSections.js'
import { en } from './withSections.js'
import { pt } from './withSections.js'
import { de } from './withSections.js'
import { GLOSSARY, RETIRED, PENDING_INVEST_VIEW, term } from './glossary.js'
import assetEs from '../pages/Investments/asset/strings.es.js'
import assetEn from '../pages/Investments/asset/strings.en.js'
import assetPt from '../pages/Investments/asset/strings.pt.js'
import assetDe from '../pages/Investments/asset/strings.de.js'
import essEs from '../pages/Investments/esencial/strings.es.js'
import essEn from '../pages/Investments/esencial/strings.en.js'
import essPt from '../pages/Investments/esencial/strings.pt.js'
import essDe from '../pages/Investments/esencial/strings.de.js'
import { es as pfEs } from '../pages/Investments/portfolio/text.es.js'
import { en as pfEn } from '../pages/Investments/portfolio/text.en.js'
import { pt as pfPt } from '../pages/Investments/portfolio/text.pt.js'
import { de as pfDe } from '../pages/Investments/portfolio/text.de.js'
import flEs from '../pages/Investments/follow/strings.es.js'
import flEn from '../pages/Investments/follow/strings.en.js'
import flPt from '../pages/Investments/follow/strings.pt.js'
import flDe from '../pages/Investments/follow/strings.de.js'
import planEs from '../pages/Investments/planificar/strings.es.js'
import planEn from '../pages/Investments/planificar/strings.en.js'
import planPt from '../pages/Investments/planificar/strings.pt.js'
import planDe from '../pages/Investments/planificar/strings.de.js'
import hlpEs from '../pages/Investments/help/strings.es.js'
import hlpEn from '../pages/Investments/help/strings.en.js'
import hlpPt from '../pages/Investments/help/strings.pt.js'
import hlpDe from '../pages/Investments/help/strings.de.js'
import isEs from '../pages/Investments/settings/strings.es.js'
import isEn from '../pages/Investments/settings/strings.en.js'
import isPt from '../pages/Investments/settings/strings.pt.js'
import isDe from '../pages/Investments/settings/strings.de.js'

const DICTS = { es, en, pt, de }
const LANGS = ['es', 'en', 'pt', 'de']
// Los diccionarios por módulo de Inversiones (ficha, vista esencial,
// Portafolio, Siguiendo, Planificar, Ayuda y Ajustes › Inversiones) también
// cuentan: la misma cifra no puede tener dos nombres.
const MODULE_DICTS = {
  es: [assetEs, essEs, pfEs, flEs, planEs, hlpEs, isEs],
  en: [assetEn, essEn, pfEn, flEn, planEn, hlpEn, isEn],
  pt: [assetPt, essPt, pfPt, flPt, planPt, hlpPt, isPt],
  de: [assetDe, essDe, pfDe, flDe, planDe, hlpDe, isDe],
}
const ALL = Object.fromEntries(LANGS.map(l => [l, Object.assign({}, ...MODULE_DICTS[l], DICTS[l])]))

// Lo que hoy viola un sinónimo retirado, como 'lang:clave'.
function violations() {
  const out = new Set()
  for (const r of RETIRED) {
    for (const [k, v] of Object.entries(ALL[r.lang])) {
      if (r.scope && !r.scope.some(p => k.startsWith(p))) continue
      if (r.re.test(String(v))) out.add(`${r.lang}:${k}`)
    }
  }
  return out
}

describe('glosario único', () => {
  it('cada término está en los 4 idiomas', () => {
    const bad = Object.entries(GLOSSARY).filter(([, t]) => LANGS.some(l => typeof t[l] !== 'string' || !t[l].trim()) || !t.def).map(([id]) => id)
    expect(bad).toEqual([])
  })

  it('el portugués no es una copia del español (salvo cognados marcados)', () => {
    const bad = Object.entries(GLOSSARY).filter(([, t]) => t.pt === t.es && !t.cognate).map(([id]) => id)
    expect(bad).toEqual([])
  })

  it('las claves dueñas de un término lo usan en cada idioma', () => {
    const bad = []
    for (const [id, t] of Object.entries(GLOSSARY)) {
      for (const key of t.keys || []) {
        for (const l of LANGS) {
          const v = DICTS[l][key]
          if (typeof v !== 'string' || !v.toLowerCase().includes(t[l].toLowerCase())) bad.push(`${id} → ${l}:${key}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('ningún diccionario usa un sinónimo retirado', () => {
    const found = [...violations()].filter(x => !PENDING_INVEST_VIEW.has(x)).sort()
    expect(found).toEqual([])
  })

  it('la lista de pendientes de Inversiones solo baja (trinquete)', () => {
    const v = violations()
    const fixed = [...PENDING_INVEST_VIEW].filter(x => !v.has(x)).sort()
    expect(fixed).toEqual([])
  })

  it('UX-N2: "Disponible del mes" explica los fijos por pagar en los 4 idiomas, con el monto y sin voseo', () => {
    for (const l of LANGS) {
      expect(DICTS[l]['home.kpi.pendingFixed'], l).toContain('{v}')
      expect(DICTS[l]['home.kpi.leftSub'].toLowerCase(), l).toContain(GLOSSARY.fijosPorPagar[l].toLowerCase())
    }
    expect(GLOSSARY.disponibleMes.def).toMatch(/fijos por pagar/)
    const esKeys = ['home.kpi.pendingFixed', 'home.kpi.leftSub', 'rec.pending.noteInc', 'rec.mov.pendingSubDeducted', 'goals.available.pendingFixed', 'reading.pendingOne', 'reading.pendingMany']
    for (const k of esKeys) {
      expect(es[k], k).toBeTypeOf('string')
      expect(es[k], k).not.toMatch(/\b(podés|tenés|querés|vos|revisá|mirá|pagá)\b/i)
      for (const l of ['en', 'pt', 'de']) expect(DICTS[l][k], `${l}:${k}`).toBeTypeOf('string')
    }
    expect(Object.values(Object.fromEntries(esKeys.map(k => [k, de[k]]))).filter(v => /\b(du|dein\w*|dich|dir)\b/i.test(v))).toEqual([])
  })

  it('la Ayuda y Ajustes › Inversiones entran en el control (sin "lista de seguimiento")', () => {
    for (const l of LANGS) for (const d of [MODULE_DICTS[l][5], MODULE_DICTS[l][6]]) expect(Object.keys(d).length).toBeGreaterThan(10)
    expect(hlpEs['hlp.a.where']).toContain('los activos que sigues')
    expect(hlpEn['hlp.a.where']).toContain('the assets you follow')
    expect(hlpPt['hlp.a.where']).toContain('os ativos que você segue')
    expect(hlpDe['hlp.a.where']).toContain('die Werte, die Sie verfolgen')
    for (const r of RETIRED.filter(x => /seguimiento|acompanhamento|Beobachtungsliste|watchlist/i.test(x.re.source))) {
      for (const d of [MODULE_DICTS[r.lang][5], MODULE_DICTS[r.lang][6]]) for (const v of Object.values(d)) expect(r.re.test(String(v)), v).toBe(false)
    }
  })

  it('Finanzas dice "Apartado para invertir"; "Para invertir" a secas queda para Inversiones (17-dic-2026)', () => {
    // Diccionario principal (lado Finanzas): ninguna cadena usa el nombre
    // corto fuera del compuesto canónico.
    const bare = { es: /(^|[^o] )para invertir/i, en: /(^|[^e] )to invest\b/i, pt: /(^|[^o] )para investir/i, de: /(^|[^„ ])Zum Investieren(?! zurückgelegt)/ }
    const bad = []
    for (const l of LANGS) {
      for (const k of ['qa.setAside.invest', 'home.setAside.split', 'home.setAside.explain', 'csv.setAside.invest']) {
        const v = String(DICTS[l][k]).replace(GLOSSARY.apartadoInvertir[l], '')
        if (bare[l].test(v)) bad.push(`${l}:${k}`)
      }
    }
    expect(bad).toEqual([])
    expect(DICTS.es['qa.setAside.invest']).toBe('Apartado para invertir')
    // Inversiones conserva su nombre.
    expect(planEs['plan.hero.label']).toBe('Para invertir')
  })

  it('term() da el canónico y cae al español', () => {
    expect(term('disponibleMes', 'pt')).toBe('Disponível do mês')
    expect(term('apartar', 'xx')).toBe('Apartar')
    expect(term('nope', 'es')).toBe('nope')
  })

  it('Portafolio en alemán trata de "Sie", como el resto de la app', () => {
    const noVars = (v) => String(v).replace(/\{\w+\}/g, '')
    expect(Object.entries(pfDe).filter(([, v]) => /\b(du|dein\w*|dich|dir)\b/i.test(noVars(v))).map(([k]) => k)).toEqual([])
  })
})
