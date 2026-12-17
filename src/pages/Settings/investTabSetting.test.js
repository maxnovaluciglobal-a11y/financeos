// Decisión 10 (parte barra, 18-dic-2026): al encender Inversiones se pregunta
// una vez "¿Quieres Inversiones en la barra de abajo?" (Sí / Ahora no) y la
// respuesta se puede cambiar en Ajustes › Funciones.
import { describe, it, expect, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { es, en, pt, de } from '../../i18n/withSections.js'

vi.mock('../../components/ui/Sheet.jsx', () => ({ default: ({ children }) => h('div', null, children) }))
const { InvestTabSetting, InvestTabAsk } = await import('./FeaturesScreen.jsx')
const t = (k) => k

describe('Inversiones en la barra de abajo (decisión 10)', () => {
  it('la hoja pregunta con Sí y Ahora no', () => {
    const html = renderToStaticMarkup(h(InvestTabAsk, { open: true, onClose() {}, onAnswer() {}, t }))
    expect(html).toContain('invest-tab-ask')
    for (const k of ['settings.features.investTab.ask', 'settings.features.investTab.yes', 'settings.features.investTab.notNow']) expect(html).toContain(k)
  })
  it('Ajustes ya no pregunta en línea: sin respuesta, el interruptor queda apagado', () => {
    const html = renderToStaticMarkup(h(InvestTabSetting, { settings: {}, updateSettings() {}, t }))
    expect(html).not.toContain('invest-tab-ask')
    expect(html).toContain('aria-checked="false"')
  })
  it('con respuesta (sí o no), queda un interruptor para cambiarla', () => {
    for (const v of [true, false]) {
      const html = renderToStaticMarkup(h(InvestTabSetting, { settings: { investTab: v }, updateSettings() {}, t }))
      expect(html).not.toContain('invest-tab-ask')
      expect(html).toContain('settings.features.investTab')
      expect(html).toContain(`aria-checked="${v}"`)
    }
  })
  it('la pregunta y el interruptor en los 4 idiomas, sin voseo', () => {
    for (const d of [es, en, pt, de]) for (const k of ['settings.features.investTab', 'settings.features.investTab.sub', 'settings.features.investTab.ask', 'settings.features.investTab.yes', 'settings.features.investTab.notNow']) expect(d[k], k).toBeTruthy()
    expect(es['settings.features.investTab.ask']).toBe('¿Quieres Inversiones en la barra de abajo?')
  })
})
