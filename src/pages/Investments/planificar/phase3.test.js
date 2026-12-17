// Inversiones, fase 3 (uiFlags.investV3, 16-dic-2026): Planificar sin
// sub-pestañas ("Repartir un monto" con "Escalonar por medias"), Objetivos
// dentro de Planificar y guardados en la cuenta, Portafolio con 3 sub-pestañas.
// Con la fase apagada todo sigue como antes.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import es from './strings.es.js'
import { interpolate } from '../../../i18n/translate.js'
import { makeFmt } from '../portfolio/format.js'
import { demoInvestHoldings, demoInvestQuotes } from '../../../demo/demoInvestBook.js'
import Aportes, { showsProjection, startAlloc } from './Aportes.jsx'
import Plans from './Plans.jsx'
import { normPlanArrival, normPlanSub, readStagger, STAGGER_KEY } from './Planificar.jsx'
import { bootPortSub, portTabsFor, restoreTargetsErrKey } from '../portfolio/PortfolioTab.jsx'
import { targetsSaveNote } from '../portfolio/Targets.jsx'
import {
  __resetTargets, flushTargets, getTargets, getTargetsLoad, hydrateTargets, resetTargetsLocal, restoreTargets, retryTargetsSave,
  setTargetsSaver, setTargetsValue, targetsLoaded, targetsLoadFailed, TARGETS_SAVE_DELAY,
} from '../portfolio/targetsStore.js'
import { keepHeldTargets } from '../../../utils/investRebalance.js'
import { BACKUP_MAX_TARGETS, parseBackup } from '../../../utils/investCsv.js'
import { MAX_TARGETS } from '../../../core/investData.js'
import { PLAN_SECTIONS, queuePlanAporte, queuePlanSection, takePlanQueue, __resetInvestNav } from '../../../utils/investNav.js'
import { investV3On, UI_FLAGS } from '../../../utils/uiFlags.js'

const DIR = dirname(fileURLToPath(import.meta.url))
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const t = (k, v) => interpolate(es[k] ?? k, v)

describe('el interruptor de la fase 3', () => {
  it('encendido para todos; ?ui=invest-v2 vuelve a la versión anterior', () => {
    expect(UI_FLAGS.investV3).toBe(true)
    expect(investV3On({})).toBe(true)
    expect(investV3On({ isDemo: true })).toBe(true)
    expect(investV3On({ isDev: true })).toBe(true)
    expect(investV3On({ isDev: true, search: '?ui=invest-v2' })).toBe(false)
    expect(investV3On({ search: '?ui=invest-v3' })).toBe(true)
  })
})

describe('Planificar: lo que pedía cada parte vieja, en la vista única', () => {
  it('oportunidades enciende "Escalonar"; aportes no lo toca; calc, planes y objetivos abren su píldora', () => {
    const none = { pill: null, stagger: null, calc: false, capital: false, plans: false, targets: false, focus: false }
    expect(normPlanArrival('oportunidades')).toEqual({ ...none, pill: 'repartir', stagger: true })
    expect(normPlanArrival('oportunidades', { usd: 500 }).focus).toBe(true)
    expect(normPlanArrival('oportunidades', { focus: 'split' }).focus).toBe(true)
    expect(normPlanArrival('aportes', { usd: 750 })).toEqual({ ...none, pill: 'repartir', focus: true })
    expect(normPlanArrival('aportes')).toMatchObject({ stagger: null, focus: false })
    expect(normPlanArrival('calc')).toMatchObject({ pill: 'riesgo', stagger: null, calc: true })
    expect(normPlanArrival('planes')).toMatchObject({ pill: 'planes', stagger: null, plans: true })
    expect(normPlanArrival('objetivos')).toMatchObject({ pill: 'objetivos', stagger: null, targets: true })
    expect(normPlanArrival(undefined)).toEqual(none)
    expect(normPlanArrival('cualquiera')).toEqual(none)
    // Con la fase apagada, el mapeo de antes no cambia.
    expect(normPlanSub('calc')).toEqual({ sub: 'oportunidades', calc: true, plans: false })
    expect(normPlanSub('planes')).toEqual({ sub: 'aportes', calc: false, plans: true })
  })
  it('el interruptor se recuerda en el dispositivo como 0/1, sin tickers', () => {
    expect(STAGGER_KEY).toBe('fos_invest_plan_stagger')
    expect(readStagger({ getItem: () => '1' })).toBe(true)
    expect(readStagger({ getItem: () => '0' })).toBe(false)
    // Apagado por defecto (17-dic-2026: sin plan por defecto): solo '1' lo enciende.
    expect(readStagger({ getItem: () => null })).toBe(false)
    expect(readStagger(null)).toBe(false)
    expect(readStagger({ getItem: () => { throw new Error('privado') } })).toBe(false)
  })
  it('el interruptor va bajo el monto, la tabla de tramos antes de "Cómo lo repartes" y la frecuencia dentro de "¿Cuánto podrías tener?"', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(new URL('./Aportes.jsx', import.meta.url), 'utf8')
    const iSwitch = src.indexOf('<StaggerSwitch')
    const iTable = src.indexOf('renderStagger({')
    const iAlloc = src.indexOf('aria-labelledby="plan-alloc-title"')
    expect(iSwitch).toBeGreaterThan(0)
    expect(iSwitch).toBeLessThan(iTable)
    expect(iTable).toBeLessThan(iAlloc)
    const iProj = src.indexOf('plan-proj-h')
    expect(src.indexOf("{v3 && cadence}", iProj)).toBeGreaterThan(iProj)
  })
  it('Resumen y Portafolio piden una sección una sola vez', () => {
    __resetInvestNav()
    expect(PLAN_SECTIONS).toEqual(expect.arrayContaining(['objetivos', 'calc', 'planes', 'aportes', 'oportunidades']))
    queuePlanSection('objetivos')
    expect(takePlanQueue()).toEqual({ sub: 'objetivos', usd: null })
    expect(takePlanQueue()).toBeNull()
    queuePlanSection('otra')
    expect(takePlanQueue()).toBeNull()
    queuePlanAporte(120.456)
    expect(takePlanQueue()).toEqual({ sub: 'aportes', usd: 120.46 })
  })
  it('vista única con sub-píldoras (17-dic-2026): Repartir · Objetivos · Riesgo · Planes, sin secciones plegadas', () => {
    const src = readFileSync(join(DIR, 'Planificar.jsx'), 'utf8')
    const v3 = src.slice(src.indexOf('if (v3) {'), src.indexOf('return (\n    <div className={s.wrap}>\n      {demo'))
    expect(v3).toContain('<Aportes')
    expect(v3).toContain('role="tablist"')
    expect(v3).toContain('role="tabpanel"')
    expect(v3).toContain('<Targets')
    expect(v3).toContain('<Calculator')
    expect(v3).toContain('<Plans')
    expect(v3).not.toContain('<Fold')
  })
})

describe('Repartir un monto (Aportes con v3)', () => {
  const fmt = makeFmt({ disp: { ccy: 'USD', rate: 1 }, currency: 'USD', language: 'es' })
  const rows = [
    { t: 'VOO', type: 'ETF', valueUsd: 6000, sh: 10, priceUsd: 600 },
    { t: 'QQQ', type: 'ETF', valueUsd: 4000, sh: 8, priceUsd: 500 },
  ]
  const pb = {
    holdings: demoInvestHoldings(), market: { quotes: demoInvestQuotes() }, rates: { rates: {} },
    positions: { rows, totals: { cost: 9000, value: 10000 } }, ledger: { usesCash: true, cash: 380 },
  }
  const base = { pb, fmt, t, demo: true, view: 'esencial', capital: 20000, targets: null, onSavePlan: () => {}, onDeposit: () => {}, onTab: () => {} }
  const render = (props) => renderToStaticMarkup(h(Aportes, { ...base, ...props }))

  it('3 formas de repartir (18-dic): con monto, tarjetas con montos y ninguna elegida; sin objetivos, "Define tus objetivos"', () => {
    const html = render({ v3: true, stagger: false, onStagger: () => {}, arriveFree: true, arriveUsd: 9000, onGoTargets: () => {} })
    const tx = text(html)
    expect(tx).toContain('3 formas de repartir')
    expect(tx).toContain('Mantener tu mezcla actual')
    expect(tx).toContain('Partes iguales')
    expect(tx).not.toContain('Acercarte a tus objetivos')
    expect(tx).toContain('Define tus objetivos')
    expect(html).not.toMatch(/data-way="[a-z]+"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-way/)
    expect(tx).toContain('US$5.400') // VOO, mezcla 60 %
    expect(tx).toContain('US$4.500') // partes iguales
    expect(tx).not.toMatch(/sugerid|recomendad/i)
    // Con objetivos, la tercera tarjeta, tampoco elegida.
    const withTg = text(render({ v3: true, stagger: false, onStagger: () => {}, arriveFree: true, arriveUsd: 9000, targets: { VOO: 50, QQQ: 50 } }))
    expect(withTg).toContain('Acercarte a tus objetivos')
    expect(withTg).toContain('Escribir mi reparto')
    // Sin posiciones: estado vacío.
    const empty = text(render({ v3: true, pb: { ...pb, positions: { rows: [], totals: { cost: 0, value: 0 } } }, arriveFree: true, arriveUsd: 9000 }))
    expect(empty).toContain('Agrega una posición para ver cómo repartir.')
  })
  it('fase apagada: la tarjeta de siempre, con el enlace a Tus tramos y sin interruptor', () => {
    const html = render({ onGoOpp: () => {} })
    expect(text(html)).toContain('Tu aporte mensual')
    expect(text(html)).toContain('Repartir por tramos según tus medias')
    expect(html).not.toContain('role="switch"')
    expect(text(html)).not.toContain('Escalonar por medias')
  })
  it('fase encendida: título "Repartir un monto", un solo monto y el interruptor con su etiqueta', () => {
    const html = render({ v3: true, stagger: false, onStagger: () => {}, onGoOpp: () => {} })
    expect(text(html)).toContain('Repartir un monto')
    expect(text(html)).not.toContain('Tu aporte mensual')
    expect((text(html).match(/Monto \(US\$\)/g) || []).length).toBe(1)
    expect(html).toMatch(/role="switch" aria-checked="false" aria-labelledby="plan-stagger-l" aria-describedby="plan-stagger-help"/)
    expect(html).toMatch(/id="plan-stagger-l"[^>]*>Escalonar por medias</)
    expect(text(html)).not.toContain('Repartir por tramos según tus medias')
    // "¿Cuánto podrías tener?" sigue en la vista.
    expect(text(html)).toContain('¿Cuánto podrías tener?')
  })
  it('con "Escalonar" encendido, los tramos reciben el mismo monto y reparto (no se repite el formulario)', () => {
    const renderStagger = vi.fn(() => h('p', null, 'TRAMOS'))
    const html = render({ v3: true, stagger: true, onStagger: () => {}, renderStagger, arriveUsd: 750 })
    expect(html).toMatch(/aria-checked="true"/)
    expect(text(html)).toContain('TRAMOS')
    expect(renderStagger).toHaveBeenCalled()
    const arg = renderStagger.mock.calls[0][0]
    expect(arg).toHaveProperty('amount')
    expect(Array.isArray(arg.alloc)).toBe(true)
    // La tabla simple del reparto no se muestra junto a los tramos.
    expect(text(html)).not.toContain('Escribe el aporte y agrega al menos un símbolo')
  })
  it('apagado, no se piden los tramos', () => {
    const renderStagger = vi.fn(() => h('p', null, 'TRAMOS'))
    const html = render({ v3: true, stagger: false, onStagger: () => {}, renderStagger })
    expect(renderStagger).not.toHaveBeenCalled()
    expect(text(html)).not.toContain('TRAMOS')
  })
  it('reparto de partida: siempre vacío, también con objetivos (18-dic: nada preseleccionado)', () => {
    const b = [{ t: 'VOO', valueUsd: 6000 }, { t: 'QQQ', valueUsd: 4000 }]
    expect(startAlloc([], { VOO: 50 })).toEqual([])
    expect(startAlloc(b, null)).toEqual([])
    expect(startAlloc(b, {})).toEqual([])
    expect(startAlloc(b, { VOO: 50, QQQ: 50 })).toEqual([])
  })
  it('"¿Cuánto podrías tener?" se oculta con un monto único (lo libre del capital o el efectivo) — 17-dic', () => {
    // Monto escrito a mano (o vacío): la proyección se ve.
    expect(text(render({ v3: true, stagger: false, onStagger: () => {} }))).toContain('¿Cuánto podrías tener?')
    // Llega "Repartir US$… libres de tu capital" desde Resumen: reparto único, sin proyección.
    const html = render({ v3: true, stagger: false, onStagger: () => {}, arriveFree: true, arriveUsd: 11000 })
    expect(html).toMatch(/value="11000"/)
    expect(text(html)).toContain('es un reparto único, no un aporte mensual')
    expect(text(html)).not.toContain('¿Cuánto podrías tener?')
    expect(html).not.toContain('plan-proj-body')
    expect(text(html)).not.toContain('No es una garantía')
    // Por origen del monto: capital y efectivo ocultan; a mano, el aporte del mes o un plan, no.
    expect(showsProjection('capital')).toBe(false)
    expect(showsProjection('cash')).toBe(false)
    expect(showsProjection(null)).toBe(true)
    expect(showsProjection('month')).toBe(true)
    // El monto del aporte del mes (arriveUsd sin arriveFree) sigue con proyección.
    expect(text(render({ v3: true, stagger: false, onStagger: () => {}, arriveUsd: 750 }))).toContain('¿Cuánto podrías tener?')
  })
  it('I-05: el efectivo sin invertir llega como origen cash: sin "Aporte del mes" ni "Registrar como depósito"', () => {
    for (const v3 of [true, false]) {
      const html = render({ v3, stagger: false, onStagger: () => {}, arriveCash: true, arriveUsd: 1062 })
      expect(html).toMatch(/value="1062"/)
      expect(text(html)).not.toContain('Aporte del mes')
      expect(text(html)).not.toContain('Registrar este monto como depósito')
      expect(text(html)).not.toContain('¿Cuánto podrías tener?')
    }
    // Con el chip "Efectivo" marcado.
    expect(render({ v3: true, stagger: false, onStagger: () => {}, arriveCash: true, arriveUsd: 1062 })).toMatch(/aria-pressed="true"[^>]*aria-label="Usar tu efectivo/)
    // El botón del depósito (solo con reparto listo) se esconde únicamente con origen cash.
    const src = readFileSync(new URL('./Aportes.jsx', import.meta.url), 'utf8')
    expect(src).toMatch(/source !== 'cash' && <button[^\n]*plan\.ap\.deposit/)
  })
  it('I-05: Resumen › Repartir el efectivo no lo guarda como aporte del mes (commitAporte)', () => {
    const src = readFileSync(new URL('../hoy/Hoy.jsx', import.meta.url), 'utf8')
    const body = src.slice(src.indexOf('const splitCash = () =>'), src.indexOf('const whyText'))
    expect(body).toContain('queueCashSplit(cashFree)')
    expect(body).not.toMatch(/goAporte\([^)]*cashFree/)
  })
  it('planes vacíos: el texto ya no habla de Tus tramos ni de Aportes', () => {
    const p = { fmt, t, demo: false, rates: {}, embedded: true, plans: { phase: 'ready', list: [] }, onOpen() {}, onRename: async () => true, onDelete() {}, onGoCalc() {} }
    expect(text(renderToStaticMarkup(h(Plans, { ...p, v3: true })))).toContain('«Repartir un monto»')
    expect(text(renderToStaticMarkup(h(Plans, p)))).toContain('al pie de Tus tramos')
  })
})

describe('Portafolio: Objetivos pasa a Planificar con la fase 3', () => {
  it('3 sub-pestañas con la fase; 4 sin ella', () => {
    expect(portTabsFor(true)).toEqual(['posiciones', 'movimientos', 'dividendos'])
    expect(portTabsFor(false)).toEqual(['posiciones', 'movimientos', 'dividendos', 'objetivos'])
  })
  it('una sub-pestaña guardada "objetivos" abre Posiciones con la fase', () => {
    expect(bootPortSub('objetivos', true)).toBe('posiciones')
    expect(bootPortSub('objetivos', false)).toBe('objetivos')
    expect(bootPortSub('dividendos', true)).toBe('dividendos')
  })
})

describe('Objetivos guardados en la cuenta (targetsStore)', () => {
  beforeEach(() => { __resetTargets(); vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); __resetTargets() })

  it('sin con qué guardar (demo), solo en memoria', async () => {
    setTargetsValue({ VOO: 60, QQQ: 40 })
    expect(getTargets()).toEqual({ VOO: 60, QQQ: 40 })
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY * 2)
    expect(getTargets()).toEqual({ VOO: 60, QQQ: 40 })
  })
  it('un cambio se guarda una sola vez tras una pausa (el deslizador cambia muchas veces)', async () => {
    const save = vi.fn(async (v) => ({ ok: true, data: v }))
    setTargetsSaver(save)
    setTargetsValue({ VOO: 50 })
    setTargetsValue({ VOO: 55 })
    setTargetsValue({ VOO: 60 })
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY + 10)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ VOO: 60 })
  })
  it('volver a los pesos actuales guarda null (los borra de la cuenta)', async () => {
    const save = vi.fn(async () => ({ ok: true }))
    setTargetsSaver(save)
    setTargetsValue(null)
    await flushTargets()
    expect(save).toHaveBeenCalledWith(null)
  })
  it('lo de la cuenta llega al cargar, pero no pisa un cambio hecho en esta visita', () => {
    hydrateTargets({ VOO: 70, BND: 30 })
    expect(getTargets()).toEqual({ VOO: 70, BND: 30 })
    setTargetsValue({ VOO: 80, BND: 20 })
    hydrateTargets({ VOO: 70, BND: 30 })
    expect(getTargets()).toEqual({ VOO: 80, BND: 20 })
  })
  it('cargar no escribe en la cuenta', async () => {
    const save = vi.fn(async () => ({ ok: true }))
    setTargetsSaver(save)
    hydrateTargets({ VOO: 100 })
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY * 2)
    expect(save).not.toHaveBeenCalled()
  })
  it('restaurar la copia JSON también guarda (pasa por el mismo setTargets)', async () => {
    const save = vi.fn(async () => ({ ok: true }))
    setTargetsSaver(save)
    const src = readFileSync(join(DIR, '../portfolio/PortfolioTab.jsx'), 'utf8')
    expect(src).toMatch(/onImportTargets=\{onRestoreTargets\}/)
    expect(src).toMatch(/await restoreTargets\(tg\)/)
    const r = await restoreTargets({ AAPL: 60, MSFT: 40 })
    expect(r.ok).toBe(true)
    expect(save).toHaveBeenCalledWith({ AAPL: 60, MSFT: 40 })
  })
  it('restaurar con error fuera de Objetivos: toast con el aviso que corresponde', async () => {
    setTargetsSaver(vi.fn(async () => ({ ok: false, error: 'targets_too_many' })))
    const r = await restoreTargets({ AAPL: 100 })
    expect(r.ok).toBe(false)
    expect(restoreTargetsErrKey(r.error)).toBe('pf.tg.saveErrMany')
    expect(restoreTargetsErrKey('network')).toBe('pf.tg.saveErr')
    expect(restoreTargetsErrKey('not_loaded')).toBe('pf.tg.loadErr')
    const src = readFileSync(join(DIR, '../portfolio/PortfolioTab.jsx'), 'utf8')
    expect(src).toMatch(/!v3 && sub === 'objetivos'/)
    expect(src).toMatch(/toast\(t\(restoreTargetsErrKey\(r\.error\)/)
  })
  it('si falla, avisa y se puede reintentar con lo que se ve', async () => {
    const save = vi.fn(async () => ({ ok: false, error: 'network' }))
    setTargetsSaver(save)
    setTargetsValue({ VOO: 100 })
    await flushTargets()
    expect(targetsSaveNote({ demo: false, status: 'error', error: 'network' })).toEqual({ key: 'pf.tg.saveErr', error: true })
    save.mockImplementation(async () => ({ ok: true }))
    await retryTargetsSave()
    expect(save).toHaveBeenLastCalledWith({ VOO: 100 })
  })
  it('vaciar la memoria (cambio de cuenta, borrar datos) no escribe', async () => {
    const save = vi.fn(async () => ({ ok: true }))
    setTargetsSaver(save)
    setTargetsValue({ VOO: 100 })
    resetTargetsLocal()
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY * 2)
    expect(save).not.toHaveBeenCalled()
    expect(getTargets()).toBeNull()
  })
  it('no guarda nada hasta leerlos bien de la cuenta: si la lectura falla, avisa y no pisa lo guardado', async () => {
    const save = vi.fn(async () => ({ ok: true }))
    targetsLoadFailed()
    expect(getTargetsLoad()).toBe('error')
    expect(targetsSaveNote({ demo: false, status: 'idle', load: 'error' })).toEqual({ key: 'pf.tg.loadErr', error: true, loadError: true })
    // Un cambio (o una copia restaurada) mientras tanto: no se escribe en la cuenta.
    expect((await restoreTargets({ VOO: 100 })).error).toBe('not_loaded')
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY * 2)
    expect(save).not.toHaveBeenCalled()
    // "Reintentar" lee bien: desde ahí se guarda, incluida la copia restaurada.
    targetsLoaded({ VOO: 50, BND: 50 }, save)
    expect(getTargetsLoad()).toBe('ready')
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY + 10)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ VOO: 100 })
    // Leído bien una vez, una lectura fallida después no corta el guardado.
    targetsLoadFailed()
    expect(getTargetsLoad()).toBe('ready')
  })
  it('leer bien y sin cambios pendientes no escribe; el demo nunca escribe', async () => {
    const save = vi.fn(async () => ({ ok: true }))
    targetsLoaded({ VOO: 100 }, save)
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY * 2)
    expect(save).not.toHaveBeenCalled()
    expect(getTargets()).toEqual({ VOO: 100 })
    __resetTargets()
    setTargetsValue({ VOO: 40 })
    await vi.advanceTimersByTimeAsync(TARGETS_SAVE_DELAY * 2)
    expect(save).not.toHaveBeenCalled()
    const hook = readFileSync(join(DIR, '../portfolio/usePortfolioBook.js'), 'utf8')
    expect(hook).toMatch(/if \(!demo && store\.setTargets\)/)
    expect(hook).toMatch(/p\.data\.targetsOk !== false\) targetsLoaded/)
    expect(hook).not.toMatch(/setTargetsSaver/)
  })
  it('al guardar solo quedan los tickers del portafolio (los vendidos no se acumulan hasta el tope)', () => {
    const sold = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`OLD${i}`, 0]))
    const next = keepHeldTargets({ ...sold, VOO: 60, BND: 40 }, ['VOO', 'BND'])
    expect(next).toEqual({ VOO: 60, BND: 40 })
    expect(keepHeldTargets(null, ['VOO'])).toEqual({})
    const src = readFileSync(join(DIR, '../portfolio/Targets.jsx'), 'utf8')
    expect(src).toMatch(/setTargets\(keepHeldTargets\(/)
  })
  it('restaurar la copia: como mucho 40 objetivos válidos', () => {
    expect(BACKUP_MAX_TARGETS).toBe(MAX_TARGETS)
    const tg = { 'NO VALE': 5, X: 200, ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`t${i}`, 1])) }
    const r = parseBackup(JSON.stringify({ kind: 'moyiq-invest-backup', v: 1, holdings: [], operations: [], targets: tg }))
    expect(r.ok).toBe(true)
    expect(Object.keys(r.targets)).toHaveLength(MAX_TARGETS)
    expect(r.targets.T0).toBe(1)
    expect(r.targets['NO VALE']).toBeUndefined()
  })
  it('qué dice la nota: en el demo no se guardan; en la cuenta sí; tope de 40', () => {
    expect(targetsSaveNote({ demo: true, status: 'idle' }).key).toBe('pf.tg.demo')
    expect(targetsSaveNote({ demo: false, status: 'saved' }).key).toBe('pf.tg.saved')
    expect(targetsSaveNote({ demo: false, status: 'error', error: 'targets_too_many' }).key).toBe('pf.tg.saveErrMany')
  })
})
