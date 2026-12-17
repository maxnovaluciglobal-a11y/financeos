// Decisión 6 (18-dic-2026): la lista de Starter nunca promete algo que abre Pro,
// y cada ítem tiene texto en los 4 idiomas.
import { describe, it, expect } from 'vitest'
import { STARTER_FEATURES } from './starterFeatures.js'
import { PRO_FEATURES } from './proFeatures.js'
import es from '../components/proTrial/ui.es.js'
import en from '../components/proTrial/ui.en.js'
import pt from '../components/proTrial/ui.pt.js'
import de from '../components/proTrial/ui.de.js'

describe('Starter sigue gratis', () => {
  it('nada de la lista de Starter está en la lista de Pro', () => {
    for (const id of STARTER_FEATURES) expect(PRO_FEATURES).not.toContain(id)
  })
  it.each([['es', es], ['en', en], ['pt', pt], ['de', de]])('%s: promesa, enlace, lista y «Cómo cancelar»', (_l, d) => {
    for (const k of ['starter.promise', 'starter.seeIncluded', 'starter.hideIncluded', 'proTrial.cancel.label', 'proTrial.cancel.body', 'proTrial.cancel.bodyNoDate']) expect(d[k], k).toBeTruthy()
    for (const id of STARTER_FEATURES) expect(d[`starter.feature.${id}`], id).toBeTruthy()
    expect(d['proTrial.cancel.body']).toContain('{date}')
  })
  it('español neutro, sin voseo', () => {
    const txt = Object.values(es).join(' ')
    expect(txt).not.toMatch(/\b(tenés|podés|querés|sabés|usás|anotá|probá|creá)\b/i)
  })
})
