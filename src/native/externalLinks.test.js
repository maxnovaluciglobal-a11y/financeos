// A-04: enlaces externos en la app nativa → navegador interno (@capacitor/browser).
import { describe, it, expect, vi } from 'vitest'
import { resolveHttpUrl, externalUrlFor, isPlainClick, installExternalLinks, openInApp } from './externalLinks.js'

const ORIGIN = 'capacitor://native.moyiq.app'
const loc = { href: `${ORIGIN}/app/`, origin: ORIGIN }

// <a> falso (vitest corre sin DOM).
function anchor(attrs = {}) {
  const a = {
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    dataset: attrs['data-in-app'] ? { inApp: attrs['data-in-app'] } : {},
  }
  a.closest = (sel) => (/a\[href\]/.test(sel) && 'href' in attrs ? a : null)
  return a
}

function fakeWin() {
  const listeners = {}
  const nativeOpen = vi.fn(() => ({ closed: false }))
  return {
    location: loc,
    open: nativeOpen,
    nativeOpen,
    addEventListener: (t, fn) => { listeners[t] = fn },
    removeEventListener: (t) => { delete listeners[t] },
    click: (target, extra = {}) => {
      const e = { target, button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...extra }
      listeners.click?.(e)
      return e
    },
    listeners,
  }
}

describe('resolveHttpUrl', () => {
  it('solo http(s), resuelto contra la página', () => {
    expect(resolveHttpUrl('https://finance.yahoo.com/quote/SPY', loc.href)).toBe('https://finance.yahoo.com/quote/SPY')
    expect(resolveHttpUrl('mailto:hola@moyiq.app', loc.href)).toBeNull()
    expect(resolveHttpUrl('tel:+56', loc.href)).toBeNull()
    expect(resolveHttpUrl('javascript:alert(1)', loc.href)).toBeNull()
    expect(resolveHttpUrl('blob:capacitor://x/1', loc.href)).toBeNull()
    expect(resolveHttpUrl('', loc.href)).toBeNull()
    // Relativa en el origen capacitor:// → no es http(s): la maneja la vista web.
    expect(resolveHttpUrl('?open=import', loc.href)).toBeNull()
  })
})

describe('externalUrlFor', () => {
  const win = { location: loc }
  it('otro dominio → navegador interno, con o sin target', () => {
    expect(externalUrlFor(anchor({ href: 'https://www.tradingview.com/x', target: '_blank' }), win)).toBe('https://www.tradingview.com/x')
    expect(externalUrlFor(anchor({ href: 'https://moyiq.app/privacidad' }), win)).toBe('https://moyiq.app/privacidad')
  })
  it('rutas propias, mailto, descargas y exclusiones quedan como siempre', () => {
    const https = { location: { href: 'https://native.moyiq.app/app/', origin: 'https://native.moyiq.app' } }
    expect(externalUrlFor(anchor({ href: '/app/?open=import' }), https)).toBeNull()
    expect(externalUrlFor(anchor({ href: 'mailto:hola@moyiq.app' }), win)).toBeNull()
    expect(externalUrlFor(anchor({ href: 'https://x.com/a.pdf', download: '' }), win)).toBeNull()
    expect(externalUrlFor(anchor({ href: 'https://x.com', 'data-in-app': 'off' }), win)).toBeNull()
    expect(externalUrlFor(null, win)).toBeNull()
  })
  it('mismo origen con _blank también se abre adentro (no hay otra pestaña)', () => {
    const https = { location: { href: 'https://native.moyiq.app/app/', origin: 'https://native.moyiq.app' } }
    expect(externalUrlFor(anchor({ href: '/legal.html', target: '_blank' }), https)).toBe('https://native.moyiq.app/legal.html')
  })
})

describe('isPlainClick', () => {
  it('respeta preventDefault previo, botón secundario y teclas modificadoras', () => {
    expect(isPlainClick({ button: 0 })).toBe(true)
    expect(isPlainClick({ button: 0, defaultPrevented: true })).toBe(false)
    expect(isPlainClick({ button: 1 })).toBe(false)
    expect(isPlainClick({ button: 0, metaKey: true })).toBe(false)
    expect(isPlainClick(null)).toBe(false)
  })
})

describe('installExternalLinks', () => {
  it('sin plugin Browser no instala nada (web o binario viejo)', () => {
    const win = fakeWin()
    const undo = installExternalLinks(win, () => null)
    expect(win.listeners.click).toBeUndefined()
    expect(win.open).toBe(win.nativeOpen)
    undo()
  })

  it('clic en un enlace externo → Browser.open y no navega', async () => {
    const win = fakeWin()
    const browser = { open: vi.fn(() => Promise.resolve()) }
    installExternalLinks(win, () => browser)
    const e = win.click(anchor({ href: 'https://news.example.com/n/1', target: '_blank', rel: 'noopener' }))
    expect(e.defaultPrevented).toBe(true)
    expect(browser.open).toHaveBeenCalledWith({ url: 'https://news.example.com/n/1', presentationStyle: 'popover' })
  })

  it('clic en una ruta propia o ya manejado por la app → no se toca', () => {
    const win = fakeWin()
    const browser = { open: vi.fn(() => Promise.resolve()) }
    installExternalLinks(win, () => browser)
    const own = win.click(anchor({ href: '#ayuda' }))
    expect(own.defaultPrevented).toBe(false)
    win.click(anchor({ href: 'https://x.com' }), { defaultPrevented: true })
    win.click({ closest: () => null })
    expect(browser.open).not.toHaveBeenCalled()
  })

  it('window.open externo pasa por Browser; el resto sigue al original', () => {
    const win = fakeWin()
    const browser = { open: vi.fn(() => Promise.resolve()) }
    const undo = installExternalLinks(win, () => browser)
    expect(win.open('https://billing.stripe.com/p/login/x', '_blank', 'noopener,noreferrer')).toBeNull()
    expect(browser.open).toHaveBeenCalledWith({ url: 'https://billing.stripe.com/p/login/x', presentationStyle: 'popover' })
    expect(win.nativeOpen).not.toHaveBeenCalled()
    win.open('about:blank')
    expect(win.nativeOpen).toHaveBeenCalledWith('about:blank', undefined, undefined)
    undo()
    expect(win.open).toBe(win.nativeOpen)
    expect(win.listeners.click).toBeUndefined()
  })

  it('si Browser.open falla, el enlace no queda muerto: abre como antes', async () => {
    const fallback = vi.fn()
    const ok = await openInApp({ open: () => Promise.reject(new Error('no')) }, 'https://x.com', fallback)
    expect(ok).toBe(false)
    expect(fallback).toHaveBeenCalledWith('https://x.com')
  })
})
