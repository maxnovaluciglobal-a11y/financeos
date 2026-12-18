// «Completa tu plan · n de 5» (1.3): progreso desde los datos reales, último paso
// según el dispositivo, y la tarjeta en el Inicio (render sin DOM).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { planProgress, periodChosen, lastStepId } from './planChecklist.js'
import es from './strings.es.js'
import en from './strings.en.js'
import pt from './strings.pt.js'
import de from './strings.de.js'

describe('planProgress', () => {
  it('empieza en 0 de 5 y el siguiente es el pago fijo', () => {
    const p = planProgress()
    expect(p.total).toBe(5)
    expect(p.done).toBe(0)
    expect(p.nextId).toBe('fixed')
    expect(p.steps.map(s => s.id)).toEqual(['fixed', 'budget', 'goal', 'period', 'backup'])
  })
  it('cada paso se marca con datos reales', () => {
    const p = planProgress({
      recurring: [{ kind: 'expense' }], budgets: [{ id: 'b' }], goals: [{ id: 'g' }],
      settings: { periodMode: 'calendar' }, pushOffered: true, pushOn: true,
    })
    expect(p.complete).toBe(true)
    expect(p.done).toBe(5)
  })
  it('un fijo de ingreso o pausado no cuenta como pago fijo', () => {
    expect(planProgress({ recurring: [{ kind: 'income' }, { kind: 'expense', paused: true }] }).steps[0].done).toBe(false)
  })
  it('período: cualquier modo guardado o revisado desde la lista', () => {
    expect(periodChosen({})).toBe(false)
    expect(periodChosen({ periodMode: 'quincena' })).toBe(true)
    expect(planProgress({ periodSeen: true }).steps[3].done).toBe(true)
  })
  it('último paso: cuenta sin cuenta, avisos donde se ofrecen, si no respaldo', () => {
    expect(lastStepId({ guest: true, pushOffered: true })).toBe('account')
    expect(lastStepId({ pushOffered: true })).toBe('alerts')
    expect(lastStepId({})).toBe('backup')
    expect(planProgress({ guest: true }).steps[4]).toEqual({ id: 'account', done: false })
    expect(planProgress({ syncOn: true }).steps[4].done).toBe(true)
  })
  it('textos en los 4 idiomas, mismas claves', () => {
    const keys = Object.keys(es).sort()
    for (const d of [en, pt, de]) expect(Object.keys(d).sort()).toEqual(keys)
    for (const id of ['fixed', 'budget', 'goal', 'period', 'alerts', 'backup', 'account']) {
      for (const part of ['title', 'desc', 'cta']) expect(typeof es[`setup.${id}.${part}`], `${id}.${part}`).toBe('string')
    }
  })
  it('el Inicio monta «Completa tu plan» en lugar de Primeros pasos', () => {
    const src = readFileSync(new URL('../../pages/Dashboard/index.jsx', import.meta.url), 'utf8')
    expect(src).toMatch(/<PlanChecklist setPage=\{setPage\} steps=\{steps\} \/>/)
    expect(src).not.toMatch(/<FirstSteps /)
  })
})

// ── La tarjeta ──────────────────────────────────────────────────────────────
vi.mock('../../i18n/useT.js', async () => {
  const { translate } = await import('../../i18n/translate.js')
  const useT = () => ({ t: (key, vars) => translate('es', key, vars), lang: 'es' })
  return { useT, useTFor: useT }
})
let app = {}
let guest = false
vi.mock('../../context/AppContext.jsx', () => ({ useApp: () => app }))
vi.mock('../../core/sync.js', () => ({ isSyncEnabled: () => false, syncAvailable: () => false }))
vi.mock('../../core/push.js', () => ({ pushSupported: () => true, isPushEnabled: () => false, pushServerReady: () => true }))
vi.mock('../../core/pushPrimer.js', () => ({ requestPushPermission: async () => ({ ok: false }) }))
vi.mock('../../utils/licenseValidator.js', () => ({ getLicenseKey: () => 'k', hasProEntitlement: () => true }))
vi.mock('../../native/platform.js', () => ({ isNativeApp: () => false }))
vi.mock('../../core/guestMode.js', () => ({ isGuestActive: () => guest, leaveGuestForSignup: () => {} }))

const { default: PlanChecklist, usePlanChecklist } = await import('./PlanChecklist.jsx')
function Host() {
  const steps = usePlanChecklist()
  return createElement(PlanChecklist, { setPage: () => {}, steps })
}
const render = (over = {}) => {
  app = { settings: {}, incomes: [], expenses: [], budgets: [], goals: [], recurring: [], loading: false, ...over }
  return renderToStaticMarkup(createElement(Host))
}
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString()

describe('tarjeta «Completa tu plan»', () => {
  beforeEach(() => { guest = false; try { localStorage.clear() } catch { /* sin DOM */ } })
  it('una cuenta nueva la ve con el título y el conteo', () => {
    const html = render({ expenses: [{ id: 'e', amount: 1, date: daysAgo(0).slice(0, 10), createdAt: daysAgo(0) }] })
    expect(html).toContain('Completa tu plan')
    expect(html).toContain('0 de 5')
    expect(html).toContain('Agrega un pago fijo')
  })
  it('una cuenta que ya existía no la ve; tampoco el demo ni mientras carga', () => {
    expect(render({ expenses: [{ id: 'e', amount: 1, date: '2025-03-01', createdAt: daysAgo(200) }] })).toBe('')
    expect(render({ settings: { isDemo: true } })).toBe('')
    expect(render({ loading: true })).toBe('')
  })
  it('sin cuenta, el quinto paso es respaldar con una cuenta', () => {
    guest = true
    expect(render()).toContain('Respalda con una cuenta')
  })
  it('2 de 5 con un presupuesto y una meta', () => {
    expect(render({ budgets: [{ id: 'b', createdAt: daysAgo(1) }], goals: [{ id: 'g' }] })).toContain('2 de 5')
  })
})
