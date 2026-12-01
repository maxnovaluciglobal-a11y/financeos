// Pagos fijos con dos pestañas (decisión de Walter, 1-dic-2026): Pagos fijos y
// Suscripciones. Pestaña en history.state, edición desde la regla espejo, el
// resumen "Incluye n suscripciones" y el alias en App/Demo.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tabFromState, withTab, subIdToEdit, REC_TABS } from './recTabs.js'
import { activeSubsSummary, toMonthly } from '../Subscriptions/subsList.js'
import { REC_TAB_KEY } from '../../components/layout/navConfig.js'
import { interpolate } from '../../i18n/translate.js'
import { es } from '../../i18n/es.js'
import { en } from '../../i18n/en.js'
import { pt } from '../../i18n/pt.js'
import { de } from '../../i18n/de.js'

const SRC = join(__dirname, '../..')
const DICTS = { es, en, pt, de }

describe('pestaña en history.state', () => {
  it('dos pestañas; sin estado guardado, la pedida o Pagos fijos', () => {
    expect(REC_TABS).toEqual(['fixed', 'subs'])
    expect(tabFromState(null)).toBe('fixed')
    expect(tabFromState({ fosPage: 'recurring' })).toBe('fixed')
    expect(tabFromState({ fosPage: 'recurring' }, 'subs')).toBe('subs')
    expect(tabFromState({ [REC_TAB_KEY]: 'subs' })).toBe('subs')
    expect(tabFromState({ [REC_TAB_KEY]: 'basura' }, 'fixed')).toBe('fixed')
  })

  it('lo guardado manda sobre lo pedido (recarga y atrás vuelven a donde estabas)', () => {
    expect(tabFromState({ [REC_TAB_KEY]: 'fixed' }, 'subs')).toBe('fixed')
  })

  it('withTab conserva el resto de la entrada (fosPage, fosDepth, fosFrom)', () => {
    const st = { fosPage: 'recurring', fosDepth: 1, fosFrom: 'more' }
    expect(withTab(st, 'subs')).toEqual({ ...st, [REC_TAB_KEY]: 'subs' })
    expect(st[REC_TAB_KEY]).toBeUndefined() // no muta
    expect(withTab(null, 'fixed')).toEqual({ [REC_TAB_KEY]: 'fixed' })
    expect(withTab(st, 'otra')).toEqual(st)
  })

  it('la clave no parece una subpantalla de Ajustes (atrás de Android no la confunde)', () => {
    expect(/^fos\w*Sub$/.test(REC_TAB_KEY)).toBe(false)
  })
})

describe('regla espejo de una suscripción', () => {
  it('se edita en la pestaña Suscripciones; una deuda o una regla propia, no', () => {
    expect(subIdToEdit({ id: 'rs-1', source: 'subscription', sourceId: '1' })).toBe('1')
    expect(subIdToEdit({ id: 'rd-1', source: 'debt', sourceId: '1' })).toBeNull()
    expect(subIdToEdit({ id: 'r', source: 'manual' })).toBeNull()
    expect(subIdToEdit(null)).toBeNull()
  })
})

describe('resumen "Incluye n suscripciones por $X/mes"', () => {
  const subs = [
    { id: 'a', amount: 10, frequency: 'monthly', status: 'active' },
    { id: 'b', amount: 120, frequency: 'annual', status: 'active' },
    { id: 'c', amount: 99, frequency: 'monthly', status: 'inactive' },
  ]
  it('cuenta solo las activas y suma su equivalente mensual', () => {
    expect(activeSubsSummary(subs)).toEqual({ n: 2, monthly: 10 + toMonthly(120, 'annual') })
    expect(activeSubsSummary([])).toEqual({ n: 0, monthly: 0 })
    expect(activeSubsSummary(null)).toEqual({ n: 0, monthly: 0 })
  })

  it('la frase y la pestaña en los 4 idiomas, con el número y el monto', () => {
    for (const [lang, d] of Object.entries(DICTS)) {
      const t = (k, v) => interpolate(d[k], v)
      const many = t('rec.subsLine.many', { n: 4, v: '$ 30' })
      expect(many, lang).toContain('4')
      expect(many, lang).toContain('$ 30')
      expect(t('rec.subsLine.one', { n: 1, v: '$ 9' }), lang).toContain('1')
      expect(t('rec.tab.subs', { n: 4 }), lang).toMatch(/· 4$/)
      expect(d['rec.subsLine.view'], lang).toBeTruthy()
      // El nombre accesible de "Ver" contiene el texto visible.
      expect(d['rec.page.viewSubs'].toLowerCase(), lang).toContain(d['rec.subsLine.view'].toLowerCase())
    }
    expect(interpolate(es['rec.subsLine.many'], { n: 4, v: '$30' })).toBe('Incluye 4 suscripciones por $30/mes')
  })

  it('subtítulo de Pagos fijos: 8 palabras o menos y menciona las suscripciones', () => {
    const word = { es: 'suscripciones', en: 'subscriptions', pt: 'assinaturas', de: 'Abos' }
    for (const [lang, d] of Object.entries(DICTS)) {
      expect(d['rec.sub'].split(/\s+/).length, lang).toBeLessThanOrEqual(8)
      expect(d['rec.sub'], lang).toContain(word[lang])
    }
  })
})

describe("alias 'subscriptions' en App y Demo", () => {
  it('las dos dibujan Pagos fijos con la pestaña Suscripciones y ya no cargan la página aparte', () => {
    for (const f of ['App.jsx', 'demo/DemoShell.jsx']) {
      const src = readFileSync(join(SRC, f), 'utf8')
      expect(src, f).toMatch(/case 'subscriptions':\s*return <Recurring setPage=\{setPage\} initialTab="subs" \/>/)
      expect(src, f).not.toMatch(/pages\/Subscriptions\/index\.jsx/)
    }
  })
})
