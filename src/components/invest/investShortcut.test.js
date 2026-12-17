// Acceso a Inversiones fuera del módulo (15-dic-2026): qué muestra la fila.
import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AppContext } from '../../context/AppContext.jsx'
import { shortcutView, InvestInvite } from './InvestShortcut.jsx'

// Node sin DOM: un localStorage mínimo para la marca de "cerrada".
const mem = new Map()
globalThis.localStorage = globalThis.localStorage || { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }
const invite = (settings) => renderToStaticMarkup(h(AppContext.Provider, { value: { settings } }, h(InvestInvite, { onEnable: () => {} })))

describe('shortcutView', () => {
  it('no aparece con el módulo apagado o sin acceso', () => {
    expect(shortcutView(null)).toBeNull()
    expect(shortcutView({ phase: 'off' })).toBeNull()
  })
  it('encendido sin perfil: solo un "Abrir Inversiones" (Más nunca pierde el acceso)', () => {
    expect(shortcutView({ phase: 'locked' })).toEqual({ kind: 'open' })
  })
  it('valor y cambio de hoy, con su tono', () => {
    expect(shortcutView({ phase: 'ready', snapshot: { status: 'live', valueUsd: 12500, dayUsd: 50, dayPct: 0.004 } }))
      .toEqual({ kind: 'value', scope: 'positions', value: 12500, day: 50, dayPct: 0.004, tone: 'up' })
    expect(shortcutView({ phase: 'ready', snapshot: { status: 'live', valueUsd: 100, dayUsd: -3, dayPct: -0.03 } }).tone).toBe('down')
    expect(shortcutView({ phase: 'ready', snapshot: { status: 'cost', valueUsd: 100, dayUsd: null } })).toMatchObject({ day: null, tone: 'flat' })
  })
  it('sin posiciones invita a cargar; sin cifra todavía, cargando o error', () => {
    expect(shortcutView({ phase: 'ready', snapshot: { status: 'empty', valueUsd: null } }).kind).toBe('empty')
    expect(shortcutView({ phase: 'loading', snapshot: null }).kind).toBe('loading')
    expect(shortcutView({ phase: 'error', snapshot: null }).kind).toBe('error')
    expect(shortcutView({ phase: 'ready', snapshot: { status: 'nofx', valueUsd: null } }).kind).toBe('open')
  })
})

describe('foto vieja (D-08)', () => {
  it('con la fase stale dice de cuándo es la cifra y no muestra el cambio de hoy', () => {
    const v = shortcutView({ phase: 'stale', snapshot: { status: 'live', valueUsd: 100, dayUsd: 5, dayPct: 0.05, at: 1765000000000 } })
    expect(v).toMatchObject({ kind: 'value', value: 100, day: null, stale: true, at: 1765000000000 })
  })
  it('la fila arma el texto "No se pudo actualizar" con la fecha', () => {
    const src = fs.readFileSync(new URL('./InvestShortcut.jsx', import.meta.url), 'utf8')
    expect(src).toContain("t('invShort.staleAt', { date: fmtInvestAt(v.at) })")
  })
})

describe('cableado', () => {
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')
  it('con el valor de la cuenta muestra esa cifra (la de la escena); si no, las posiciones', () => {
    const base = { status: 'live', valueUsd: 12500, dayUsd: 50, dayPct: 0.004 }
    expect(shortcutView({ phase: 'ready', snapshot: { ...base, accountUsd: 13562 } })).toMatchObject({ scope: 'account', value: 13562 })
    expect(shortcutView({ phase: 'ready', snapshot: base })).toMatchObject({ scope: 'positions', value: 12500 })
  })
  it('el nombre accesible pasa por la máscara de "Ocultar montos"', () => {
    const src = read('./InvestShortcut.jsx')
    expect(src).toContain("'invShort.ariaAccount', { v: m(fmtUsd(v.value, ccy))")
  })
  it('la invitación dice que se guarda en el servidor y nunca "teléfono"', () => {
    const es = read('../../i18n/es.js')
    const body = es.match(/"invInvite\.body": "([^"]+)"/)[1]
    expect(body).toMatch(/servidor/)
    expect(body).not.toMatch(/teléfono/)
  })
  it('Más no repite Inversiones en Herramientas cuando ya va arriba', () => {
    const more = read('../../pages/More/index.jsx')
    expect(more).toContain("it.id !== 'investments'")
    expect(more).toContain('<InvestShortcut setPage={setPage} variant="more" />')
  })
})

describe('InvestInvite', () => {
  beforeEach(() => { try { localStorage.removeItem('fos_invest_invite_closed') } catch { /* sin almacenamiento */ } })
  it('aparece con el módulo apagado y dice dónde se guarda', () => {
    const out = invite({ modules: { investments: false } })
    expect(out).toContain('Inversiones, gratis')
    expect(out).toContain('Activar en Funciones')
    expect(out).toContain('Cerrar la invitación a Inversiones')
  })
  it('no aparece con el módulo encendido, en el demo ni después de cerrarla', () => {
    expect(invite({ modules: { investments: true } })).toBe('')
    expect(invite({ isDemo: true })).toBe('')
    localStorage.setItem('fos_invest_invite_closed', '1')
    expect(invite({ modules: { investments: false } })).toBe('')
  })
})
