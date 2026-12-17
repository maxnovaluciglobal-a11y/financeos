import { describe, it, expect } from 'vitest'
import {
  cleanShareText, isShareRoute, parseShare, shareCleanUrl, stashShare, takeShare, captureShare,
  SHARE_KEY, SHARE_TTL_MS, MAX_SHARE_TEXT,
} from './shareIntake.js'
import { parseTransactionText } from './smsParser.js'

function memStore() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)) },
    removeItem: (k) => { m.delete(k) },
    _m: m,
  }
}

describe('shareIntake · "Compartir a moyiq" (P4)', () => {
  it('reconoce solo la ruta /app/share', () => {
    expect(isShareRoute('/app/share')).toBe(true)
    expect(isShareRoute('/app/share/')).toBe(true)
    expect(isShareRoute('/app/')).toBe(false)
    expect(isShareRoute('/app/shared')).toBe(false)
    expect(isShareRoute('/share')).toBe(false)
  })

  it('limpia control y bidi, conserva saltos de línea y corta en el máximo', () => {
    expect(cleanShareText('Compra\u202E $5.000\r\nen  Lider\u0000')).toBe('Compra $5.000\nen Lider')
    expect(cleanShareText(null)).toBe('')
    expect(Array.from(cleanShareText('x'.repeat(5000))).length).toBe(MAX_SHARE_TEXT)
  })

  it('une title, text y url sin repetir', () => {
    expect(parseShare('?text=Compra%20por%20%2412.990%20en%20Lider').text).toBe('Compra por $12.990 en Lider')
    expect(parseShare('?title=Banco&text=Compra%20%245.000').text).toBe('Banco\nCompra $5.000')
    expect(parseShare('?text=mira%20https%3A%2F%2Fx.cl&url=https%3A%2F%2Fx.cl').text).toBe('mira https://x.cl')
    expect(parseShare('').text).toBe('')
  })

  it('el texto compartido lo interpreta el mismo parser del "+" (smsParser)', () => {
    const { text } = parseShare('?text=' + encodeURIComponent('BancoEstado: Compra por $12.990 en LIDER 05/10/2026'))
    const r = parseTransactionText(text)
    expect(r?.amount).toBe(12990)
  })

  it('la URL limpia vuelve a /app/ y conserva otros parámetros', () => {
    expect(shareCleanUrl('https://app.moyiq.app/app/share?text=hola&title=x')).toBe('/app/')
    expect(shareCleanUrl('https://app.moyiq.app/app/share?text=hola&demo=true')).toBe('/app/?demo=true')
  })

  it('se toma una sola vez y caduca', () => {
    const s = memStore()
    stashShare({ text: 'Compra $5.000' }, s, 1000)
    expect(takeShare(s, 2000)).toEqual({ text: 'Compra $5.000' })
    expect(takeShare(s, 2000)).toBeNull()
    stashShare({ text: 'viejo' }, s, 0)
    expect(takeShare(s, SHARE_TTL_MS + 1)).toBeNull()
    s.setItem(SHARE_KEY, '{roto')
    expect(takeShare(s, 1)).toBeNull()
  })

  it('captureShare guarda, limpia la URL y no hace nada fuera de /app/share', () => {
    const s = memStore()
    const calls = []
    const history = { state: null, replaceState: (_st, _t, url) => calls.push(url) }
    const location = { pathname: '/app/share', search: '?text=Compra%20%245.000', href: 'https://app.moyiq.app/app/share?text=Compra%20%245.000' }
    expect(captureShare({ location, history, storage: s, now: 10 })).toEqual({ text: 'Compra $5.000' })
    expect(calls).toEqual(['/app/'])
    expect(takeShare(s, 20)).toEqual({ text: 'Compra $5.000' })

    const other = { pathname: '/app/', search: '?text=x', href: 'https://app.moyiq.app/app/?text=x' }
    expect(captureShare({ location: other, history, storage: s })).toBeNull()
    expect(s._m.size).toBe(0)
  })

  it('sin texto igual abre el "+" (registro vacío)', () => {
    const s = memStore()
    const location = { pathname: '/app/share', search: '', href: 'https://app.moyiq.app/app/share' }
    captureShare({ location, history: null, storage: s, now: 1 })
    expect(takeShare(s, 2)).toEqual({ text: '' })
  })
})
