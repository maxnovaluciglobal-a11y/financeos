// Lectura de texto en el teléfono (3.4): detección del método, contrato
// { path } / { data }, errores y que nada usa la red.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { recognizeAvailable, recognizeText, recognizePickedImage, cleanOcrResult, ocrErrorCode, MAX_OCR_BYTES } from './ocr.js'

const fetchSpy = vi.fn()
beforeEach(() => { fetchSpy.mockClear(); vi.stubGlobal('fetch', fetchSpy) })
afterEach(() => { expect(fetchSpy).not.toHaveBeenCalled(); vi.unstubAllGlobals() })

function fakeWin({ methods = ['recognizeText'], native = true, impl } = {}) {
  const calls = []
  return {
    calls,
    Capacitor: {
      isNativePlatform: () => native,
      getPlatform: () => 'ios',
      isPluginAvailable: (n) => n === 'MoyiqNative',
      PluginHeaders: [{ name: 'MoyiqNative', methods: methods.map(name => ({ name, rtype: 'promise' })) }],
      nativePromise: (plugin, method, options) => { calls.push([plugin, method, options]); return impl ? impl(options) : Promise.resolve({ lines: [] }) },
    },
  }
}

describe('recognizeAvailable', () => {
  it('solo en la app y con el método en el binario', () => {
    expect(recognizeAvailable(fakeWin())).toBe(true)
    expect(recognizeAvailable(fakeWin({ methods: ['saveDocument'] }))).toBe(false)
    expect(recognizeAvailable(fakeWin({ native: false }))).toBe(false)
    expect(recognizeAvailable({})).toBe(false)
  })
})

describe('recognizeText', () => {
  it('manda { path } y limpia la respuesta', async () => {
    const win = fakeWin({ impl: () => Promise.resolve({ lines: [{ text: '15/11', confidence: 0.9, top: 0.3065, left: 0.0608, width: 0.1, height: 0.02 }, { text: '  ' }], imageWidth: 1170 }) })
    const lines = await recognizeText('file:///tmp/a.jpg', win)
    expect(win.calls).toEqual([['MoyiqNative', 'recognizeText', { path: 'file:///tmp/a.jpg' }]])
    expect(lines).toEqual([{ text: '15/11', top: 0.3065, left: 0.0608, width: 0.1, height: 0.02 }])
  })
  it('una imagen elegida viaja como data URL ({ data }), sin red', async () => {
    const win = fakeWin()
    await recognizePickedImage({ size: 10 }, win, async () => 'data:image/png;base64,AAAA')
    expect(win.calls[0][2]).toEqual({ data: 'data:image/png;base64,AAAA' })
    await expect(recognizePickedImage({ size: MAX_OCR_BYTES + 1 }, win, async () => '')).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' })
  })
  it('errores del plugin con código; "not implemented" = app anterior', async () => {
    for (const [err, code] of [[{ code: 'no_text' }, 'no_text'], [{ code: 'unavailable' }, 'unavailable'], [{ message: 'Method not implemented.' }, 'UNIMPLEMENTED'], [{ code: 'UNIMPLEMENTED' }, 'UNIMPLEMENTED'], [{ message: 'boom' }, 'unknown']]) {
      expect(ocrErrorCode(err)).toBe(code)
      await expect(recognizeText('/a.png', fakeWin({ impl: () => Promise.reject(err) }))).rejects.toMatchObject({ code })
    }
    await expect(recognizeText('/a.png', fakeWin({ methods: [] }))).rejects.toMatchObject({ code: 'UNIMPLEMENTED' })
  })
  it('coordenadas fuera de 0–1 se acotan', () => {
    expect(cleanOcrResult({ lines: [{ text: 'x', top: -1, left: 2 }] })).toEqual([{ text: 'x', top: 0, left: 1, width: undefined, height: undefined }])
  })
})
