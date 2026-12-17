// Portafolio › Posiciones, tarjeta morada: chips Por tipo / Por sector y la
// vista por sector que mira dentro de los fondos (17-dic-2026).
import { describe, it, expect, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ptFor } from './text.js'
import { es } from './text.es.js'
import { en } from './text.en.js'
import { pt } from './text.pt.js'
import { de } from './text.de.js'
import { demoInvestRows } from '../../../demo/demoInvest.js'
import { SECTORS, GROUPS } from '../../../utils/investSectors.js'

vi.mock('../../../components/Money.jsx', () => ({ default: ({ children }) => children, useMoney: () => ({ m: (x) => x, hidden: false }) }))
const { ViewChips, SectorChart } = await import('./Positions.jsx')
const { makeFmt } = await import('./format.js')
const { t } = ptFor('es')
const fmt = makeFmt({ disp: { ccy: 'USD', rate: 1 }, currency: 'USD', language: 'es' })

describe('chips de vista', () => {
  it('grupo accesible con aria-pressed', () => {
    const html = renderToStaticMarkup(h(ViewChips, { view: 'sector', onChange: () => {}, t }))
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="Ver el reparto"')
    expect(html).toMatch(/aria-pressed="false"[^>]*>Por tipo</)
    expect(html).toMatch(/aria-pressed="true"[^>]*>Por sector</)
  })
})

describe('vista por sector (demo)', () => {
  const html = renderToStaticMarkup(h(SectorChart, { rows: demoInvestRows(), fundamentals: {}, fmt, t }))
  it('torta, oración que nombra VOO, fecha del reparto y cómo se calcula', () => {
    expect(html).toContain('role="img"')
    expect(html).toContain('Tecnología es lo que más pesa: 51')
    expect(html).toContain('contando lo que hay dentro de VOO.')
    expect(html).toMatch(/Reparto de los fondos según su gestora, al 30 sept?\.? 2026\./)
    expect(html).toContain('¿Cómo se calcula?')
    expect(html).toContain('Cripto')
  })
  it('sin fondos mirados por dentro: sin fecha ni nombre de fondo', () => {
    const only = renderToStaticMarkup(h(SectorChart, { rows: [{ t: 'AAPL', type: 'Stock', valueUsd: 10 }], fundamentals: {}, fmt, t }))
    expect(only).toContain('Tecnología es lo que más pesa: 100')
    expect(only).not.toContain('contando lo que hay dentro')
    expect(only).not.toContain('Reparto de los fondos')
  })
})

describe('textos', () => {
  const keys = ['pf.alloc.view', 'pf.alloc.byType', 'pf.alloc.bySector', 'pf.sector.title', 'pf.sector.top', 'pf.sector.topVia', 'pf.sector.two', 'pf.sector.more', 'pf.sector.asOf', 'pf.sector.howLabel', 'pf.sector.how', 'pf.sector.rest',
    ...SECTORS.map(k => `pf.sector.${k}`), ...GROUPS.map(k => `pf.sector.${k}`)]
  it('todas las claves en los 4 idiomas', () => {
    for (const d of [es, en, pt, de]) for (const k of keys) expect(d[k], k).toBeTruthy()
  })
  it('español neutro, sin voseo ni consejos', () => {
    const txt = keys.map(k => es[k]).join(' ')
    expect(txt).not.toMatch(/\b(tenés|podés|sabés|mirá|elegí|deberías|te conviene|recomend)/i)
  })
})
