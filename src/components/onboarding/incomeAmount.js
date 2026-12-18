// src/components/onboarding/incomeAmount.js — el monto del «¿Cuánto entra al
// mes?» del onboarding (1.3) escrito a mano: acepta separadores de miles y un
// decimal con coma o punto según la moneda. Sin decimales (CLP, COP…) todo
// separador es de miles. Devuelve 0 si no hay número.
export function parseIncomeAmount(text, decimals = 2) {
  const s = String(text ?? '').replace(/[^\d.,]/g, '')
  if (!s) return 0
  if (!(decimals > 0)) return Number(s.replace(/[.,]/g, '')) || 0
  // Un separador seguido de 1 o 2 cifras al final es el decimal; los demás, miles.
  const m = s.match(/^(.*)[.,](\d{1,2})$/)
  if (m) return Number(`${m[1].replace(/[.,]/g, '') || '0'}.${m[2]}`) || 0
  return Number(s.replace(/[.,]/g, '')) || 0
}
