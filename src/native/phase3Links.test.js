// Fase 3 (3.1 y 3.3): enlaces de los accesos directos, los widgets y lo
// compartido con imagen. Contrato con la app nativa (iOS y Android):
//   moyiq://add?type=expense|income   → el "+" con ese tipo, sin aviso
//   moyiq://page/<id>                 → la pantalla (recurring = Pagos fijos)
//   moyiq://share?image=<ruta>        → el "+" con la imagen a la vista
// y en la PWA /app/add?type=… y /app/?page=recurring.
import { describe, it, expect } from 'vitest'
import { parseNativeUrl } from './nativeLinks.js'
import { pageFromSearch } from '../utils/deepLink.js'
import { addRouteSearch, parseIntake, captureIntake, takeIntake, isBareShortcut } from '../utils/autoEntry.js'
import { cleanImageRef, parseShare, captureShare, takeShare, MAX_IMAGE_REF } from '../utils/shareIntake.js'
import { imageSrc } from '../components/SharedImage.jsx'

const path = (u) => parseNativeUrl(u)?.path
const intakeOf = (p) => parseIntake(new URL(p, 'https://x').search, { today: '2026-12-18' })

function memStore() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

describe('moyiq://add?type= (acceso directo y botón + del widget)', () => {
  it('expense e income abren el "+" con ese tipo y fuente shortcut', () => {
    expect(path('moyiq://add?type=expense')).toBe('/app/?add=gasto&fuente=shortcut')
    expect(path('moyiq://add?type=income')).toBe('/app/?add=ingreso&fuente=shortcut')
    expect(path('moyiq://add?type=INCOME')).toBe('/app/?add=ingreso&fuente=shortcut')
    expect(isBareShortcut(intakeOf(path('moyiq://add?type=income')))).toBe(true)
    expect(intakeOf(path('moyiq://add?type=income')).type).toBe('income')
  })
  it('un tipo desconocido es gasto', () => {
    expect(path('moyiq://add?type=zzz')).toBe('/app/?add=gasto&fuente=shortcut')
  })
  it('con monto sigue siendo el alta con aviso (fuente app)', () => {
    expect(path('moyiq://add?type=expense&monto=12500')).toBe('/app/?add=gasto&monto=12500&fuente=app')
    expect(isBareShortcut(intakeOf(path('moyiq://add?type=expense&monto=12500')))).toBe(false)
  })
  it('las formas de antes no cambian', () => {
    expect(path('moyiq://add?monto=12500&comercio=Lider')).toBe('/app/?add=gasto&monto=12500&comercio=Lider&fuente=app')
    expect(path('moyiq://add/ingreso?monto=5')).toBe('/app/?add=ingreso&monto=5&fuente=app')
    expect(path('moyiq://add?add=ingreso')).toBe('/app/?add=ingreso&fuente=app')
  })
  it('el enlace universal /app/add también', () => {
    expect(path('https://app.moyiq.app/app/add?type=income')).toBe('/app/?add=ingreso&fuente=shortcut')
  })
  it('nunca otro sitio ni parámetros extra', () => {
    expect(path('moyiq://add?type=expense&evil=1&next=https://x.com')).toBe('/app/?add=gasto&fuente=shortcut')
  })
})

describe('moyiq://page/<id>', () => {
  it('Pagos fijos y otras pantallas conocidas', () => {
    expect(path('moyiq://page/recurring')).toBe('/app/?page=recurring')
    expect(pageFromSearch('?page=recurring')).toBe('recurring')
    expect(pageFromSearch(new URL(path('moyiq://page/movements'), 'https://x').search)).toBe('movements')
  })
  it('una pantalla desconocida abre el Inicio', () => {
    expect(pageFromSearch(new URL(path('moyiq://page/nope'), 'https://x').search)).toBeNull()
    expect(path('moyiq://page/')).toBe('/app/')
    expect(path('moyiq://page/<script>')).toBe('/app/')
  })
  it('?open= manda sobre ?page=', () => {
    expect(pageFromSearch('?open=import&page=recurring')).toBe('import')
  })
  it('enlace universal con ?page=', () => {
    expect(path('https://app.moyiq.app/app/?page=recurring')).toBe('/app/?page=recurring')
  })
})

describe('PWA: /app/add?type=', () => {
  it('se traduce al alta de siempre', () => {
    expect(addRouteSearch('/app/add', '?type=expense')).toBe('?add=expense&fuente=shortcut')
    expect(addRouteSearch('/app/add/', '?type=income')).toBe('?add=income&fuente=shortcut')
    expect(addRouteSearch('/app/add', '')).toBe('?add=expense&fuente=shortcut')
    expect(addRouteSearch('/app/', '?type=expense')).toBeNull()
    expect(addRouteSearch('/app/addx', '?type=expense')).toBeNull()
  })
  it('captureIntake guarda el tipo y deja la URL en /app/ (con el resto de la query)', () => {
    const storage = memStore()
    const calls = []
    const history = { state: null, replaceState: (_s, _t, url) => calls.push(url) }
    const location = { pathname: '/app/add', search: '?type=income&demo=true', href: 'https://app.moyiq.app/app/add?type=income&demo=true' }
    const intake = captureIntake({ location, history, storage, now: 1000 })
    expect(intake).toMatchObject({ type: 'income', amount: null, source: 'shortcut' })
    expect(calls).toEqual(['/app/?demo=true'])
    const taken = takeIntake(storage, 2000)
    expect(isBareShortcut(taken)).toBe(true)
    expect(taken.type).toBe('income')
  })
})

describe('imagen compartida (moyiq://share?image=)', () => {
  it('solo content://, file:/// o una ruta absoluta', () => {
    expect(cleanImageRef('content://com.android.providers.media.documents/document/image%3A42')).toBe('content://com.android.providers.media.documents/document/image%3A42')
    expect(cleanImageRef('file:///data/user/0/app.moyiq/cache/share/1.jpg')).toBe('file:///data/user/0/app.moyiq/cache/share/1.jpg')
    expect(cleanImageRef('/private/var/mobile/Containers/Data/Application/X/Library/Caches/share.jpg')).toBe('/private/var/mobile/Containers/Data/Application/X/Library/Caches/share.jpg')
    for (const bad of ['https://evil.com/x.png', 'javascript:alert(1)', 'data:image/png;base64,AAA', 'content://a/../b', '/a/%2e%2e/b', 'relative/x.jpg', '/a b.jpg', '/a"onerror=x', 'file://host/x', '', null, '/x'.repeat(MAX_IMAGE_REF)]) {
      expect(cleanImageRef(bad), String(bad)).toBe('')
    }
  })
  it('nativeLinks la pasa a /app/share junto con el texto', () => {
    const img = 'content://media/external/images/media/42'
    expect(path(`moyiq://share?image=${encodeURIComponent(img)}`)).toBe(`/app/share?image=${encodeURIComponent(img)}`)
    expect(path(`moyiq://share?text=hola&image=${encodeURIComponent(img)}`)).toBe(`/app/share?text=hola&image=${encodeURIComponent(img)}`)
    expect(path('moyiq://share?image=https%3A%2F%2Fevil.com%2Fx.png')).toBe('/app/share')
  })
  it('se guarda y se toma una vez, con el texto', () => {
    const img = 'content://media/external/images/media/42'
    expect(parseShare(`?image=${encodeURIComponent(img)}`)).toEqual({ text: '', image: img })
    const storage = memStore()
    const location = { pathname: '/app/share', search: `?text=Compra%20%2412.500&image=${encodeURIComponent(img)}`, href: `https://app.moyiq.app/app/share?text=x&image=${encodeURIComponent(img)}` }
    const calls = []
    captureShare({ location, history: { state: null, replaceState: (_s, _t, u) => calls.push(u) }, storage, now: 1 })
    expect(calls).toEqual(['/app/'])
    expect(takeShare(storage, 2)).toEqual({ text: 'Compra $12.500', image: img })
    expect(takeShare(storage, 3)).toBeNull()
  })
  it('lo guardado se vuelve a sanear', () => {
    const storage = memStore()
    storage.setItem('fnos_share_pending', JSON.stringify({ text: '', image: 'https://evil.com/x.png', at: 1 }))
    expect(takeShare(storage, 2)).toEqual({ text: '' })
  })
  it('la vista web la carga con Capacitor.convertFileSrc; en la web no hay imagen', () => {
    const win = { Capacitor: { convertFileSrc: (p) => `https://localhost/_capacitor_content_/${p.replace(/^content:\/\//, '')}` } }
    expect(imageSrc('content://media/x/1', win)).toBe('https://localhost/_capacitor_content_/media/x/1')
    expect(imageSrc('content://media/x/1', {})).toBeNull()
    expect(imageSrc('', win)).toBeNull()
  })
})
