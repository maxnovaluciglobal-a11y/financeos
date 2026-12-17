// Revisión integral (17-dic-2026, F-01/F-02/D-02/D-03, decisión de Walter):
// dos cifras del mes, dos nombres fijos, y "ritmo" con un solo significado.
//   · Inicio (ingresos − gastos − apartado − fijos por pagar) = "Disponible del mes".
//   · Presupuestos (presupuestos − gastado en esas categorías) = "Queda en presupuestos".
//   · Modo Profesional "Flujo del mes" ahora es "Disponible del mes", misma base.
//   · "Ritmo" = gasto de los presupuestos contra los días del período; solo en
//     Presupuestos y Cierre del mes.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { es, en, pt, de } from './withSections.js'
import { GLOSSARY } from './glossary.js'

const DICTS = { es, en, pt, de }
const LANGS = ['es', 'en', 'pt', 'de']
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('nombres de las cifras del mes', () => {
  it('el Inicio, Modo Profesional, su PDF y Reportes dicen "Disponible del mes"', () => {
    for (const l of LANGS) {
      const name = GLOSSARY.disponibleMes[l]
      for (const k of ['home.kpi.left', 'adv.kpi.flow', 'adv.tl.flow', 'apdf.netFlow']) expect(DICTS[l][k], `${l}:${k}`).toBe(name)
      expect(DICTS[l]['reports.kpi.afterFixed'], l).toContain(name)
      expect(DICTS[l]['home.kpi.short'], l).toContain(name)
    }
    expect(es['home.kpi.left']).toBe('Disponible del mes')
  })
  it('Presupuestos dice "Queda en presupuestos", nunca el nombre del Inicio', () => {
    for (const l of LANGS) {
      expect(DICTS[l]['budgets.head.left'], l).toContain(GLOSSARY.quedaPresupuestos[l])
      expect(DICTS[l]['budgets.head.left'], l).not.toContain(GLOSSARY.disponibleMes[l])
    }
    expect(src('pages/Budgets/index.jsx')).toContain("'budgets.head.left'")
  })
  it('"Te queda" ya no nombra ninguna de las dos cifras', () => {
    for (const k of ['home.kpi.left', 'home.kpi.short', 'budgets.head.left', 'reports.kpi.afterFixed', 'cf.eom.projBal', 'home.lupa.sub.left', 'home.lupa.vt.today'])
      expect(es[k], k).not.toMatch(/te queda/i)
  })
  it('"Ritmo" solo aparece en Presupuestos y Cierre del mes', () => {
    const word = { es: /ritmo/i, en: /\bpace\b/i, pt: /ritmo/i, de: /Tempo/ }
    for (const l of LANGS) {
      const bad = Object.entries(DICTS[l])
        .filter(([k]) => /^(home\.|pulse\.|reading\.|dash\.proj\.|adv\.tl\.flow|adv\.kpi\.flow|apdf\.netFlow)/.test(k))
        .filter(([, v]) => word[l].test(String(v)))
        .map(([k]) => k)
      expect(bad, l).toEqual([])
    }
    // Donde sí corresponde, sigue estando.
    expect(es['cf.alert.over']).toMatch(/ritmo/)
    expect(es['cf.pace.ok']).toMatch(/[Rr]itmo/)
  })
})

describe('Modo Profesional usa la base del Inicio', () => {
  it('la tarjeta, el semáforo, la alerta y el PDF salen de monthLeft().left', () => {
    const adv = src('pages/Advisor/index.jsx')
    expect(adv).toMatch(/const available = ml\.left/)
    expect(adv).toMatch(/t\('adv\.kpi\.flow'\)} value={fmtSignedMoney\(available, sym\)}/)
    expect(adv).toMatch(/mBalance: available/)
    expect(adv).toMatch(/metrics\.available < 0/)
  })
})
