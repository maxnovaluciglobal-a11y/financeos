// Decisión 10 de Walter (18-dic-2026): al encender Inversiones se pregunta una
// vez si va en la barra. Con "Sí", Inversiones toma el lugar de Presupuestos;
// Presupuestos sigue en "Más" y en el atajo del Inicio.
import { describe, it, expect, afterEach } from 'vitest'
import { investTabOn, tabIdsFor, applyTabLayout, TAB_IDS, activeTabFor, moreSections, budgetsIsTab, tabMotion } from './navConfig.js'
import { chromeFor, isRootPage } from './pageStack.js'
import { tabsFor } from './TabBar.jsx'

const on = { modules: { properties: true, advisor: true, investments: true } }
const withTab = { ...on, investTab: true }

afterEach(() => applyTabLayout({}))

describe('Inversiones en la barra (decisión 10)', () => {
  it('solo con la respuesta "Sí" y el módulo encendido', () => {
    expect(investTabOn({})).toBe(false)
    expect(investTabOn(on)).toBe(false) // sin respuesta: la barra no cambia
    expect(investTabOn({ ...on, investTab: false })).toBe(false) // "Ahora no"
    expect(investTabOn(withTab)).toBe(true)
    expect(investTabOn({ investTab: true, modules: { investments: false } })).toBe(false)
  })

  it('Inversiones ocupa el lugar de Presupuestos; el resto de la barra no se mueve', () => {
    expect(tabIdsFor({})).toEqual(['dashboard', 'movements', 'budgets', 'more'])
    expect(tabIdsFor(withTab)).toEqual(['dashboard', 'movements', 'investments', 'more'])
    expect(tabsFor(withTab).map(t => t.lb)).toEqual(['nav.dashboard', 'nav.sec.movements', 'nav.investments', 'nav.menuLabel'])
    expect(tabsFor({}).map(t => t.id)).toEqual(['dashboard', 'movements', 'budgets', 'more'])
  })

  it('applyTabLayout cambia el mismo arreglo TAB_IDS que leen pageStack y usePageStack', () => {
    const ref = TAB_IDS
    expect(applyTabLayout(withTab)).toBe(ref)
    expect(TAB_IDS).toEqual(['dashboard', 'movements', 'investments', 'more'])
    expect(budgetsIsTab()).toBe(false)
    expect(isRootPage('investments')).toBe(true)
    expect(chromeFor('investments').tabBar).toBe(true)
    // Presupuestos pasa a ser una pantalla empujada desde Más.
    expect(chromeFor('budgets')).toMatchObject({ root: false, parent: 'more' })
    expect(activeTabFor('budgets')).toBe('more')
    expect(activeTabFor('investments')).toBe('investments')
    expect(activeTabFor('investAsset')).toBe('investments')
    expect(tabMotion('movements', 'investments')).toBe('tab-next')
    applyTabLayout({})
    expect(TAB_IDS).toEqual(['dashboard', 'movements', 'budgets', 'more'])
    expect(activeTabFor('budgets')).toBe('budgets')
    expect(activeTabFor('investments')).toBe('more')
  })

  it('con Inversiones en la barra, Presupuestos es la primera fila de Mi dinero y no se pierde', () => {
    for (const cc of ['CL', 'AR', 'VE', 'DE']) {
      expect(moreSections(cc, withTab)[0].items[0].id, cc).toBe('budgets')
      expect(moreSections(cc, on)[0].items.map(i => i.id), cc).not.toContain('budgets')
    }
  })
})
