// src/pages/AhorroFiscal/capMessage.js — línea bajo la barra del tope deducible.
// M7 (barrido 2 de texto, 16-dic): con tasa marginal 0 % no se promete
// "beneficio fiscal"; sin aporte cargado (falta = tope) no se repite la cifra.
// @returns {{ key: string, vars?: object }}
export function capMessage(result) {
  const falta = Number(result?.faltaParaTope) || 0
  const tope = Number(result?.tope) || 0
  if (falta <= 0) return { key: 'ahorroFiscal.capReached' }
  if (Number(result?.marginal) === 0) return { key: 'ahorroFiscal.noTaxNow' }
  if (falta >= tope) return { key: 'ahorroFiscal.canContributeUpTo', vars: { cap: tope } }
  return { key: 'ahorroFiscal.canContributeMore', vars: { amt: falta, cap: tope } }
}
