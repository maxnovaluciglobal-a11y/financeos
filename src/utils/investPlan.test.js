// Planificar (F5): las fórmulas de Invest (test/sizing.test.js) más lo nuevo
// (moneda, aportes, escaleras, proyección y planes guardados con topes).
import { describe, it, expect } from 'vitest'
import {
  amount, computeSizing, rMultiples, positionConcentration, sizeInUsd, stopFromDrop, isFractional,
  perContribution, addAlloc, equalAlloc, allocByDrift, splitCents, splitAmount, allocReady,
  ladderReading, ladderSplit, LADDERS, LEGACY_LADDERS, MIN_CLOSES,
  projectContributions, validateProjection,
  normalizePlan, readPlans, validatePlans, upsertPlan, removePlan, restorePlan, tradePlanFrom, planRisk,
  plansBytes, newPlanId, MAX_PLANS, MAX_PLANS_BYTES, PLANS_KEY, applyPlanChange, allocSaveable,
} from './investPlan.js'

describe('computeSizing (igual que Invest)', () => {
  it('caso M12: capital 10.000, 2 %, entrada 234,12, stop 222 → 16 unidades, −194 al stop', () => {
    const r = computeSizing({ capital: 10000, riskPct: 2, entry: 234.12, stop: 222 })
    expect(r.units).toBe(16)
    expect(r.riskBudget).toBeCloseTo(200)
    expect(r.lossAtStop).toBeCloseTo(193.92)
    expect(r.exposure).toBeCloseTo(3745.92)
    expect(r.stopIsEstimate).toBe(false)
  })
  it('nunca arriesga más que la regla (redondea hacia abajo)', () => {
    const r = computeSizing({ capital: 10000, riskPct: 2, entry: 100, stop: 93 })
    expect(r.units).toBe(28)
    expect(r.lossAtStop).toBeLessThanOrEqual(200)
  })
  it('cripto: 4 decimales hacia abajo', () => {
    expect(computeSizing({ capital: 10000, riskPct: 1, entry: 60000, stop: 57000, fractional: true }).units).toBe(0.0333)
  })
  it('sin stop no supone uno: pide elegirlo (sin −8 % por defecto, 17-dic-2026)', () => {
    expect(computeSizing({ capital: 10000, riskPct: 2, entry: 100 })).toEqual({ error: 'no-stop' })
    expect(computeSizing({ capital: 10000, riskPct: 2, entry: 100, stop: '' }).error).toBe('no-stop')
    const r = computeSizing({ capital: 10000, riskPct: 2, entry: 100, stop: 92 })
    expect(r.stopIsEstimate).toBe(false)
    expect(r.units).toBe(25)
  })
  it('sin regla explícita no hay cálculo: ya no se supone 1 % (17-dic-2026)', () => {
    expect(computeSizing({ capital: 10000, entry: 100, stop: 90 })).toEqual({ error: 'no-risk' })
    expect(computeSizing({ capital: 10000, riskPct: 1, entry: 100, stop: 90 }).riskBudget).toBeCloseTo(100)
  })
  it('no alcanza para una unidad entera', () => {
    const r = computeSizing({ capital: 1000, riskPct: 1, entry: 500, stop: 480 })
    expect(r.units).toBe(0)
    expect(r.lossAtStop).toBe(0)
  })
  it('límite por posición: se mide sobre tus posiciones, no sobre el capital (17-dic)', () => {
    // Capital 10.000; posiciones por 20.000 (5.000 ya en este ticker); compra de 16 × 234,12 = 3.745,92.
    // Sin límite elegido no hay aviso (sin 25 % por defecto, 17-dic-2026).
    expect(computeSizing({ capital: 10000, riskPct: 2, entry: 234.12, stop: 222, positions: { held: 5000, total: 20000 } }).concentration).toBeNull()
    const r = computeSizing({ capital: 10000, riskPct: 2, entry: 234.12, stop: 222, limit: 0.25, positions: { held: 5000, total: 20000 } })
    // Sobre el capital sería 37 % (> 25 %); sobre tus posiciones: (5.000 + 3.745,92) ÷ 23.745,92 = 36,8 %.
    expect(r.concentration.weight).toBeCloseTo(8745.92 / 23745.92, 10)
    // u ≤ (0,25 × 20.000 − 5.000) ÷ (234,12 × 0,75) = 0 → ni una unidad cabe.
    expect(r.concentration.maxUnits).toBe(0)
    // Misma compra en un portafolio grande sin ese ticker: 3.745,92 ÷ 103.745,92 = 3,6 % → no avisa,
    // aunque sobre el capital (37 %) habría avisado.
    expect(computeSizing({ capital: 10000, riskPct: 2, entry: 234.12, stop: 222, limit: 0.25, positions: { held: 0, total: 100000 } }).concentration).toBeNull()
    // Sin datos de posiciones no hay aviso (nunca vuelve a medirse sobre el capital).
    expect(computeSizing({ capital: 10000, riskPct: 2, entry: 234.12, stop: 222, limit: 0.25 }).concentration).toBeNull()
  })
  it('positionConcentration: alternativa que no pasa el límite, con la compra en las dos partes', () => {
    // 10.000 en posiciones, nada del ticker, límite 25 %: u·100 ≤ 0,25·(10.000 + u·100) → u ≤ 33,3.
    const c = positionConcentration(100, 50, { held: 0, total: 10000 }, 0.25)
    expect(c.weight).toBeCloseTo(5000 / 15000, 10)
    expect(c.maxUnits).toBe(33)
    expect(c.weightAtMax).toBeCloseTo(3300 / 13300, 10)
    expect(c.weightAtMax).toBeLessThanOrEqual(0.25)
    expect(positionConcentration(100, 33, { held: 0, total: 10000 }, 0.25)).toBeNull()
    // Cripto: el tope sale en fracción (4 decimales).
    const f = positionConcentration(84000, 0.1, { held: 0, total: 20000 }, 0.25, { fractional: true })
    expect(f.maxUnits).toBeCloseTo(0.0793, 10)
    expect(positionConcentration(84000, 0.1, { held: 0, total: 20000 }, 0.25).maxUnits).toBe(0)
    // Sin posiciones, sin precio o con límite 100 %: no hay aviso.
    expect(positionConcentration(100, 50, { held: 0, total: 0 }, 0.25)).toBeNull()
    expect(positionConcentration(0, 50, { held: 0, total: 10000 }, 0.25)).toBeNull()
    expect(positionConcentration(100, 50, { held: 0, total: 10000 }, 1)).toBeNull()
  })
  it('errores de entrada', () => {
    expect(computeSizing({ capital: 0, riskPct: 2, entry: 100 }).error).toBe('no-capital')
    expect(computeSizing({ capital: 1000, riskPct: 2, entry: 0 }).error).toBe('no-entry')
    expect(computeSizing({ capital: 1000, riskPct: 2, entry: 100, stop: 100 }).error).toBe('stop-not-below-price')
    expect(computeSizing({ capital: 1000, riskPct: 0, entry: 100 }).error).toBe('no-risk')
    // Sin riesgo elegido no se supone 1 % (17-dic-2026).
    expect(computeSizing({ capital: 1000, entry: 100, stop: 90 }).error).toBe('no-risk')
    expect(computeSizing({ capital: 1000, riskPct: null, entry: 100, stop: 90 }).error).toBe('no-risk')
    expect(computeSizing({ capital: 1000, riskPct: '', entry: 100, stop: 90 }).error).toBe('no-risk')
    expect(sizeInUsd({ entry: 100, stop: 90, fx: 1, capital: 1000, riskPct: null, ticker: 'VOO' }).error).toBe('no-risk')
  })
  it('rMultiples: Stop, +1R, +2R, +3R', () => {
    const t = rMultiples(234.12, 222, 16)
    expect(t.map(x => x.key)).toEqual(['stop', 'r1', 'r2', 'r3'])
    expect(t[0].pnl).toBeCloseTo(-193.92)
    expect(t[1].price).toBeCloseTo(246.24)
    expect(t[3].pnl).toBeCloseTo(581.76)
  })
})

describe('calculadora con la moneda del activo (pbCalc)', () => {
  it('USD: igual que computeSizing', () => {
    const r = sizeInUsd({ entry: 234.12, stop: 222, fx: 1, capital: 10000, riskPct: 2, ticker: 'AAPL' })
    expect(r.units).toBe(16)
    expect(r.stopLocal).toBe(222)
  })
  it('otra moneda: precios en la moneda del activo, pérdida en USD', () => {
    // 1 USD = 950 CLP. Entrada 9.500 CLP (10 USD), stop 8.550 (9 USD): R = 1 USD.
    const r = sizeInUsd({ entry: 9500, stop: 8550, fx: 950, capital: 10000, riskPct: 1, ticker: 'SQM-B.SN' })
    expect(r.units).toBe(100)
    expect(r.lossAtStop).toBeCloseTo(100)
    expect(r.rTable[1].priceLocal).toBeCloseTo(10450)
  })
  it('sin tipo de cambio no calcula (nunca 1:1)', () => {
    expect(sizeInUsd({ entry: 9500, fx: null, capital: 10000, riskPct: 1 }).error).toBe('no-fx')
  })
  it('sin stop en moneda local no se estima uno: pide elegirlo', () => {
    expect(sizeInUsd({ entry: 1000, stop: '', fx: 20, capital: 10000, riskPct: 1, ticker: 'X.MX' }).error).toBe('no-stop')
    expect(sizeInUsd({ entry: 1000, stop: 920, fx: 20, capital: 10000, riskPct: 1, ticker: 'X.MX' }).stopLocal).toBeCloseTo(920)
  })
  it('cripto admite fracciones; "si baja un X %" da el stop', () => {
    expect(isFractional('BTC-USD')).toBe(true)
    expect(isFractional('VOO')).toBe(false)
    expect(stopFromDrop(100, 10)).toBeCloseTo(90)
    expect(stopFromDrop(100, 0)).toBeNull()
    expect(stopFromDrop(100, 100)).toBeNull()
  })
})

describe('aportes', () => {
  it('cadencia: solo informativa', () => {
    expect(perContribution(1000, 'monthly')).toBe(1000)
    expect(perContribution(1300, 'biweekly')).toBeCloseTo(600)
    expect(perContribution(1300, 'weekly')).toBeCloseTo(300)
    expect(perContribution(0, 'weekly')).toBeNull()
  })
  it('agregar al reparto: valida símbolo, porcentaje y tope', () => {
    expect(addAlloc([], '', 10).error).toBe('ticker_required')
    expect(addAlloc([], 'no válido', 10).error).toBe('ticker_invalid')
    expect(addAlloc([], 'VOO', 0).error).toBe('pct_range')
    expect(addAlloc([], 'voo', '12,5').alloc).toEqual([{ t: 'VOO', p: 12.5 }])
    expect(addAlloc([{ t: 'VOO', p: 10 }], 'VOO', 20).alloc).toEqual([{ t: 'VOO', p: 20 }])
  })
  it('pesos parejos suman 100 y nunca son negativos (Invest: −1 con más de 100)', () => {
    expect(equalAlloc(['A', 'B', 'C']).map(a => a.p).sort()).toEqual([33, 33, 34])
    const many = equalAlloc(Array.from({ length: 150 }, (_, i) => `T${i}`))
    expect(many.length).toBe(20)
    expect(many.every(a => a.p > 0)).toBe(true)
    expect(many.reduce((a, b) => a + b.p, 0)).toBe(100)
  })
  it('reparto por desvío: solo lo que está bajo su objetivo, en proporción', () => {
    const base = [{ t: 'VOO', valueUsd: 6000 }, { t: 'AAPL', valueUsd: 3000 }, { t: 'MSFT', valueUsd: 1000 }]
    const r = allocByDrift(base, { VOO: 50, AAPL: 30, MSFT: 20 })
    // VOO está 10 puntos sobre su objetivo; MSFT 10 bajo; AAPL igual → todo a MSFT.
    expect(r).toEqual([{ t: 'MSFT', p: 100 }])
    const r2 = allocByDrift(base, { VOO: 40, AAPL: 35, MSFT: 25 })
    expect(r2).toEqual([{ t: 'MSFT', p: 75 }, { t: 'AAPL', p: 25 }])
  })
  it('reparto por desvío: alineado → según el objetivo; sin pesos → vacío', () => {
    const base = [{ t: 'A', valueUsd: 500 }, { t: 'B', valueUsd: 500 }]
    expect(allocByDrift(base, { A: 50, B: 50 })).toEqual([{ t: 'A', p: 50 }, { t: 'B', p: 50 }])
    expect(allocByDrift(base, { A: 0, B: 0 })).toEqual([])
    expect(allocByDrift([], {})).toEqual([])
  })
  it('el reparto suma exactamente el total (centavos)', () => {
    const parts = splitCents(100, [1, 1, 1])
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 10)
    expect(parts).toEqual([33.34, 33.33, 33.33])
  })
  it('no reparte si los porcentajes no suman 100 (Invest repartía igual)', () => {
    const r = splitAmount(1000, [{ t: 'A', p: 60 }, { t: 'B', p: 30 }])
    expect(r.ok).toBe(false)
    expect(r.error).toBe('sum')
    expect(r.sum).toBe(90)
    expect(allocReady([{ t: 'A', p: 99.6 }])).toBe(true)
    expect(splitAmount(0, [{ t: 'A', p: 100 }]).error).toBe('amount_required')
    const ok = splitAmount(400, [{ t: 'VOO', p: 60 }, { t: 'AAPL', p: 25 }, { t: 'MSFT', p: 15 }])
    expect(ok.rows.map(x => x.amount)).toEqual([240, 100, 60])
  })
})

describe('escalera sobre medias', () => {
  const rising = (n) => Array.from({ length: n }, (_, i) => 100 + i)
  it('lectura: precio, medias y RSI; menos de 25 cierres → null', () => {
    expect(ladderReading(rising(MIN_CLOSES - 1))).toBeNull()
    const rd = ladderReading(rising(250))
    expect(rd.price).toBe(349)
    expect(rd.smas[0]).toBeCloseTo(339.5) // media de los últimos 20
    expect(rd.smas.every(v => v != null)).toBe(true)
    expect(rd.rsi).toBe(100)
  })
  it('escaleras de Invest con sus nombres viejos', () => {
    expect(LADDERS.even).toEqual([0.25, 0.25, 0.25, 0.25])
    expect(LADDERS.long).toEqual([0.15, 0.2, 0.25, 0.4])
    expect(LADDERS.half200).toEqual([0.1, 0.15, 0.25, 0.5])
    expect(LEGACY_LADDERS).toEqual({ short: 'even', mid: 'long', long: 'half200' })
  })
  it('tramos y marca (·) cuando el precio está en o bajo la media', () => {
    const falling = Array.from({ length: 250 }, (_, i) => 400 - i)
    const r = ladderSplit(1000, [{ t: 'A', p: 100 }], { A: ladderReading(falling) }, 'even')
    expect(r.ok).toBe(true)
    const row = r.rows[0]
    expect(row.tramos.map(x => x.amount)).toEqual([250, 250, 250, 250])
    expect(row.tramos.every(x => x.below)).toBe(true)
    expect(row.reassigned).toBe(false)
  })
  it('un tramo sin media no pierde su dinero: se reasigna (Invest lo perdía)', () => {
    const r = ladderSplit(1000, [{ t: 'A', p: 100 }], { A: ladderReading(rising(120)) }, 'half200')
    const row = r.rows[0]
    expect(row.tramos[3].amount).toBeNull()
    expect(row.reassigned).toBe(true)
    const sum = row.tramos.reduce((a, x) => a + (x.amount || 0), 0)
    expect(sum).toBeCloseTo(1000, 6)
    expect(row.tramos[0].amount).toBe(200) // 10 / (10+15+25) × 1000
  })
  it('sin historia suficiente: el monto del símbolo queda entero, sin tramos', () => {
    const r = ladderSplit(500, [{ t: 'A', p: 50 }, { t: 'B', p: 50 }], { A: null, B: ladderReading(rising(250)) })
    expect(r.rows[0]).toMatchObject({ t: 'A', amount: 250, noHistory: true, tramos: null })
    expect(r.total).toBe(500)
  })
})

describe('proyección de aportes', () => {
  it('rendimiento 0: lo que pondrías', () => {
    const r = projectContributions({ monthly: 100, years: 10, rate: 0 })
    expect(r.value).toBeCloseTo(12000)
    expect(r.put).toBe(12000)
    expect(r.growth).toBeCloseTo(0)
    expect(r.byYear).toHaveLength(10)
  })
  it('interés compuesto mensual equivalente al anual', () => {
    // 1.000 iniciales al 10 % anual durante 1 año sin aportes ≈ 1.100 (más 1 centavo de aporte).
    const r = projectContributions({ monthly: 0.01, years: 1, rate: 10, initial: 1000 })
    expect(r.value).toBeCloseTo(1100.13, 1)
    const r2 = projectContributions({ monthly: 400, years: 10, rate: 5 })
    expect(r2.value).toBeGreaterThan(r2.put)
    // 400 × ((1,05^10 − 1) ÷ (1,05^(1/12) − 1)) = 400 × 154,36 ≈ 61.745
    expect(Math.round(r2.value)).toBe(61745)
  })
  it('rendimiento negativo resta', () => {
    expect(projectContributions({ monthly: 100, years: 5, rate: -5 }).growth).toBeLessThan(0)
  })
  it('valida años, rendimiento y montos', () => {
    expect(validateProjection({ monthly: 0, years: 10, rate: 5 }).fields).toEqual({ monthly: 'monthly_invalid' })
    expect(validateProjection({ monthly: 100, years: 0, rate: 5 }).fields).toEqual({ years: 'years_range' })
    expect(validateProjection({ monthly: 100, years: 2.5, rate: 5 }).fields).toEqual({ years: 'years_range' })
    expect(validateProjection({ monthly: 100, years: 51, rate: 5 }).fields).toEqual({ years: 'years_range' })
    expect(validateProjection({ monthly: 100, years: 10, rate: 25 }).fields).toEqual({ rate: 'rate_range' })
    expect(validateProjection({ monthly: 100, years: 10, rate: 5, initial: -1 }).fields).toEqual({ initial: 'initial_invalid' })
  })
})

describe('planes guardados', () => {
  const ts = 1763600000000
  const trade = { id: 'ptrade01', k: 'trade', ts, t: 'voo', ccy: 'USD', entry: 550, stop: 500, units: 4, cap: 20000, risk: 1 }
  const aporte = { id: 'paporte1', k: 'aporte', ts: ts - 1000, m: 400, cad: 'monthly', lad: 'even', alloc: [{ t: 'VOO', p: 60 }, { t: 'AAPL', p: 40 }], yrs: 10, rate: 5 }
  it('limpia y descarta lo que no sirve', () => {
    expect(normalizePlan(trade)).toMatchObject({ t: 'VOO', stop: 500, name: '' })
    expect(normalizePlan({ ...trade, stop: 600 }).stop).toBeNull() // stop sobre la entrada: inválido → estimado
    expect(normalizePlan({ ...trade, id: 'x' })).toBeNull()
    expect(normalizePlan({ ...trade, risk: 50 })).toBeNull()
    expect(normalizePlan({ ...trade, k: 'otro' })).toBeNull()
    expect(normalizePlan({ ...aporte, lad: 'short', cad: 'diario', alloc: [{ t: 'VOO', p: 60 }, { t: '!!', p: 40 }] })).toMatchObject({ lad: 'even', cad: 'monthly', alloc: [{ t: 'VOO', p: 60 }] })
    expect(normalizePlan({ ...trade, name: 'x'.repeat(80) }).name).toHaveLength(40)
  })
  it('lee invest_plans de los metadatos, el más nuevo primero y sin repetidos', () => {
    const user = { user_metadata: { [PLANS_KEY]: { v: 1, list: [aporte, trade, trade, { basura: 1 }] } } }
    expect(readPlans(user).map(p => p.id)).toEqual(['ptrade01', 'paporte1'])
    expect(readPlans(null)).toEqual([])
    expect(readPlans({ user_metadata: { [PLANS_KEY]: 'x' } })).toEqual([])
  })
  it('topes: cantidad y tamaño', () => {
    const many = Array.from({ length: MAX_PLANS + 1 }, (_, i) => ({ ...trade, id: `pp${String(i).padStart(4, '0')}`, ts: ts + i }))
    expect(validatePlans(many).error).toBe('plans_full')
    expect(validatePlans(many.slice(0, MAX_PLANS)).ok).toBe(true)
    // 20 planes de aportes con 20 símbolos cada uno no entran en el tope de bytes.
    const big = Array.from({ length: MAX_PLANS }, (_, i) => ({ ...aporte, id: `pb${String(i).padStart(4, '0')}`, name: 'n'.repeat(40), alloc: Array.from({ length: 20 }, (_, j) => ({ t: `TICKER${j}.SN`, p: 5 })) }))
    expect(plansBytes(big)).toBeGreaterThan(MAX_PLANS_BYTES)
    expect(validatePlans(big).error).toBe('plans_too_big')
    // Pero 20 planes normales sí.
    const normal = Array.from({ length: MAX_PLANS }, (_, i) => ({ ...(i % 2 ? trade : aporte), id: `pn${String(i).padStart(4, '0')}` }))
    expect(validatePlans(normal).ok).toBe(true)
  })
  it('agregar, editar (mismo id), borrar y deshacer', () => {
    let list = upsertPlan([], trade).list
    list = upsertPlan(list, aporte).list
    expect(list.map(p => p.id)).toEqual(['ptrade01', 'paporte1'])
    const edited = upsertPlan(list, { ...trade, entry: 540, name: 'VOO de diciembre' }).list
    expect(edited).toHaveLength(2)
    expect(edited.find(p => p.id === 'ptrade01')).toMatchObject({ entry: 540, name: 'VOO de diciembre' })
    const del = removePlan(edited, 'ptrade01')
    expect(del.list.map(p => p.id)).toEqual(['paporte1'])
    expect(removePlan(edited, 'nada').ok).toBe(false)
    expect(restorePlan(del.list, del.removed, del.index).list.map(p => p.id)).toEqual(['ptrade01', 'paporte1'])
    expect(upsertPlan(list, { id: 'mal' }).error).toBe('plan_invalid')
  })
  it('plan desde la calculadora: guarda el stop que eligió la persona', () => {
    const sized = sizeInUsd({ entry: 550, stop: 500, fx: 1, capital: 20000, riskPct: 1, ticker: 'VOO' })
    const p = tradePlanFrom({ ticker: 'VOO', entry: 550, stop: 500, capital: 20000, risk: 1 }, sized, { now: ts, id: 'pcalc001' })
    expect(p).toMatchObject({ id: 'pcalc001', k: 'trade', t: 'VOO', stop: 500, units: sized.units })
    expect(newPlanId(ts, () => 0.5)).toMatch(/^p[a-z0-9]{4,20}$/)
  })
  it('riesgo de un plan con la tasa de hoy', () => {
    expect(planRisk(normalizePlan(trade), 1)).toMatchObject({ usd: 200, pct: 0.01, estimated: false })
    // Un plan viejo sin stop ya no se estima con −8 %: queda "sin stop".
    expect(planRisk(normalizePlan({ ...trade, stop: null }), 1)).toMatchObject({ usd: null, noStop: true, estimated: false })
    expect(planRisk(normalizePlan(trade), null)).toBeNull()
  })
})

describe('montos escritos a mano', () => {
  it('los grupos de miles no se leen como decimales', () => {
    expect(amount('10.000')).toBe(10000)
    expect(amount('1.250.000')).toBe(1250000)
    expect(amount('10,000')).toBe(10000)
    expect(amount('10.000,50')).toBe(10000.5)
    expect(amount('2.5')).toBe(2.5)
    expect(amount('400')).toBe(400)
    expect(amount('')).toBeNaN()
  })
})

describe('revisión 23-nov: moneda, redondeo y cambios puntuales', () => {
  const base = { id: 'pabc1234', k: 'trade', ts: 1763600000000, t: 'VOD.L', entry: 250, stop: 230, units: 395, cap: 10000, risk: 1 }
  it('acepta GBp/ZAc/ILA y nunca toma peniques por dólares', () => {
    expect(normalizePlan({ ...base, ccy: 'GBp' }).ccy).toBe('GBp')
    expect(normalizePlan({ ...base, t: 'NPN.JO', ccy: 'ZAc' }).ccy).toBe('ZAc')
    // Moneda inválida: la del sufijo del símbolo, o null; nunca 'USD' a ciegas.
    expect(normalizePlan({ ...base, ccy: 'gbp!' }).ccy).toBe('GBp')
    expect(normalizePlan({ ...base, t: 'ABC.ZZ', ccy: null }).ccy).toBeNull()
    expect(normalizePlan({ ...base, t: 'AAPL', ccy: undefined }).ccy).toBe('USD')
    // Con la tasa de GBp (GBP × 100) el riesgo del plan es 1 %, no 79 %.
    const p = normalizePlan({ ...base, ccy: 'GBp' })
    const risk = planRisk(p, 0.79 * 100)
    expect(risk.pct).toBeCloseTo(0.01, 3)
    expect(planRisk(p, null)).toBeNull()
  })
  it('precios bajo 1 guardan 8 cifras significativas (SHIB, DOGE)', () => {
    const p = normalizePlan({ ...base, t: 'SHIB-USD', ccy: 'USD', entry: 0.000012345, stop: 0.000009876, units: 1e8 })
    expect(p.entry).toBe(0.000012345)
    expect(p.stop).toBe(0.000009876)
    const q = normalizePlan({ ...base, t: 'X', ccy: 'USD', entry: 0.35, stop: 0.322 })
    expect(q.stop).toBe(0.322)
    expect(normalizePlan({ ...base, ccy: 'GBp', entry: 1234.5678912 }).entry).toBe(1234.567891)
  })
  it('applyPlanChange: upsert, remove (aunque ya no esté) y restore sobre la lista dada', () => {
    const a = normalizePlan({ ...base, ccy: 'GBp' })
    const b = normalizePlan({ ...base, id: 'pdef5678', ts: base.ts + 1, t: 'VOO', ccy: 'USD' })
    expect(applyPlanChange([a], { op: 'upsert', plan: b }).list.map(p => p.id)).toEqual(['pdef5678', 'pabc1234'])
    expect(applyPlanChange([a, b], { op: 'remove', id: 'pabc1234' }).list.map(p => p.id)).toEqual(['pdef5678'])
    expect(applyPlanChange([b], { op: 'remove', id: 'pabc1234' }).ok).toBe(true)
    expect(applyPlanChange([b], { op: 'restore', plan: a, index: 1 }).list).toHaveLength(2)
    expect(applyPlanChange([b], { op: 'x' }).ok).toBe(false)
  })
  it('allocSaveable: suma 100 y cada % de 0,1 o más', () => {
    expect(allocSaveable([{ t: 'A', p: 60 }, { t: 'B', p: 40 }])).toBe(true)
    expect(allocSaveable([{ t: 'A', p: 99.95 }, { t: 'B', p: 0.05 }])).toBe(false)
    expect(allocSaveable([{ t: 'A', p: 50 }])).toBe(false)
  })
})

describe('proyección con escenario malo (D8)', () => {
  it('6 % real por defecto y el escenario malo 4 puntos abajo, con piso en el mínimo', async () => {
    const { DEFAULT_PROJ, badScenarioRate, PROJ_RATE_MIN } = await import('./investPlan.js')
    expect(DEFAULT_PROJ.rate).toBe(6)
    expect(badScenarioRate(6)).toBe(2)
    expect(badScenarioRate(PROJ_RATE_MIN)).toBe(PROJ_RATE_MIN)
  })
  it('el escenario malo siempre da menos que el supuesto y con 0 % es solo lo aportado', () => {
    const r = projectContributions({ monthly: 100, years: 10, rate: 6 })
    expect(r.bad.rate).toBe(2)
    expect(r.bad.value).toBeLessThan(r.value)
    const flat = projectContributions({ monthly: 100, years: 1, rate: 4 })
    expect(flat.bad.value).toBeCloseTo(1200)
  })
})
