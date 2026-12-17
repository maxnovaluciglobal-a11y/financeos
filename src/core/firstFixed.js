// src/core/firstFixed.js — el momento en que la persona crea su PRIMER pago fijo
// (0.3, benchmark 18-dic-2026): ahí se ofrece el permiso de avisos con la hoja
// previa (web: Shell › PushAsk; app de tienda: core/localAlerts/Host.jsx).
// Módulo chico a propósito: lo usa el Shell, que va en el JS inicial; las reglas
// del pedido siguen en core/pushAsk.js (diferido).
export const FIRST_FIXED_EVENT = 'fos:first-fixed'
// Cuántos pagos fijos tiene que haber (el primero que se crea dispara el pedido).
export const PUSH_ASK_MIN_FIXED = 1

// Pagos fijos = reglas de gasto de Pagos fijos (utils/recurring.js, kind 'expense').
export function fixedPaymentCount(rules) {
  return Array.isArray(rules) ? rules.filter(r => r && r.kind !== 'income').length : 0
}

// ¿Se acaba de crear el primer pago fijo? (de 0 a 1 o más en la misma sesión;
// los que ya estaban al abrir la app no cuentan: nunca se pide al abrir).
export function firstFixedCreated(prevCount, nextCount) {
  return (Number(prevCount) || 0) === 0 && (Number(nextCount) || 0) >= PUSH_ASK_MIN_FIXED
}
