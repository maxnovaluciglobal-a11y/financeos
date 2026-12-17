// C-29 (revisión integral, 17-dic-2026): la hoja de avisos solo muestra de
// ejemplo el fin de la prueba a quien puede recibirlo.
import { describe, it, expect } from 'vitest'
import { pushExamples, PUSH_EXAMPLES, STARTER_PUSH_EXAMPLES, LOCAL_EXAMPLES } from './PushAsk.jsx'

describe('pushExamples (C-29)', () => {
  it('con la prueba en curso o disponible, el aviso de la prueba está', () => {
    expect(pushExamples({ pro: false, trialRelevant: true })).toEqual(STARTER_PUSH_EXAMPLES)
    expect(pushExamples({ pro: true, trialRelevant: true })).toEqual(PUSH_EXAMPLES)
  })
  it('Pro pagado o Starter que ya usó la prueba no lo ve', () => {
    expect(pushExamples({ pro: true, trialRelevant: false })).not.toContain('pushAsk.ex.trial')
    expect(pushExamples({ pro: false, trialRelevant: false })).toEqual(['pushAsk.ex.comeback'])
    expect(pushExamples({ source: 'invest', trialRelevant: false })).not.toContain('pushAsk.ex.trial')
  })
  it('la app de tienda sigue con sus avisos locales', () => {
    expect(pushExamples({ local: true })).toEqual(LOCAL_EXAMPLES)
  })
})
