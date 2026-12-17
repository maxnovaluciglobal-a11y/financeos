// src/utils/investGainSplit.js — "¿De dónde viene tu ganancia?" en Resumen
// (benchmark 18-dic-2026, P2, y decisión 9 de Walter): la Ganancia total
// separada en precio, dividendos y efecto del dólar, en la moneda de la
// persona. Lógica pura, sin textos.
//
// La cuenta (todo lo demás sale de las cifras comunes, utils/investAccount.js):
//  · En US$: dividendos = los cobrados en el libro; precio = el resto de la
//    Ganancia total (incluye ventas y, si hubiera activos en otra moneda, su
//    tipo de cambio frente al dólar).
//  · En moneda local, con r = moneda local por US$:
//      precio    = precio en US$ × r de hoy
//      dividendos = dividendos en US$ × r de hoy
//      dólar     = Σ aporte_i en US$ × (r de hoy − r del día del aporte i)
//    y la suma es exactamente la ganancia en moneda local: lo que vale hoy en
//    tu moneda menos lo que pusiste en tu moneda el día que lo pusiste.
//  · El r de cada aporte: el que trae la operación si está en tu moneda
//    (op.fx); si no, el cierre del tipo de cambio de ese día (o el último
//    anterior) en la serie histórica. Sin serie para algún aporte, aportes sin
//    fecha (posiciones cargadas a su costo) o aportes que no cuadran con lo
//    depositado: no se inventa nada y va solo en US$, precio y dividendos
//    (reason 'noFx', la pantalla lo dice).
// Es una referencia para entender el resultado, no un cálculo de impuestos.
const EPS = 0.005
const fin = (n) => typeof n === 'number' && Number.isFinite(n)
const r2 = (n) => Math.round(n * 100) / 100

// Cierre del día `date` (YYYY-MM-DD) o el último anterior. rows ordenadas o no.
// Antes del primer cierre de la serie: null (no se adivina hacia atrás).
export function rateOn(rows, date) {
  if (!Array.isArray(rows) || !rows.length || !date) return null
  let best = null
  for (const r of rows) {
    const d = String(r?.date || '').slice(0, 10)
    const c = Number(r?.close)
    if (!d || !(c > 0) || d > date) continue
    if (!best || d > best.date) best = { date: d, close: c }
  }
  return best ? best.close : null
}

// gainUsd: la Ganancia total (dep.gain). dividendsUsd: los dividendos del
// libro que están dentro de esa ganancia (0 si la base es el costo).
// local: { ccy, rateNow, rows (serie del tipo de cambio: { date, close } en
// moneda local por US$), flows (investCash.contributionFlows), contributedUsd }
// o null si la persona usa US$.
// → { mode: 'usd' | 'local', ccy, price, dividends, fx, total, from, to, n, reason } o null.
export function gainSplit({ gainUsd, dividendsUsd = 0, local = null } = {}) {
  if (!fin(gainUsd)) return null
  const div = fin(dividendsUsd) && Math.abs(dividendsUsd) >= EPS ? dividendsUsd : 0
  const usd = (reason = null) => {
    const dividends = r2(div)
    const total = r2(gainUsd)
    return { mode: 'usd', ccy: 'USD', price: r2(total - dividends), dividends, fx: null, total, from: null, to: null, n: 0, reason }
  }
  const ccy = local?.ccy ? String(local.ccy).toUpperCase() : 'USD'
  if (ccy === 'USD') return usd(null)
  const rateNow = Number(local.rateNow)
  const flows = Array.isArray(local.flows) ? local.flows.filter(f => f && fin(f.usd) && Math.abs(f.usd) >= EPS) : []
  const sum = flows.reduce((a, f) => a + f.usd, 0)
  const contributed = Number(local.contributedUsd)
  // Los aportes con fecha tienen que ser todo lo depositado; si falta una parte
  // (posiciones sin operaciones, montos sin convertir), el dólar quedaría mal.
  const tol = Math.max(0.5, Math.abs(contributed) * 0.001)
  if (!(rateNow > 0) || !flows.length || !fin(contributed) || Math.abs(sum - contributed) > tol) return usd('noFx')
  let fx = 0, paid = 0
  for (const f of flows) {
    const r = f.fx > 0 && f.ccy && String(f.ccy).toUpperCase() === ccy ? Number(f.fx) : rateOn(local.rows, f.date)
    if (!(r > 0)) return usd('noFx')
    fx += f.usd * (rateNow - r)
    paid += f.usd * r
  }
  // Redondeo a centavos y el total como suma de las partes: siempre cuadran.
  const dividends = r2(div * rateNow)
  const price = r2((gainUsd - div) * rateNow)
  const fxPart = r2(fx)
  return {
    mode: 'local', ccy, price, dividends, fx: fxPart, total: r2(price + dividends + fxPart),
    from: Math.abs(sum) >= EPS ? paid / sum : null, to: rateNow, n: flows.length, reason: null,
  }
}

// Las partes que se muestran, en orden: precio siempre; dividendos si hubo;
// dólar si se pudo calcular. → [[key, value]]
export function splitRows(split) {
  if (!split) return []
  const out = [['price', split.price]]
  if (Math.abs(split.dividends) >= EPS) out.push(['dividends', split.dividends])
  if (split.fx != null) out.push(['fx', split.fx])
  return out
}
