// src/components/fx/fxText.js — cómo se dice la moneda de un movimiento
// (Fase 2, 2.2): "a Bs. 52,30 por US$ · Tasa BCV del 18 dic". Sin React.
import { SOURCE_LABEL } from '../../utils/refRate.js'
import { fmtRateNumber } from '../../utils/fx.js'
import { currencySymbol, dateLocale, localeForCurrency } from '../../utils/index.js'

/** Etiqueta corta: el símbolo, o el código si el símbolo es solo "$". */
export function curShort(code, lang) {
  const sy = currencySymbol(code, lang)
  return sy === '$' ? code : sy
}

/** "18 dic" de una fecha en ms, o null. */
export function fxDay(at) {
  return at ? new Date(at).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }) : null
}

/** Línea de la tasa usada por un movimiento en otra moneda. */
export function fxRateLine(rec, { t, lang, mainCode }) {
  const rate = `${currencySymbol(mainCode, lang)}\u00a0${fmtRateNumber(rec.fxRate, localeForCurrency(mainCode, lang))}`
  const head = t('fx.detail.rate', { rate, cur: curShort(rec.origCurrency, lang) })
  const source = t(SOURCE_LABEL[rec.fxSource] || SOURCE_LABEL.manual)
  const day = fxDay(rec.fxAt)
  return `${head} · ${day ? t('fx.detail.source', { source, date: day }) : t('fx.detail.sourceNoDate', { source })}`
}
