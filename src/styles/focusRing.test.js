// A-03b (auditoría 17-dic-2026): el anillo de foco no puede quedar morado sobre
// morado. El color sale de --focus (heredable); las superficies moradas lo
// ponen en blanco o lima y los menús/diálogos claros lo reinician.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')

describe('anillo de foco sobre superficies moradas', () => {
  it('la regla global lee --focus y los menús o diálogos vuelven al anillo normal', () => {
    const g = read('./globals.css')
    expect(g).toMatch(/^:focus-visible \{ outline: 2px solid var\(--focus, var\(--color-focus\)\)/m)
    expect(g).toMatch(/:where\(\[role="menu"\][^{]*\[aria-modal="true"\][^{]*\) \{ --focus: initial; \}/)
  })
  it.each([
    '../pages/Investments/hub/investHero.module.css',
    '../pages/Investments/investments.module.css',
    '../pages/Investments/hoy/hoy.module.css',
    '../pages/Investments/portfolio/portfolio.module.css',
    '../pages/Investments/planificar/planificar.module.css',
    '../components/layout/pageScene.module.css',
    '../pages/Dashboard/lupa/scene.module.css',
    '../components/layout/shell.module.css',
  ])('%s pone --focus claro sobre el degradado', (f) => {
    expect(read(f)).toMatch(/--focus: var\(--on-grad-(text|accent)\)/)
  })
})
