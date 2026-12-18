// MKT-13: el manifest de la PWA trae íconos maskable, capturas (narrow y wide),
// accesos directos a destinos que la app entiende (?open=) y categorías; los
// archivos existen en public/ con el tamaño declarado.
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pageFromSearch } from '../src/utils/deepLink.js'
import { isShareRoute } from '../src/utils/shareIntake.js'
import { addRouteSearch, parseIntake, isBareShortcut } from '../src/utils/autoEntry.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const cfg = readFileSync(join(ROOT, 'vite.config.js'), 'utf8')
const pngSize = (f) => { const b = readFileSync(f); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` }

describe('manifest de la PWA (MKT-13)', () => {
  it('íconos maskable, categorías y descripción', () => {
    expect(cfg).toMatch(/purpose: 'maskable'/)
    expect(cfg).toMatch(/categories: \['finance'/)
    expect(cfg).toMatch(/description: '/)
  })
  it('capturas narrow y wide que existen y miden lo declarado', () => {
    const shots = [...cfg.matchAll(/\{ src: '(screenshots\/[^']+)', sizes: '(\d+x\d+)'[^}]*form_factor: '(narrow|wide)'/g)]
    expect(shots.map(m => m[3])).toEqual(expect.arrayContaining(['narrow', 'wide']))
    for (const [, src, size] of shots) {
      const f = join(ROOT, 'public', src)
      expect(existsSync(f), src).toBe(true)
      expect(pngSize(f), src).toBe(size)
    }
  })
  it('los accesos directos van a destinos que deepLink abre', () => {
    const urls = [...cfg.matchAll(/url: '\/app\/(\?(?:open|page)=[a-z-]+)'/g)].map(m => m[1])
    expect(urls.length).toBeGreaterThanOrEqual(2)
    for (const u of urls) expect(pageFromSearch(u), u).toBeTruthy()
  })
  it('Fase 3 (3.1): Registrar gasto, Registrar ingreso y Pagos fijos, con URLs que la app abre', () => {
    const block = cfg.slice(cfg.indexOf('shortcuts: ['), cfg.indexOf('],', cfg.indexOf('shortcuts: [')))
    const items = [...block.matchAll(/\{ name: '([^']+)', short_name: '[^']+', url: '([^']+)'/g)].map(m => ({ name: m[1], url: m[2] }))
    expect(items.slice(0, 3)).toEqual([
      { name: 'Registrar gasto', url: '/app/add?type=expense' },
      { name: 'Registrar ingreso', url: '/app/add?type=income' },
      { name: 'Pagos fijos', url: '/app/?page=recurring' },
    ])
    expect(items.length).toBeLessThanOrEqual(4) // Android muestra 4
    for (const [u, type] of [[items[0].url, 'expense'], [items[1].url, 'income']]) {
      const url = new URL(u, 'https://app.moyiq.app')
      const intake = parseIntake(addRouteSearch(url.pathname, url.search), { today: '2026-12-18' })
      expect(intake).toMatchObject({ type, amount: null, source: 'shortcut' })
      expect(isBareShortcut(intake)).toBe(true)
    }
    expect(pageFromSearch('?page=recurring')).toBe('recurring')
  })
  it('share_target (P4): GET a /app/share con title, text y url, la ruta que lee shareIntake', () => {
    expect(cfg).toMatch(/share_target: \{\s*action: '\/app\/share',\s*method: 'GET',\s*params: \{ title: 'title', text: 'text', url: 'url' \}/)
    expect(isShareRoute('/app/share')).toBe(true)
  })
  it('declara lang es, el idioma de sus textos (C20: sin él el plugin publicaba "en")', () => {
    expect(cfg).toMatch(/lang: 'es', dir: 'ltr'/)
    expect(cfg).toMatch(/description: 'Finanzas personales/)
  })
})
