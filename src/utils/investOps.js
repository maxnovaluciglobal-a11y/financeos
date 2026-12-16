// src/utils/investOps.js — columnas y mapeo de una fila de invest_operations.
// Puro y sin dependencias: lo usan investData (la pantalla de Inversiones) y el
// puente de la foto (investBridge) para calcular el efectivo sin cargar la API.
export const OPERATION_COLUMNS = 'id,seq,type,ticker,op_date,currency,price,qty,amount,fx,pnl,rsi,note,cash,reinvested,edited,source'

const nn = (v) => (v == null ? null : Number(v))

export function rowToOp(r) {
  return {
    id: Number(r.seq), uid: r.id, ticker: r.ticker, type: r.type, date: r.op_date, currency: r.currency,
    price: nn(r.price), qty: nn(r.qty), amount: Number(r.amount), fx: nn(r.fx), rsi: nn(r.rsi), note: r.note || '', pnl: nn(r.pnl),
    cash: r.cash, reinvested: !!r.reinvested, edited: !!r.edited, source: r.source || null, synced: true,
  }
}
