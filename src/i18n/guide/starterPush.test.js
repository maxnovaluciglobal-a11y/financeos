// Textos de los avisos push para Starter web (12-dic-2026): existen en los 4
// idiomas, sin voseo, y el ejemplo de la hoja de pre-permiso es el mismo texto
// que manda send-lifecycle-push.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { COMEBACK_TEXT } from '../../../supabase/functions/send-lifecycle-push/lifecyclePushLogic.ts'
import ES from './strings.es.js'
import EN from './strings.en.js'
import PT from './strings.pt.js'
import DE from './strings.de.js'

const GUIDE = { es: ES, en: EN, pt: PT, de: DE }
const pushAskSrc = readFileSync(new URL('../../components/PushAsk.jsx', import.meta.url), 'utf8')

describe('push para Starter web', () => {
  it.each(Object.keys(GUIDE))('%s: ejemplos y descripción de Primeros pasos', (lang) => {
    const g = GUIDE[lang]
    for (const k of ['pushAsk.ex.comeback.title', 'pushAsk.ex.comeback.time', 'pushAsk.ex.comeback.body', 'steps.alerts.descStarter']) {
      expect(g[k], k).toBeTruthy()
    }
    expect(g['pushAsk.ex.comeback.body']).toBe(COMEBACK_TEXT[lang])
  })

  it.each(['es', 'en', 'pt', 'de'])('%s: texto de Ajustes para Starter', async (lang) => {
    const src = readFileSync(new URL(`../${lang}.js`, import.meta.url), 'utf8')
    expect(src).toMatch(/"settings\.push\.channel\.sendsStarter": "[^"]+"/)
  })

  it('sin voseo ni exclamaciones; alemán con Sie', () => {
    const es = [ES['steps.alerts.descStarter'], ES['pushAsk.ex.comeback.body']].join(' ')
    expect(es).not.toMatch(/\b(abrís|tenés|podés|querés|empezás)\b|[!¡]/)
    expect(DE['steps.alerts.descStarter']).toMatch(/\bSie\b/)
  })

  it('la hoja usa los ejemplos de Starter cuando no hay licencia', () => {
    expect(pushAskSrc).toMatch(/STARTER_PUSH_EXAMPLES = \['pushAsk\.ex\.comeback', 'pushAsk\.ex\.trial'\]/)
    expect(pushAskSrc).toMatch(/pro \? PUSH_EXAMPLES : STARTER_PUSH_EXAMPLES/)
    expect(pushAskSrc).toMatch(/pro: hasProEntitlement\(\)/)
  })
})
