// src/pages/Investments/hub/tickerSearch.js — ranking del buscador de tickers.
//
// Invest no tiene API de búsqueda (inventario 07, gsMatches): el universo es
// lo de la persona (portafolio y lista) más una lista corta de tickers
// conocidos con su nombre. Cualquier ticker válido escrito se puede abrir
// igual ("Abrir la ficha de T"), y la ficha dice si la API no lo encuentra.
// Lógica pura: sin red ni almacenamiento.
export const SEARCH_TICKER_RE = /^[\^A-Z0-9.\-=]{1,15}$/

// Nombres propios, no se traducen.
export const POPULAR = [
  ['SPY', 'SPDR S&P 500 ETF'], ['QQQ', 'Invesco QQQ (Nasdaq 100)'], ['VOO', 'Vanguard S&P 500 ETF'], ['VT', 'Vanguard Total World Stock ETF'],
  ['IWM', 'iShares Russell 2000 ETF'], ['GLD', 'SPDR Gold Shares'], ['ECH', 'iShares MSCI Chile ETF'], ['EWZ', 'iShares MSCI Brazil ETF'],
  ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['NVDA', 'NVIDIA'], ['AMZN', 'Amazon'], ['GOOGL', 'Alphabet (Google)'], ['META', 'Meta Platforms'],
  ['TSLA', 'Tesla'], ['BRK-B', 'Berkshire Hathaway'], ['JPM', 'JPMorgan Chase'], ['KO', 'Coca-Cola'], ['MELI', 'MercadoLibre'],
  ['BTC-USD', 'Bitcoin'], ['ETH-USD', 'Ethereum'],
].map(([t, name]) => ({ t, name }))

// América Latina (I-12, 17-dic-2026): ADR y ETF de la región, para que el
// buscador los encuentre por nombre ("ecopetrol", "bancolombia", "credicorp"). Sin apps de
// finanzas o inversión de consumo: la app no nombra competidores.
// Las acciones locales de Brasil, México y Chile están en follow/assetInfo.js.
export const LATAM = [
  ['EC', 'Ecopetrol'], ['CIB', 'Bancolombia (Grupo Cibest)'], ['AVAL', 'Grupo Aval'], ['GXG', 'Global X MSCI Colombia ETF'],
  ['BAP', 'Credicorp'], ['BVN', 'Buenaventura'], ['SCCO', 'Southern Copper'], ['IFS', 'Intercorp Financial Services'], ['EPU', 'iShares MSCI Peru ETF'],
  ['YPF', 'YPF'], ['GGAL', 'Grupo Financiero Galicia'], ['BMA', 'Banco Macro'], ['PAM', 'Pampa Energía'], ['TGS', 'Transportadora de Gas del Sur'],
  ['CEPU', 'Central Puerto'], ['LOMA', 'Loma Negra'], ['GLOB', 'Globant'], ['ARGT', 'Global X MSCI Argentina ETF'],
  ['BCH', 'Banco de Chile'], ['ENIC', 'Enel Chile'], ['LTM', 'LATAM Airlines'], ['CCU', 'Compañía Cervecerías Unidas'],
  ['STNE', 'StoneCo'], ['ABEV', 'Ambev'], ['GGB', 'Gerdau'],
  ['SID', 'Companhia Siderúrgica Nacional (CSN)'], ['SUZ', 'Suzano'], ['SBS', 'Sabesp'], ['UGP', 'Ultrapar'], ['BSBR', 'Banco Santander Brasil'],
  ['FMX', 'FEMSA'], ['KOF', 'Coca-Cola FEMSA'], ['ASR', 'Grupo Aeroportuario del Sureste'], ['PAC', 'Grupo Aeroportuario del Pacífico'],
  ['OMAB', 'Grupo Aeroportuario Centro Norte'], ['TV', 'Televisa'], ['EWW', 'iShares MSCI Mexico ETF'],
  ['CPA', 'Copa Holdings'], ['ILF', 'iShares Latin America 40 ETF'],
].map(([t, name]) => ({ t, name }))

// Sin tildes, sin mayúsculas y sin espacios ni signos: "mercado libre" y
// "América Móvil" encuentran "MercadoLibre" y "America Movil".
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const squash = (s) => norm(s).replace(/[^a-z0-9]/g, '')

// groups: [{ key: 'portfolio'|'watch'|'popular', items: [{ t, name? }] }]
// Devuelve [{ t, name, group, open? }] — open: true es "Abrir la ficha de T".
export function searchMatches(query, groups, { maxEmpty = 8, max = 7 } = {}) {
  const q = String(query || '').trim()
  const byT = new Map()
  const all = []
  for (const g of groups || []) {
    for (const it of g.items || []) {
      const t = String(it.t || '').toUpperCase()
      if (!t) continue
      const prev = byT.get(t)
      // Repetido: manda el primer grupo (portafolio > lista > conocidos) y se
      // completa el nombre si el primero no lo tenía.
      if (prev) { if (!prev.name && it.name) prev.name = it.name; continue }
      const x = { t, name: it.name || null, group: g.key }
      byT.set(t, x)
      all.push(x)
    }
  }
  if (!q) return all.filter(x => x.group !== 'popular').slice(0, maxEmpty)
  const up = q.toUpperCase(), low = squash(q)
  const byName = (x) => !!(low && x.name && squash(x.name).includes(low))
  const score = (x) => (x.t.startsWith(up) ? 0 : x.t.includes(up) ? 1 : byName(x) ? 2 : 9)
  const scored = all.map(x => ({ x, s: score(x) })).filter(o => o.s < 9)
    .sort((a, b) => a.s - b.s || a.x.t.length - b.x.t.length || a.x.t.localeCompare(b.x.t))
  const out = scored.slice(0, max).map(o => o.x)
  // "Abrir la ficha de T" solo si lo escrito puede ser un símbolo y no es el
  // comienzo de un nombre: "apple" ya encuentra AAPL y no ofrece abrir "APPLE"
  // (I-12). Con 1 o 2 letras ("V", "KO") se sigue ofreciendo: son símbolos.
  const startsName = (x) => !!x.name && (squash(x.name).startsWith(low) || norm(x.name).split(/[^a-z0-9]+/).some(w => w && w.startsWith(low)))
  const named = low.length >= 3 && all.some(startsName)
  if (SEARCH_TICKER_RE.test(up) && !named && !out.some(x => x.t === up)) out.push({ t: up, name: null, group: 'typed', open: true })
  return out
}

// Qué abre Enter (y qué cotización se adelanta) sin una fila elegida con las
// flechas: el símbolo escrito si está entre los resultados (exacto o "Abrir la
// ficha de T"); si lo escrito es un nombre ("apple"), el primer resultado.
// Así nunca se busca la cotización de "APPLE" ni se dice que no existe.
export function defaultPick(query, results) {
  const up = String(query || '').trim().toUpperCase()
  if (!up) return null
  if ((results || []).some(r => r.t === up)) return up
  return results?.[0]?.t || null
}
