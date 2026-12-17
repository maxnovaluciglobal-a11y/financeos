import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { APP_STORE_URL, PLAY_STORE_URL } from '../../utils/storeLinks.js'
import { es } from '../../i18n/es.js'
import { en } from '../../i18n/en.js'
import { pt } from '../../i18n/pt.js'
import { de } from '../../i18n/de.js'

describe('C-32: Descargar la app en Más (solo web)', () => {
  const src = readFileSync(new URL('./index.jsx', import.meta.url), 'utf8')
  it('usa las fichas reales de las tiendas', () => {
    expect(APP_STORE_URL).toBe('https://apps.apple.com/app/id6845906170')
    expect(PLAY_STORE_URL).toBe('https://play.google.com/store/apps/details?id=app.moyiq')
  })
  it('se muestra solo fuera de la app de tienda', () => {
    expect(src).toMatch(/!isNativeApp\(\) && \(\s*<div className=\{s\.group\}>\s*<h2 className=\{s\.groupTitle\}>\{t\('more\.getApp\.title'\)/)
  })
  it('tiene texto en los 4 idiomas', () => {
    for (const d of [es, en, pt, de]) for (const k of ['title', 'ios', 'android']) expect(d[`more.getApp.${k}`]).toBeTruthy()
  })
})
