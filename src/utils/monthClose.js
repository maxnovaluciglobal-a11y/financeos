// @ts-check
// src/utils/monthClose.js — reglas de Cierre del mes que se comparten con el
// Inicio (revisión integral del 17-dic-2026, decisiones de Walter D-02/D-04).
//
//  · Peso de los gastos fijos: contra el INGRESO TOTAL del mes (lo recibido
//    más lo previsto, el mismo `projInc` de utils/projection.js), nunca solo
//    contra los ingresos fijos. Antes dividía por la suma de las reglas de
//    ingreso fijo y a quien cobra variable le daba "424,9 %".
//    Sin ingreso del mes no hay porcentaje (null). Por encima de 100 % lo dice
//    con su propia frase (`over`).
//  · Proyección del cierre: projectEndOfMonth() (recibido + previsto, sin
//    promedio), la misma que la tarjeta Proyección del Inicio y Panorama.

/**
 * @param {number} fixedMonthly gastos fijos en su equivalente mensual
 * @param {number} monthIncome ingreso total del mes (recibido + previsto)
 * @returns {{ pct: number | null, over: boolean }}
 */
export function fixedShareOfIncome(fixedMonthly, monthIncome) {
  const fixed = Math.max(0, Number(fixedMonthly) || 0)
  const inc = Math.max(0, Number(monthIncome) || 0)
  if (!(inc > 0)) return { pct: null, over: false }
  const pct = fixed / inc
  return { pct, over: pct > 1 }
}
