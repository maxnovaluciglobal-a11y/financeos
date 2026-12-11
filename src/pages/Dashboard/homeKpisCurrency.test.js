// Inicio: con la lente en US$ (refc.mode 'ref'), Ingresos y Gastos van en la
// misma moneda que la cifra principal (antes quedaban en moneda local).
import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('../../i18n/useT.js', async () => {
  const { translate } = await import('../../i18n/translate.js')
  const useT = () => ({ t: (key, vars) => translate('es', key, vars), lang: 'es' })
  return { useT, useTFor: useT }
})
vi.mock('../../context/AppContext.jsx', async () => {
  const { createContext } = await import('react')
  return { AppContext: createContext(null), useApp: () => ({ settings: {} }) }
})
vi.mock('../../hooks/useRefHistory.js', () => ({ useRefHistory: () => null }))
vi.mock('./HeroDetailSheet.jsx', () => ({ default: () => null }))

const { default: HomeKpis } = await import('./HomeKpis.jsx')

const side = (o) => ({ incCount: 1, expCount: 1, setAsideCount: 0, pendingFixed: 0, ...o })
const kpis = {
  cur: side({ totalInc: 4000, totalExp: 1000, freeFlow: 3000 }),
  prev: side({ totalInc: 0, totalExp: 0, freeFlow: 0, incCount: 0, expCount: 0 }),
}
const render = (refc) => renderToStaticMarkup(createElement(HomeKpis, {
  kpis, activeMonth: '2026-12', sym: 'Bs', dualOn: false, toUSD: () => '', refc,
}))
const pairText = (html) => [...html.matchAll(/pairValue[^>]*>(.*?)<\/span>/g)].map(m => m[1].replace(/<[^>]+>/g, ''))

describe('Inicio: moneda de Ingresos y Gastos', () => {
  it('con la lente en US$ salen en US$, convertidos con la tasa', () => {
    const vals = pairText(render({ mode: 'ref', country: 'VE', rate: { rate: 40 } }))
    expect(vals).toHaveLength(2)
    expect(vals.every(v => /US\$/.test(v))).toBe(true)
    expect(vals[0]).toMatch(/100\b/)
    expect(vals[1]).toMatch(/25\b/)
    expect(vals.some(v => /Bs/.test(v))).toBe(false)
  })
  it('en moneda local siguen en moneda local', () => {
    const vals = pairText(render({ mode: 'local', country: 'VE', rate: { rate: 40 } }))
    expect(vals.every(v => /Bs/.test(v))).toBe(true)
  })
})

describe('fmtLensAmount (lo comparten el Inicio clásico y la lupa)', async () => {
  const { fmtLensAmount } = await import('./RefCurrency.jsx')
  it('con la lente en US$ convierte; sin lente o en local, moneda local', () => {
    expect(fmtLensAmount(4000, { refc: { mode: 'ref', rate: { rate: 40 } }, sym: 'Bs', lang: 'es' })).toMatch(/US\$\s?100\b/)
    expect(fmtLensAmount(4000, { refc: { mode: 'local', rate: { rate: 40 } }, sym: 'Bs', lang: 'es' })).toMatch(/Bs/)
    expect(fmtLensAmount(4000, { refc: null, sym: 'Bs', lang: 'es' })).toMatch(/Bs/)
  })
})
