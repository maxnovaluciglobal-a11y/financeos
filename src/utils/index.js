// src/utils/index.js

// Import de solo es.js (estático, para el fallback síncrono) + la caché
// compartida de idiomas cargados dinámicamente (langCache.js, la misma que usa
// useT.js) — NO el agregador translations.js con los 4 idiomas. translateOrRaw()
// de abajo solo necesita el idioma ACTIVO del usuario (siempre `lang` viene de
// useT() en el caller, ver CategoryDonut/Income/Movements/Import/Budgets) + el
// fallback a español, nunca los 4 a la vez — mismo patrón que useT.js: si el
// idioma activo todavía no terminó de cargar (justo tras un cambio de idioma),
// cae a español hasta que el efecto de useT() dispare un re-render.
import { es } from '../i18n/es.js'
import { langCache } from '../i18n/langCache.js'
import config from '../config.js'

export const uid = () => Math.random().toString(36).slice(2, 10)

// Fecha y mes LOCALES (YYYY-MM-DD / YYYY-MM). No usar toISOString() para esto:
// devuelve la fecha en UTC, y en LatAm (UTC-3 a UTC-6) después de ~21 h ya es
// "mañana" en UTC — un gasto registrado de noche quedaba con la fecha del día
// siguiente (y el último día del mes, en el mes siguiente).
const pad2 = (n) => String(n).padStart(2, '0')
export const localDateStr = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export const localMonthStr = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
export const today = () => localDateStr()
export const currentMonth = () => localMonthStr()

// ── DINERO: locale, decimales y símbolo ──────────────────────────────────────
// Seteado desde AppContext/DemoContext según la moneda (y el idioma) del usuario
// (default es-CL = separador punto, comportamiento histórico). Evita que un
// cliente en USA/México/Portugal vea el separador chileno.
//
// Decimales (08-oct-2026, decisión de Walter): los montos se muestran con los
// decimales de la moneda — config.currencyDecimals (CLP/COP/PYG… 0) y 2 para el
// resto (USD/EUR/MXN…). Antes todo se redondeaba a enteros y un gasto de
// US$42.50 se veía como "US$43". Para una moneda de 2 decimales se muestran
// SIEMPRE los 2 ("$1,250.00", no "$1,250"): las cifras van en columnas con
// tabular-nums (.num) y un ".00" que aparece y desaparece desalinea la lista y
// hace que dos montos del mismo tipo se lean distinto. Los ejes compactos de
// los gráficos (K/M) siguen enteros.
let _moneyLocale = 'es-CL'
let _moneyCurrency = 'CLP'
let _moneyLang = 'es'
let _moneyDecimals = 0
const CURRENCY_LOCALE = {
  CLP: 'es-CL', COP: 'es-CO', ARS: 'es-AR', PEN: 'es-PE', VES: 'es-VE',
  MXN: 'es-MX', USD: 'en-US', EUR: 'pt-PT', BRL: 'pt-BR',
}
// El euro no tiene "un" país: el formato sigue al idioma de la interfaz
// (de → "1.234,50 €", es → "1234,50 €", en → "€1,234.50"). Sin idioma, el
// histórico pt-PT.
const EUR_LOCALE_BY_LANG = { de: 'de-DE', es: 'es-ES', pt: 'pt-PT', en: 'en-IE' }

// Símbolo por moneda (fuente única; antes había 8 copias por página).
export const CURRENCY_SYMBOLS = { CLP: '$', USD: 'US$', EUR: '€', VES: 'Bs.', MXN: '$', ARS: '$', COP: '$', PEN: 'S/', PYG: '₲', UYU: '$U', BRL: 'R$' }

// Decimales que se muestran (y que acepta el teclado de QuickAdd) para una
// moneda: mapa explícito en config, 2 para lo que no está.
export function currencyDecimals(code, map = config.currencyDecimals) {
  const d = map?.[code]
  return Number.isInteger(d) && d >= 0 ? d : 2
}

// Locale de formato de una moneda cualquiera (ej. la vista previa del onboarding,
// antes de guardar la moneda elegida). `language` solo cambia algo para EUR.
export const localeForCurrency = (currency, language) =>
  (currency === 'EUR' && EUR_LOCALE_BY_LANG[language]) || CURRENCY_LOCALE[currency] || 'es-CL'

export function setMoneyLocale(currency, language) {
  _moneyCurrency = currency || 'CLP'
  if (language) _moneyLang = language
  _moneyLocale = localeForCurrency(_moneyCurrency, _moneyLang)
  _moneyDecimals = currencyDecimals(_moneyCurrency)
}
// Locale activo, para los toLocaleString sueltos que no pasan por fmtMoney.
export const moneyLocale = () => _moneyLocale
export const moneyDecimals = () => _moneyDecimals
// Moneda activa de la persona (la que fijó setMoneyLocale).
export const moneyCurrency = () => _moneyCurrency

// Símbolo de la moneda en el idioma activo. Único caso especial: en inglés el
// dólar es "$" (así lo escribe un usuario de EE. UU.); en español/portugués/
// alemán sigue "US$" para no confundirlo con el peso.
export function currencySymbol(code = _moneyCurrency, language = _moneyLang) {
  if (code === 'USD' && language === 'en') return '$'
  return CURRENCY_SYMBOLS[code] || '$'
}

// ¿El símbolo va después de la cifra? Solo el euro fuera del inglés
// ("42,50 €" en de/es/pt; "€42.50" en en-IE).
const symbolAfter = (symbol, locale = _moneyLocale) => symbol === '€' && !String(locale).startsWith('en')

// ── Locale de FECHAS ─────────────────────────────────────────────────────────
// Ojo: las fechas NO siguen a la moneda sino al IDIOMA de la interfaz. Un usuario
// en inglés con cuenta en USD debe ver "Sep 2028", no "sept 2028". Por eso este
// locale es independiente de _moneyLocale.
let _dateLocale = 'es-CL'
const LANG_DATE_LOCALE = { es: 'es-CL', en: 'en-US', pt: 'pt-BR', de: 'de-DE' }
export function setDateLocale(language) {
  _dateLocale = LANG_DATE_LOCALE[language] || 'es-CL'
}
export const dateLocale = () => _dateLocale
// Mes abreviado en el idioma de la interfaz ("Ene"/"Jan"/"Jan"/"Jan"), sin el
// punto final que agregan algunos locales ("jan.", "Jan."). monthIndex: 0..11.
export function monthShortName(monthIndex, locale = _dateLocale) {
  let s = ''
  try { s = new Date(2000, monthIndex, 1).toLocaleDateString(locale, { month: 'short' }) } catch { /* idioma no soportado: queda el valor por defecto */ }
  s = String(s).replace(/\.$/, '')
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}
// "Mar 2026" / "Mär 2026" a partir de 'YYYY-MM'.
export function monthYearLabel(ym, locale = _dateLocale) {
  if (!ym) return ''
  const [y, mo] = String(ym).split('-')
  return `${monthShortName(Number(mo) - 1, locale)} ${y}`
}

// "diciembre de 2026" / "December 2026" a partir de 'YYYY-MM' (títulos: el mes
// en palabras, nunca "2026-12").
export function monthYearLongLabel(ym, locale = _dateLocale) {
  if (!ym) return ''
  const [y, mo] = String(ym).split('-').map(Number)
  try { return new Date(y, mo - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' }) } catch { return monthYearLabel(ym, locale) }
}

// Formateo de moneda con locale/símbolo FIJOS, para las calculadoras fiscales
// por país (AhorroFiscal, HipotecaUF, ResicoMX, IRSPortugal, IRPFEspana,
// MultiDolarAR, Multimoneda...) — a diferencia de fmtMoney/_moneyLocale, acá
// el locale no sigue la moneda de la cuenta del usuario: una calculadora de
// Chile siempre muestra CLP en es-CL, aunque el usuario tenga la cuenta en USD.
export const fmtFixed = (n, locale, symbol = '$') =>
  `${symbol}${Math.round(Number(n) || 0).toLocaleString(locale)}`

// Cifra SIN símbolo con los decimales de la moneda activa (conserva el signo).
// Para los textos que arman el símbolo aparte o necesitan el número solo.
// Redondeo decimal sin el error binario de x*100 (1.005 -> 1.01, no 1.00;
// FIN-13): desplaza la coma con notación exponencial y redondea el valor
// absoluto (mitad hacia afuera, igual para negativos).
export function roundTo(n, decimals = 2) {
  const x = Number(n) || 0
  const abs = Math.abs(x)
  let v = Number(`${Math.round(Number(`${abs}e${decimals}`))}e-${decimals}`)
  if (!Number.isFinite(v)) v = Math.round(abs * 10 ** decimals) / 10 ** decimals
  return x < 0 ? -v : v
}

export function fmtAmount(n, decimals = _moneyDecimals, locale = _moneyLocale) {
  let v = roundTo(n, decimals)
  if (Object.is(v, -0)) v = 0
  return v.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

// Monto con símbolo, SIEMPRE en valor absoluto (el signo lo pone quien llama,
// con MINUS (U+2212), nunca con "-": MINUS + fmtMoney(x)). "$42.50" / "$42.500" / "42,50 €".
export const fmtMoney = (n, symbol = '$') => {
  const num = fmtAmount(Math.abs(Number(n) || 0))
  return symbolAfter(symbol) ? `${num}\u00a0${symbol}` : symbol + num
}

// Igual que fmtMoney pero con signo menos tipográfico para negativos
// ("−$1,250.00"), para saldos/proyecciones que pueden quedar en rojo.
export const fmtSignedMoney = (n, symbol = '$') =>
  (Number(n) < 0 && fmtAmount(Math.abs(n)) !== fmtAmount(0) ? '\u2212' : '') + fmtMoney(n, symbol)

// Partes de un monto para dibujarlo con jerarquía (<Amount>, UI-M2): el signo,
// el símbolo (antes o después de la cifra), la parte entera y los centavos con
// su separador. Misma fuente que fmtMoney/fmtSignedMoney: concatenadas dan el
// mismo texto. `plus` antepone "+" a los positivos (ingresos, "Te queda").
export function fmtMoneyParts(n, symbol = '$', { signed = true, plus = false } = {}) {
  const v = Number(n) || 0
  const num = fmtAmount(Math.abs(v))
  const isZero = num === fmtAmount(0)
  const sign = signed && v < 0 && !isZero ? MINUS : plus && v > 0 && !isZero ? '+' : ''
  let int = num, frac = ''
  if (_moneyDecimals > 0) {
    const dec = (1.1).toLocaleString(_moneyLocale).charAt(1)
    const i = num.lastIndexOf(dec)
    if (i > 0) { int = num.slice(0, i); frac = num.slice(i) }
  }
  const after = symbolAfter(symbol)
  return { sign, pre: after ? '' : symbol, int, frac, post: after ? '\u00a0' + symbol : '' }
}

// Monto formateado para una moneda/idioma cualquiera, sin tocar el estado
// global (ej. la vista previa del onboarding antes de guardar la moneda).
export function fmtMoneyFor(n, currency, language) {
  const locale = localeForCurrency(currency, language)
  const symbol = currencySymbol(currency, language)
  const num = fmtAmount(Math.abs(Number(n) || 0), currencyDecimals(currency), locale)
  return symbolAfter(symbol, locale) ? `${num}\u00a0${symbol}` : symbol + num
}

// Monto compacto para listas/tarjetas de gráficos con poco ancho ("$12.5K",
// "$1.8M"). Bajo el umbral se muestra completo, con centavos si la moneda los
// tiene: en USD/EUR el umbral es 10 000 (un "$1K" por $1,250.00 esconde
// demasiado); en CLP/COP sigue en 1 000 como siempre (ahí 1 000 es poco).
// Valor absoluto, como fmtMoney.
const COMPACT_UNITS = {
  en: ['K', 'M'],
  es: ['\u00a0mil', '\u00a0M'],
  pt: ['\u00a0mil', '\u00a0mi'],
  de: ['\u00a0Tsd.', '\u00a0Mio.'],
}
export function fmtMoneyCompact(n, symbol = '$') {
  const a = Math.abs(Number(n) || 0)
  const threshold = _moneyDecimals > 0 ? 10_000 : 1000
  if (a < threshold) return fmtMoney(a, symbol)
  const mill = a >= 1_000_000
  const v = mill ? a / 1_000_000 : a / 1000
  const maxFrac = mill || _moneyDecimals > 0 ? 1 : 0
  // La abreviatura que se usa en cada idioma (ronda 3): "62 mil" en español y
  // portugués, "62 Tsd." en alemán; la "K" queda solo en inglés.
  const [k, m] = COMPACT_UNITS[_moneyLang] || COMPACT_UNITS.en
  const num = v.toLocaleString(_moneyLocale, { maximumFractionDigits: maxFrac }) + (mill ? m : k)
  return symbolAfter(symbol) ? `${num}\u00a0${symbol}` : symbol + num
}

// Signo menos tipográfico (U+2212) y espacio fino sin corte (U+202F) antes de
// "%" y de las unidades K/M: la misma regla que Invest ("Narrow-Space Percent",
// invest-web/DESIGN.md). Nunca el guion ASCII para un negativo (UI-Q3).
export const MINUS = '−'
export const NNBSP = ' '

// Eje compacto de gráficos en el locale del dinero: 950 → "950",
// 12 000 → "12 K", 1 500 000 → "1,5 M" (es/pt/de) o "1.5 M" (en) (UI-Q2).
// Enteros salvo en millones: un eje con centavos no se lee.
// (recharts llama tickFormatter(valor, índice): un segundo argumento que no es
// un string se ignora.)
export function fmtAxis(v, locale) {
  if (typeof locale !== 'string') locale = _moneyLocale
  const n = Number(v) || 0
  const a = Math.abs(n)
  const sign = n < 0 ? MINUS : ''
  const num = (x, frac) => x.toLocaleString(locale, { minimumFractionDigits: frac, maximumFractionDigits: frac })
  if (a >= 1_000_000) return sign + num(a / 1_000_000, 1) + NNBSP + 'M'
  // M14 (QA): bajo 10 K con decimales (hasta 2, sin ceros de más): los ticks
  // 750 · 1.500 · 2.250 ya no salen "2 K, 2 K".
  if (a >= 1000 && a < 10_000 && a % 1000 !== 0) return sign + (a / 1000).toLocaleString(locale, { maximumFractionDigits: 2 }) + NNBSP + 'K'
  if (a >= 1000) return sign + num(Math.round(a / 1000), 0) + NNBSP + 'K'
  return sign + num(Math.round(a), 0)
}

// Número SIN símbolo, con el mismo locale que el dinero. Usar SIEMPRE en vez de
// toLocaleString('es-CL') hardcodeado: si no, un usuario en US/BR/PT ve
// separadores chilenos aunque su moneda sea otra.
export const fmtNum = (n, maxFrac = 0) =>
  (Number(n) || 0).toLocaleString(_moneyLocale, { maximumFractionDigits: maxFrac })

// Porcentaje a partir de una FRACCIÓN (0.54 → "54,0 %"), con Intl en el locale
// del dinero (la coma decimal coincide con la del monto de al lado), U+202F
// antes de "%" y U+2212 para negativos (UI-Q2). `signed` agrega "+" a los
// positivos (deltas). "54.0%" con punto se leía como cincuenta y cuatro mil en
// es/pt/de.
export function fmtPct(n, { decimals = 1, signed = false, locale = _moneyLocale } = {}) {
  const v = Number(n) || 0
  let body
  try {
    body = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: decimals, maximumFractionDigits: decimals })
      .formatToParts(Math.abs(v))
      .filter((p) => p.type !== 'percentSign' && p.type !== 'literal')
      .map((p) => p.value).join('')
  } catch {
    body = (Math.abs(v) * 100).toFixed(decimals)
  }
  // "−0,0 %" no existe: un valor que redondea a cero no lleva signo.
  const sign = !/[1-9]/.test(body) ? '' : v < 0 ? MINUS : signed ? '+' : ''
  return sign + body + NNBSP + '%'
}

// Porcentaje que ya viene en puntos (0–100: tasas fiscales, "25" de meta de
// ahorro, comisión AFP 1,16) con el mismo formato que fmtPct: separador
// decimal del idioma y U+202F antes de "%" (UI-Q6). Sin `decimals`, los
// decimales justos: 25 → "25 %", 0,6 → "0,6 %", 1,16 → "1,16 %".
export function fmtPctPoints(n, decimals) {
  const v = Number(n) || 0
  const d = decimals ?? (Number.isInteger(v) ? 0 : Number.isInteger(Math.round(v * 1000) / 100) ? 1 : 2)
  return fmtPct(v / 100, { decimals: d })
}

// Número con decimales en el idioma del dinero ("0,4" / "0.4"), para cifras que
// no son dinero ni porcentaje (meses de colchón).
export function fmtDecimal(n, decimals = 1, locale = _moneyLocale) {
  const v = Number(n) || 0
  try { return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v).replace('-', MINUS) }
  catch { return v.toFixed(decimals) }
}

// Fecha corta de fila en el idioma de la interfaz: "15 oct" / "Oct 15" /
// "15. Okt." (UI-Q7). Antes era "10-15" (el ISO recortado).
export function fmtDayMonth(iso, locale = _dateLocale) {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return String(iso)
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))
  } catch {
    return `${d}/${m}`
  }
}

export const fmtDate = (iso) => {
  if (!iso) return ''
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

// Paleta derivada de la marca moyiq (morados, colores de dato, grises y el
// 7.º tono verde azulado de tokens.css) — cosmético (dots/badges de categoría),
// sin relación con datos financieros reales. Los colores ya guardados con la
// marca anterior se convierten al leer (utils/legacyColors.js).
export const CAT_COLORS = {
  Vivienda: '#3C2282',       // purple-700
  Alimentación: '#1FB57A',   // green-500
  Transporte: '#B07414',     // amber-600
  Salud: '#0E8C8C',          // teal-600
  Educación: '#6B6F78',      // gray-600
  Entretenimiento: '#E5484D', // red-500
  Entretención: '#E5484D',   // alias — algunos registros históricos usan esta grafía
  Servicios: '#0E7A50',      // green-700
  Ropa: '#F5A524',           // amber-500
  Otro: '#3F4249',           // categorías de INGRESO usan singular (ver CATS_INCOME)
  Otros: '#3F4249',          // categorías de GASTO usan plural (ver CATS_EXPENSE)
  Salario: '#3C2282',        // purple-700
  Freelance: '#6045AE',      // purple-500
  Inversión: '#B45309',      // amber-700
  Arriendo: '#B07414',       // amber-600
  Bono: '#1FB57A',           // green-500
  Tecnología: '#8169C6',     // purple-400
  Deporte: '#47C292',        // green-300
  Viajes: '#A897DA',         // purple-300
  Streaming: '#0E8C8C',      // teal-600
  Música: '#A3A7AE',         // gray-400
  Software: '#8169C6',       // purple-400
  Gimnasio: '#0E7A50',       // green-700
  Seguro: '#B45309',         // amber-700
  Cloud: '#F5A524',          // amber-500
  Delivery: '#F5A524',       // amber-500
  Suscripción: '#6045AE',    // purple-500
  Productividad: '#1FB57A',  // green-500
}

// Emoji por categoría — hace el registro más ágil y amigable. Fallback: solo el nombre.
export const CAT_EMOJIS = {
  Vivienda: '🏠', Alimentación: '🛒', Transporte: '🚗', Salud: '⚕️', Educación: '📚',
  Entretenimiento: '🎬', Entretención: '🎬', Servicios: '💡', Ropa: '👕', Tecnología: '💻', Mascota: '🐾',
  Propiedad: '🏢', Inversión: '📈', Otro: '📦', Deporte: '🏃', Viajes: '✈️',
  Salario: '💼', Freelance: '🧑‍💻', Arriendo: '🔑', Bono: '🎁', Pensión: '🏦', 'Negocio propio': '🏪',
  Otros: '📦', Ahorro: '💰',
}
// Devuelve el emoji de la categoría (o '' si no tiene).
export const catEmoji = (c) => CAT_EMOJIS[c] || ''

// Traduce una categoría CANÓNICA (las de CATS_EXPENSE/CATS_INCOME + un puñado de
// alias conocidos) al idioma activo. Una categoría que no tiene entrada 'cat.*'
// en NINGÚN idioma es una categoría libre (agregada por una plantilla de perfil o
// escrita a mano por el usuario) — esas se muestran tal cual se guardaron, no hay
// forma de traducir texto arbitrario sin inventar contenido.
function translateOrRaw(prefix, value, lang) {
  const key = prefix + value
  const translated = langCache[lang]?.[key] ?? es?.[key]
  return translated ?? value ?? ''
}
// Devuelve "emoji nombre" (o solo el nombre si no hay emoji), traducido si `lang`
// se pasa. Para options, listas y etiquetas. `lang` es opcional para no romper
// callers que todavía no lo pasan (quedan en español, comportamiento previo).
export const catLabel = (c, lang) => { const e = CAT_EMOJIS[c]; const label = lang ? translateOrRaw('cat.', c, lang) : (c || ''); return e ? `${e} ${label}` : label }
// Solo el nombre traducido, sin emoji (chips de QuickAdd con showCategoryEmoji apagado).
export const catName = (c, lang) => (lang ? translateOrRaw('cat.', c, lang) : (c || ''))

// Categorías de SUSCRIPCIONES (distintas de las de gasto). Fallback: solo el nombre.
export const SUB_EMOJIS = {
  Streaming: '🎥', 'Música': '🎵', Software: '🧰', Gimnasio: '🏋️', Seguro: '🛡️',
  'Educación': '📚', Cloud: '☁️', Delivery: '🛵', 'Suscripción': '🔄', Productividad: '⚙️', Otros: '📦',
}
export const subEmoji = (c) => SUB_EMOJIS[c] || ''
// Igual que catLabel: el valor guardado no cambia, solo la etiqueta.
export const subLabel = (c, lang) => { const e = SUB_EMOJIS[c]; const label = lang ? translateOrRaw('subcat.', c, lang) : (c || ''); return e ? `${e} ${label}` : label }
// Solo el nombre traducido, sin emoji (PDFs: Helvetica no dibuja emoji).
export const subName = (c, lang) => (lang ? translateOrRaw('subcat.', c, lang) : (c || ''))
// Subcategorías sugeridas de gasto (Movements/SUBCATS): mismo criterio.
export const expSubcatLabel = (c, lang) => (lang ? translateOrRaw('expsub.', c, lang) : (c || ''))

// Prioridad de metas — semáforo visual (🔴 alta, 🟡 media, 🟢 baja).
export const PRIO_EMOJIS = { Alta: '🔴', Media: '🟡', Baja: '🟢' }
export const prioEmoji = (p) => PRIO_EMOJIS[p] || ''
// Etiqueta traducida de una prioridad guardada ('Alta'/'Media'/'Baja').
export const prioLabel = (p, lang) => (lang ? translateOrRaw('prio.', p, lang) : (p || ''))

// Tipos de deuda con emoji. Los valores se guardan en español (como la prioridad);
// el emoji es solo presentación. Fallback 💳 para deudas antiguas sin tipo.
// 'MePrestaron' y 'Financiamiento' (D2, rial #48): tipos nuevos al final; los
// valores ya guardados no cambian.
export const DEBT_TYPES  = ['Tarjeta', 'Hipoteca', 'Auto', 'Crédito', 'Préstamo', 'Estudiantil', 'MePrestaron', 'Financiamiento', 'Otro']
export const DEBT_EMOJIS = { Tarjeta: '💳', Hipoteca: '🏠', Auto: '🚗', Crédito: '📄', Préstamo: '🤝', Estudiantil: '🎓', MePrestaron: '👥', Financiamiento: '🧾', Otro: '💰' }
export const debtEmoji = (tp) => DEBT_EMOJIS[tp] || '💳'

export const CATS_INCOME  = ['Salario', 'Freelance', 'Inversión', 'Arriendo', 'Bono', 'Otro']
// Única fuente de verdad de categorías de gasto — la usan el formulario de gasto
// (Movements), el selector manual de presupuesto y el generador 50/30/20 (Budgets).
// Antes había 3 listas distintas y ligeramente distintas entre sí: un presupuesto
// creado en "Entretenimiento" nunca detectaba gasto real registrado en "Entretención".
export const CATS_EXPENSE = ['Alimentación', 'Vivienda', 'Transporte', 'Salud', 'Educación',
  'Ropa', 'Entretención', 'Servicios', 'Tecnología', 'Deporte', 'Viajes', 'Otros']

// Categorías EFECTIVAS = canónicas + las que haya agregado la plantilla de perfil
// activa (data/templates.js vía TemplateSelector/Onboarding, guardadas en
// settings.categoriesExpense/categoriesIncome). Sin plantilla aplicada, es
// exactamente CATS_EXPENSE/CATS_INCOME — no cambia el comportamiento por defecto.
// Antes esos campos de settings se guardaban pero ningún formulario los leía: una
// plantilla como "Pareja o familia" ofrecía "Educación hijos" en la vista previa,
// pero esa categoría nunca era seleccionable al registrar un gasto real, así que
// el presupuesto sugerido que la plantilla creaba quedaba en 0% gastado para siempre.
export function getCategoriesExpense(settings) {
  const extra = Array.isArray(settings?.categoriesExpense) ? settings.categoriesExpense : []
  return [...CATS_EXPENSE, ...extra.filter(c => c && !CATS_EXPENSE.includes(c))]
}
export function getCategoriesIncome(settings) {
  const extra = Array.isArray(settings?.categoriesIncome) ? settings.categoriesIncome : []
  return [...CATS_INCOME, ...extra.filter(c => c && !CATS_INCOME.includes(c))]
}

// Métodos de pago: la lista vive en config.paymentMethods (fuente única). El
// valor guardado no cambia; methodLabel traduce solo lo que se muestra. Un
// método que no está en la lista (ej. 'PSE' de los datos demo) se muestra tal cual.
export const METHODS      = config.paymentMethods
export const methodLabel  = (m, lang) => (lang ? translateOrRaw('method.', m, lang) : (m || ''))
export const RECURRENCES  = ['Único', 'Mensual', 'Quincenal', 'Semanal']
// El VALOR guardado y comparado en código (r.recurrence !== 'Único', etc.) sigue
// siendo siempre uno de los 4 strings en español de RECURRENCES — solo la
// ETIQUETA que ve el usuario se traduce. Cambiar el valor guardado rompería
// datos ya existentes en IndexedDB de usuarios actuales.
export const recurrenceLabel = (r, lang) => (lang ? translateOrRaw('recurrence.', r, lang) : (r || ''))

// Seed data para demo
export const SEED_INCOMES = [
  { id: uid(), date: '2025-05-01', source: 'Salario empresa', amount: 3500000, category: 'Salario', recurrence: 'Mensual', notes: '' },
  { id: uid(), date: '2025-05-15', source: 'Freelance diseño', amount: 450000, category: 'Freelance', recurrence: 'Único', notes: '' },
  { id: uid(), date: '2025-05-22', source: 'Consultoría', amount: 250000, category: 'Freelance', recurrence: 'Único', notes: '' },
]

export const SEED_EXPENSES = [
  { id: uid(), date: '2025-05-01', description: 'Alquiler', amount: 480000, category: 'Vivienda', method: 'Transferencia', type: 'Necesidad', recurrence: 'Mensual', notes: '' },
  { id: uid(), date: '2025-05-03', description: 'Supermercado', amount: 185000, category: 'Alimentación', method: 'Débito', type: 'Necesidad', recurrence: 'Único', notes: '' },
  { id: uid(), date: '2025-05-04', description: 'Bencina', amount: 62000, category: 'Transporte', method: 'Débito', type: 'Necesidad', recurrence: 'Único', notes: '' },
  { id: uid(), date: '2025-05-05', description: 'Streaming de video', amount: 18000, category: 'Entretención', method: 'Crédito', type: 'Deseo', recurrence: 'Mensual', notes: '' },
  { id: uid(), date: '2025-05-06', description: 'Farmacia', amount: 35000, category: 'Salud', method: 'Débito', type: 'Necesidad', recurrence: 'Único', notes: '' },
]

export const SEED_BUDGETS = [
  { id: uid(), category: 'Vivienda', limit: 500000 },
  { id: uid(), category: 'Alimentación', limit: 300000 },
  { id: uid(), category: 'Transporte', limit: 80000 },
  { id: uid(), category: 'Entretención', limit: 60000 },
  { id: uid(), category: 'Salud', limit: 100000 },
]

export const SEED_DEBTS = [
  { id: uid(), creditor: 'Tarjeta Banco Estado', initial: 2000000, balance: 1200000, minPayment: 95000, dueDate: '2025-06-15', rate: 19.9 },
  { id: uid(), creditor: 'Crédito Santander', initial: 5000000, balance: 3600000, minPayment: 190000, dueDate: '2025-07-05', rate: 12.5 },
]

export const SEED_GOALS = [
  { id: uid(), name: 'Fondo de emergencia', target: 7200000, saved: 4200000, targetDate: '2025-12-31', priority: 'Alta', color: '#B07414' },
  { id: uid(), name: 'Viaje a Europa', target: 5000000, saved: 1400000, targetDate: '2026-03-01', priority: 'Media', color: '#3C2282' },
  { id: uid(), name: 'Pie departamento', target: 5800000, saved: 1200000, targetDate: '2027-06-01', priority: 'Alta', color: '#0E8C8C' },
]

// Los datos de ejemplo están escritos en mayo de 2025. Cargados tal cual, el
// Inicio de una cuenta nueva mostraba "$0" y "Todavía no hay movimientos este
// mes" (estaban 18 meses atrás), las metas vencidas y las deudas atrasadas.
// buildSeed() los corre al mes actual: mismo día (sin pasar de hoy), y fechas
// de vencimiento y metas corridas la misma cantidad de meses (19-nov-2026).
const SEED_MONTH = '2025-05'
export function buildSeed(now = new Date()) {
  const [sy, sm] = SEED_MONTH.split('-').map(Number)
  const delta = (now.getFullYear() - sy) * 12 + (now.getMonth() + 1 - sm)
  const todayStr = localDateStr(now)
  const shift = (iso, clampToToday) => {
    if (!iso) return iso
    const [y, m, d] = iso.split('-').map(Number)
    const t = new Date(y, m - 1 + delta, 1)
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
    const out = localDateStr(new Date(t.getFullYear(), t.getMonth(), Math.min(d, last)))
    return clampToToday && out > todayStr ? todayStr : out
  }
  return {
    incomes:  SEED_INCOMES.map(r  => ({ ...r, id: uid(), date: shift(r.date, true) })),
    expenses: SEED_EXPENSES.map(r => ({ ...r, id: uid(), date: shift(r.date, true) })),
    budgets:  SEED_BUDGETS.map(r  => ({ ...r, id: uid() })),
    debts:    SEED_DEBTS.map(r    => ({ ...r, id: uid(), dueDate: shift(r.dueDate, false) })),
    goals:    SEED_GOALS.map(r    => ({ ...r, id: uid(), targetDate: shift(r.targetDate, false) })),
  }
}
