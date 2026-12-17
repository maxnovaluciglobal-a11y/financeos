import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { valueText, inspectLines, paceLine, paceGap, repeatsLeft, weekdayName, shortDate } from './lupaText.js'
import aheadEs from '../../../i18n/ahead/strings.es.js'
import { interpolate } from '../../../i18n/translate.js'
import { es } from '../../../i18n/es.js'
import { de } from '../../../i18n/de.js'
import { en } from '../../../i18n/en.js'
import { pt } from '../../../i18n/pt.js'
import { dailyAvailable } from '../../../utils/dailyAvailable.js'

const NOW = new Date(2026, 10, 18, 12)
const series = dailyAvailable({
  incomes: [{ date: '2026-11-15', amount: 1150 }],
  expenses: [{ date: '2026-11-10', amount: 54.3 }, { date: '2026-11-18', amount: 20 }],
  activeMonth: '2026-11', now: NOW, income: 1150,
})
const tOf = (dict) => (k, v) => interpolate(dict[k] ?? k, v)
const fmt = (n) => `US$${n.toFixed(2)}`

describe('valueText (aria-valuetext del slider)', () => {
  it('hoy: lo gastado y lo que queda', () => {
    expect(valueText({ series, day: 18, activeMonth: '2026-11', t: tOf(es), fmt, locale: 'es-CL' }))
      .toBe('Hoy, miércoles, 18 de noviembre: llevas gastado US$74.30; disponible US$1075.70')
  })
  it('un día pasado: acumulado, lo de ese día y lo que quedaba', () => {
    expect(valueText({ series, day: 10, activeMonth: '2026-11', t: tOf(es), fmt, locale: 'es-CL' }))
      .toBe('martes, 10 de noviembre: llevabas gastado US$54.30; ese día gastaste US$54.30; disponible US$-54.30')
  })
  it('alemán sin "du"', () => {
    const v = valueText({ series, day: 10, activeMonth: '2026-11', t: tOf(de), fmt, locale: 'de-DE' })
    expect(v).toContain('Dienstag, 10. November')
    expect(v).not.toMatch(/\bdu\b|\bdir\b|\bdein/i)
  })
})

describe('inspectLines / paceLine', () => {
  it('"El martes 10 llevabas gastado" y "ese día gastaste · disponible" (revisión 17-dic: un solo nombre)', () => {
    const l = inspectLines({ series, day: 10, activeMonth: '2026-11', t: tOf(es), fmt, locale: 'es-CL' })
    expect(l.label).toBe('El martes 10 llevabas gastado')
    expect(l.sub).toBe('ese día gastaste US$54.30 · disponible US$-54.30')
    expect(inspectLines({ series, day: 3, activeMonth: '2026-11', t: tOf(es), fmt, locale: 'es-CL' }).sub)
      .toBe('ese día no gastaste nada · disponible US$0.00')
  })
  it('delante, detrás o parejo contra el disponible (la misma cuenta que paceToday; "ritmo" queda para Presupuestos)', () => {
    const t = tOf(es)
    expect(paceLine({ gap: 100, even: false }, { t, fmt }).kind).toBe('ahead')
    expect(paceLine({ gap: -100, even: false }, { t, fmt }).text).toBe('Gastaste US$100.00 más de lo que tu disponible permite a esta fecha')
    expect(paceLine({ gap: 15, even: true }, { t, fmt }).kind).toBe('even')
    expect(paceLine(null, { t, fmt })).toBeNull()
  })
  it('UX-N5: gastar de más y gastar de menos se leen sin ambigüedad, en los 4 idiomas', () => {
    expect(paceLine({ gap: 100, even: false }, { t: tOf(es), fmt }).text).toBe('Gastaste US$100.00 menos de lo que tu disponible permite a esta fecha')
    const over = { gap: -100, even: false }
    expect(paceLine(over, { t: tOf(en), fmt }).text).toBe('Spent US$100.00 more than your available money allows by today')
    expect(paceLine(over, { t: tOf(pt), fmt }).text).toBe('Você gastou US$100.00 a mais do que seu disponível permite até hoje')
    expect(paceLine(over, { t: tOf(de), fmt }).text).toBe('US$100.00 mehr ausgegeben, als Ihr verfügbares Geld bis heute erlaubt')
  })
  it('"por debajo" ya no se usa para algo bueno (se leía como malo)', () => {
    for (const k of ['home.lupa.pace.ahead', 'home.lupa.pace.behind']) expect(es[k]).not.toMatch(/por debajo|por encima/)
    expect(aheadEs['ahead.pace.under']).not.toMatch(/por debajo/)
  })
  it('revisión 30-nov #2: el último día del mes la píldora y el rótulo no repiten "Te queda"', () => {
    const t = tOf(es)
    const last = { gap: 1852400, left: 1852400, even: false, today: 30, days: 30 }
    expect(repeatsLeft(last)).toBe(true)
    expect(paceLine(last, { t, fmt })).toBeNull()
    expect(paceGap(last, { t: tOf(aheadEs), fmt })).toBeNull()
    // Misma cifra por redondeo a mitad de mes: tampoco se repite.
    expect(paceLine({ gap: 500.4, left: 500, even: false, today: 12, days: 30 }, { t, fmt })).toBeNull()
    // A mitad de mes con cifras distintas, sí.
    const mid = { gap: 300, left: 900, even: false, today: 12, days: 30 }
    expect(paceLine(mid, { t, fmt }).kind).toBe('ahead')
    expect(paceGap(mid, { t: tOf(aheadEs), fmt }).text).toBe('US$300.00 de margen')
    // Los fijos que superan el ingreso se avisan aunque sea el último día.
    expect(paceLine({ ...last, cause: 'fixed' }, { t, fmt }).kind).toBe('fixed')
  })
  it('fechas en el idioma de la interfaz', () => {
    expect(weekdayName('2026-11', 10, 'en-US')).toBe('Tuesday')
    expect(weekdayName('2026-11', 10, 'pt-BR')).toBe('terça-feira')
    expect(shortDate('2026-11', 30, 'de-DE')).toBe('30. Nov')
  })
})

// PLAN Entrega 2, Fase 3, punto 6: 0 fontSize numérico en los archivos nuevos.
describe('lupa: sin fontSize numérico', () => {
  it('ningún archivo de lupa/ usa fontSize con número', () => {
    const dir = dirname(fileURLToPath(import.meta.url))
    const bad = readdirSync(dir).filter(n => /\.jsx?$/.test(n) && !n.endsWith('.test.js'))
      .filter(n => /fontSize\s*:\s*['"]?\d/.test(readFileSync(join(dir, n), 'utf8')))
    expect(bad).toEqual([])
  })
})
