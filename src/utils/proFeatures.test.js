// C-04 (17-dic-2026, decisión de Walter): una sola lista de lo que trae Pro.
// Antes había 5 (pantalla de planes, ProGate, oferta de la prueba, Ajustes/Más y
// "Tres cosas para probar en Pro") y ninguna coincidía. Si esta prueba falla, una
// pantalla volvió a escribir su propia lista: que use utils/proFeatures.js.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { es, en, pt, de } from '../i18n/withSections.js'
import { PRO_FEATURES, proFeatureKey, proFeatureShortKey, proFeatureKeys, proFeatureSummary } from './proFeatures.js'
import { TRIAL_FEATURES } from '../core/proTrial.js'
import { PRO_STEPS } from './proChecklist.js'

const DICTS = { es, en, pt, de }
// Marca mal escrita (armada en partes para no disparar brandName.test.js).
const BRAND_WRONG = new RegExp(['Moy' + 'iq', 'MOY' + ' IQ'].join('|'))
const SRC = fileURLToPath(new URL('..', import.meta.url))

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(js|jsx)$/.test(name) && !/\.test\.(js|jsx)$/.test(name)) out.push(p)
  }
  return out
}
const FILES = walk(SRC)

describe('lista única de Pro', () => {
  it('cada ítem tiene su texto completo y corto en los 4 idiomas, sin claves crudas', () => {
    for (const [lang, d] of Object.entries(DICTS)) {
      for (const id of PRO_FEATURES) {
        expect(typeof d[proFeatureKey(id)], `${lang} ${id}`).toBe('string')
        expect(typeof d[proFeatureShortKey(id)], `${lang} ${id} short`).toBe('string')
      }
      expect(typeof d['pro.feature.more'], lang).toBe('string')
      const extra = Object.keys(d).filter(k => k.startsWith('pro.feature.')
        && k !== 'pro.feature.more'
        && !PRO_FEATURES.some(id => k === proFeatureKey(id) || k === proFeatureShortKey(id)))
      expect(extra, `${lang}: pro.feature.* fuera de la lista`).toEqual([])
    }
  })

  it('los avisos del navegador no son Pro (Starter los tiene); las alertas de precio en el dispositivo sí', () => {
    expect(PRO_FEATURES).toContain('priceAlerts')
    for (const d of Object.values(DICTS)) {
      for (const id of PRO_FEATURES) expect(d[proFeatureKey(id)]).not.toMatch(/navegador|browser|Browser|notificaç|notificaci|Benachrichtigung/i)
    }
  })

  it('español neutro, sin voseo ni exclamaciones; marca en minúscula', () => {
    for (const id of PRO_FEATURES) {
      for (const k of [proFeatureKey(id), proFeatureShortKey(id)]) {
        expect(es[k]).not.toMatch(/\b(tenés|podés|querés|vos|probá|usá)\b|[¡!]/i)
        for (const d of Object.values(DICTS)) expect(d[k]).not.toMatch(BRAND_WRONG)
      }
    }
  })

  it('el resumen corto toma los primeros ítems y dice "y más"', () => {
    const t = (k) => es[k]
    expect(proFeatureSummary(t, 3)).toBe(`${es['pro.feature.sync.short']} · ${es['pro.feature.priceAlerts.short']} · ${es['pro.feature.pdf.short']} · ${es['pro.feature.more']}`)
    expect(proFeatureKeys(2)).toEqual(['pro.feature.sync', 'pro.feature.priceAlerts'])
  })

  it('la prueba y la lista "Tres cosas para probar en Pro" usan ids de la lista única', () => {
    for (const f of TRIAL_FEATURES) expect(PRO_FEATURES).toContain(f)
    for (const s of PRO_STEPS) expect(PRO_FEATURES).toContain(s.feature)
  })
})

describe('ninguna otra pantalla lista Pro por su cuenta', () => {
  const RETIRED = ['pro.gate.benefit.', 'proTrial.feature.', 'settings.upgrade.sub', 'licenseGate.planProDesc', 'proTrial.step.import']

  it('las claves de las listas viejas no existen en ningún diccionario', () => {
    for (const [lang, d] of Object.entries(DICTS)) {
      const left = Object.keys(d).filter(k => RETIRED.some(r => k === r || (r.endsWith('.') && k.startsWith(r))))
      expect(left, lang).toEqual([])
    }
  })

  it('ningún archivo de src/ las usa', () => {
    const offenders = FILES.filter(f => RETIRED.some(r => readFileSync(f, 'utf8').includes(r))).map(f => relative(SRC, f))
    expect(offenders).toEqual([])
  })

  it('las pantalla que dicen qué trae Pro toman la lista de utils/proFeatures.js', () => {
    for (const f of ['components/LicenseGate.jsx', 'components/ui/ProGate.jsx', 'components/ProTrialNotices.jsx', 'pages/Settings/UpgradeCard.jsx', 'pages/More/index.jsx']) {
      expect(readFileSync(join(SRC, f), 'utf8'), f).toMatch(/from '\.\.?\/(\.\.\/)*utils\/proFeatures\.js'/)
    }
    // ProGate ya no acepta una lista propia.
    expect(readFileSync(join(SRC, 'components/ui/ProGate.jsx'), 'utf8')).not.toMatch(/\bbenefits\s*=/)
  })

  it('ningún texto de la app enumera tres o más funciones de Pro fuera de pro.feature.*', () => {
    // Nombres de las funciones de Pro en español. Un texto que nombra tres o más es una
    // lista de Pro escrita a mano.
    const NAMES = [/sincronizaci[oó]n/i, /modo profesional/i, /cierre del mes/i, /herramientas? fiscal/i, /\bPDF\b/, /alertas de precio/i, /propiedades/i, /simulador de deudas/i]
    const offenders = Object.entries(es)
      .filter(([k]) => !k.startsWith('pro.feature.'))
      .filter(([, v]) => NAMES.filter(re => re.test(String(v))).length >= 3)
      .map(([k]) => k)
    expect(offenders).toEqual([])
  })
})

// La landing (repo hermano financeos-landing) lista los mismos ítems con el mismo
// texto en la tabla de planes. En CI el repo no está al lado: la prueba se salta.
const LANDING = fileURLToPath(new URL('../../../financeos-landing/', import.meta.url))
describe.skipIf(!existsSync(join(LANDING, 'index.html')))('la landing lista lo mismo que la app', () => {
  for (const [file, d] of [['index.html', es], ['en/index.html', en], ['de/index.html', de]]) {
    it(file, () => {
      const html = readFileSync(join(LANDING, file), 'utf8')
      // Desde el 25-dic-2026 la tarjeta resume y la lista completa va en la tabla plegada.
      const i = html.indexOf('<details class="pt">')
      const table = html.slice(i, html.indexOf('</details>', i))
      const CHECK = 'M5 12.5l4.5 4.5L19 7.5' // el tilde de «Incluido»
      const onlyPro = table.split('<tr>').filter(r => r.includes('scope="row"') && r.split(CHECK).length === 2)
      const items = onlyPro.map(r => r.match(/<th scope="row">([^<]+)<\/th>/)[1].replace(/&amp;/g, '&'))
      expect(items).toEqual(PRO_FEATURES.map(id => d[proFeatureKey(id)]))
    })
  }
})
