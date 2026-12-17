// Solo preferencias de dibujo, sin ticker ni posición (la ficha no guarda nada
// de eso: asset/strings.test.js). Indicadores que la persona agregó al gráfico de la ficha (Bollinger, RSI,
// MACD). Por defecto ninguno: el gráfico muestra velas, medias y volumen.
// Clave fos_* de la cuenta (core/deviceOwner.js): cada cuenta recuerda los suyos.
export const LAYERS_KEY = 'fos_invest_chart_layers'
export const LAYER_IDS = ['bb', 'rsi', 'macd']
const EMPTY = Object.freeze({ bb: false, rsi: false, macd: false })

// El demo guarda en sessionStorage, como el resto del demo: lo que se toca en
// el demo no pasa a la cuenta real (B6 de la ronda 3, 1-dic-2026; antes los
// dos escribían la misma clave de localStorage).
export function chartLayersStorage(isDemo = false) {
  try { return isDemo ? globalThis.sessionStorage : globalThis.localStorage } catch { return null }
}

export function readChartLayers(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(LAYERS_KEY) || 'null')
    if (!v || typeof v !== 'object') return { ...EMPTY }
    return Object.fromEntries(LAYER_IDS.map(k => [k, v[k] === true]))
  } catch { return { ...EMPTY } }
}

export function writeChartLayers(layers, storage = globalThis.localStorage) {
  try { storage?.setItem(LAYERS_KEY, JSON.stringify(Object.fromEntries(LAYER_IDS.map(k => [k, layers?.[k] === true])))) } catch { /* modo privado: vale para esta visita */ }
}

// Tipo de gráfico de la ficha (17-dic-2026, Walter): por defecto la línea
// simple con el precio de cierre; "Ver gráfico avanzado" pasa a las velas con
// medias e indicadores y la elección se recuerda (misma clave por cuenta y el
// mismo sessionStorage en el demo que las capas).
export const MODE_KEY = 'fos_invest_chart_mode'
export const CHART_MODES = ['simple', 'advanced']

export function readChartMode(storage = globalThis.localStorage) {
  try { return storage?.getItem(MODE_KEY) === 'advanced' ? 'advanced' : 'simple' } catch { return 'simple' }
}

export function writeChartMode(mode, storage = globalThis.localStorage) {
  try { storage?.setItem(MODE_KEY, mode === 'advanced' ? 'advanced' : 'simple') } catch { /* modo privado: vale para esta visita */ }
}
