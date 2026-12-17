// src/pages/Investments/reglas/readingSource.js — UNA fuente para las lecturas
// de medias de tu regla (17-dic-2026, etapa 3 del rediseño de Inversiones).
//
// Resumen › "Tu plan de compras hoy" (TusReglasHoy), Planificar › Tus tramos
// (useReadings) y el estado de la regla en Mercado › Mi lista leen la misma
// historia diaria de 1 año del mismo cliente y la convierten con la misma
// función (signals.readingOf). Antes, en el demo, Resumen pedía la historia a
// demoHoyApi y Planificar a demoMarketApi: con la API real caída cada uno caía
// a una serie de ejemplo DISTINTA (demoHistory frente a sampleCandles), y AAPL
// salía "en o bajo su media de 200 días" en Resumen y +2,9 % sobre ella en Tus
// tramos. Con la sesión normal las dos ya usaban investApi (misma caché).
import { investApi } from '../../../core/investApi.js'
import { demoHoyApi } from '../../../demo/demoMarketApi.js'
import { historySymbol } from '../../../utils/investHoy.js'

export const READING_RANGE = '1y'
export const READING_INTERVAL = '1d'

/** El cliente de las lecturas: el mismo que usa Resumen (useHoyData). */
export const readingApi = (demo = false) => (demo ? demoHoyApi : investApi)

/** Historia de un activo ({ t, type }) para leer sus medias. */
export function readingRows(api, it) {
  return api.history(historySymbol(it), READING_RANGE, READING_INTERVAL)
}
