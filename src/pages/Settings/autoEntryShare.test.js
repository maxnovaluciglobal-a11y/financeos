// "Compartir un mensaje" en Ajustes › Registro automático: la app de iOS 1.0.2
// trae la Share Extension; se reconoce por MoyiqNative.recognizeText (Fase 3),
// que en iOS no existe antes. Sin él queda el texto de copiar y pegar.
import { describe, it, expect } from 'vitest'
import { es, en, pt, de } from '../../i18n/withSections.js'
import { shareBodyKey } from './AutoEntryScreen.jsx'

const iosWin = (methods) => ({
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => 'ios',
    isPluginAvailable: (n) => n === 'MoyiqNative' && !!methods,
    PluginHeaders: methods ? [{ name: 'MoyiqNative', methods: methods.map(name => ({ name })) }] : [],
  },
})

describe('Compartir a moyiq: texto por plataforma', () => {
  it('web y Android: el texto general', () => {
    expect(shareBodyKey('web', {})).toBe('auto.share.body')
    expect(shareBodyKey('android', iosWin(null))).toBe('auto.share.body')
  })
  it('iOS 1.0.2+ (MoyiqNative.recognizeText): cómo compartir desde WhatsApp, Mensajes o Fotos', () => {
    expect(shareBodyKey('ios', iosWin(['recognizeText']))).toBe('auto.share.iosApp')
  })
  it('iOS anterior, sin MoyiqNative o sin el método: copiar y pegar', () => {
    expect(shareBodyKey('ios', iosWin(null))).toBe('auto.share.ios')
    expect(shareBodyKey('ios', iosWin(['saveDocument']))).toBe('auto.share.ios')
  })
  it('los textos existen en los 4 idiomas, sin voseo y con moyiq en minúscula', () => {
    for (const d of [es, en, pt, de]) for (const k of ['auto.share.body', 'auto.share.ios', 'auto.share.iosApp']) expect(d[k], k).toBeTruthy()
    for (const d of [es, en, pt, de]) expect(d['auto.share.iosApp']).toMatch(/moyiq/)
    expect(es['auto.share.iosApp']).not.toMatch(/\b(tocá|elegí|revisás|guardás|podés)\b/)
    expect(es['auto.share.iosApp']).toMatch(/WhatsApp, Mensajes o Fotos/)
  })
})
