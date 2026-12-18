// Estado vacío "Todavía no invierto" (benchmark 18-dic-2026, Fase 1.5).
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import StartEmpty, { goToStartGoal } from './StartEmpty.jsx'
import { takeGoalDraft, queueGoalDraft } from '../../../utils/goalDraft.js'
import es from '../i18n/strings.es.js'
import en from '../i18n/strings.en.js'
import pt from '../i18n/strings.pt.js'
import de from '../i18n/strings.de.js'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')

describe('StartEmpty', () => {
  it('dice para qué sirve y ofrece primera compra, ejemplo y "Todavía no invierto"; importar queda como enlace', () => {
    const html = renderToStaticMarkup(h(StartEmpty, { onFirstBuy() {}, onSample() {}, onImport() {} }))
    for (const k of ['invest.start.title', 'invest.start.first', 'invest.hoy.empty.sample', 'invest.start.notYet']) expect(html).toContain(es[k])
    expect(html).toContain('moyiq no compra ni vende nada')
    expect(html).toContain('Importar archivo')
    expect(html.indexOf(es['invest.start.first'])).toBeLessThan(html.indexOf(es['invest.start.notYet']))
  })
  it('"Todavía no invierto" lleva a Metas con el nombre escrito y sin monto', () => {
    const nav = vi.fn()
    goToStartGoal((k) => es[k], nav)
    expect(nav).toHaveBeenCalledWith('goals')
    expect(takeGoalDraft()).toEqual({ name: 'Para empezar a invertir' })
    expect(takeGoalDraft()).toBe(null) // se lee una sola vez
    queueGoalDraft({ name: '  ' })
    expect(takeGoalDraft()).toBe(null)
  })
  it('sin consejos: los textos no dicen qué comprar, cuánto ni cuándo', () => {
    const advice = /(deberías|te conviene|recomendamos|you should|we recommend|você deveria|sollten Sie|wir empfehlen)/i
    for (const d of [es, en, pt, de]) for (const [k, v] of Object.entries(d)) if (k.startsWith('invest.start.')) expect(advice.test(v), k).toBe(false)
    expect(es['invest.start.notYetSub']).toMatch(/El monto lo eliges tú/)
  })
  it('Resumen usa StartEmpty sin posiciones y Metas abre el alta corta con el borrador', () => {
    expect(read('./Hoy.jsx')).toMatch(/<StartEmpty onFirstBuy=\{\(\) => intent\('trade'\)\}/)
    const goals = read('../../Goals/index.jsx')
    expect(goals).toMatch(/takeGoalDraft\(\)/)
    expect(goals).toMatch(/setFlow\(\{ step: 1, draft: \{ name: d\.name, target: ''/)
  })
})
